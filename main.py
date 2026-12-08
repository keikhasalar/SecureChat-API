
import os
import sqlite3
import secrets
from datetime import datetime, timedelta, timezone

import bcrypt
import jwt

from fastapi import (
    FastAPI,
    HTTPException,
    Depends,
    WebSocket,
    WebSocketDisconnect,
    Header
)
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field


# ---------------- CONFIGURATION ----------------

APP_SECRET = os.getenv("APP_SECRET")

if not APP_SECRET:
    raise RuntimeError("APP_SECRET environment variable is missing")

DATABASE_PATH = os.getenv("DATABASE_PATH", "/tmp/securechat.db")

JWT_ALGORITHM = "HS256"
TOKEN_HOURS = 72


# ---------------- APPLICATION ----------------

app = FastAPI(
    title="SecureChat API",
    version="0.1.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Authorization", "Content-Type"]
)


# ---------------- DATABASE ----------------

def get_db():
    conn = sqlite3.connect(
        DATABASE_PATH,
        check_same_thread=False
    )
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def init_db():
    conn = get_db()

    conn.executescript("""
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id TEXT UNIQUE NOT NULL,
            username TEXT NOT NULL,
            password_hash TEXT NOT NULL,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS messages (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            sender_id TEXT NOT NULL,
            recipient_id TEXT NOT NULL,
            ciphertext TEXT NOT NULL,
            created_at TEXT NOT NULL,
            FOREIGN KEY(sender_id) REFERENCES users(user_id),
            FOREIGN KEY(recipient_id) REFERENCES users(user_id)
        );

        CREATE INDEX IF NOT EXISTS idx_messages_pair
        ON messages(sender_id, recipient_id, id);
    """)

    conn.commit()
    conn.close()


init_db()


# ---------------- REQUEST MODELS ----------------

class RegisterRequest(BaseModel):
    username: str = Field(min_length=2, max_length=32)
    password: str = Field(min_length=10, max_length=128)


class LoginRequest(BaseModel):
    user_id: str = Field(min_length=10, max_length=20)
    password: str = Field(min_length=1, max_length=128)


class MessageRequest(BaseModel):
    recipient_id: str = Field(min_length=10, max_length=20)
    ciphertext: str = Field(min_length=1, max_length=20000)


# ---------------- AUTHENTICATION ----------------

def create_token(user_id: str):
    now = datetime.now(timezone.utc)

    payload = {
        "sub": user_id,
        "iat": now,
        "exp": now + timedelta(hours=TOKEN_HOURS)
    }

    return jwt.encode(
        payload,
        APP_SECRET,
        algorithm=JWT_ALGORITHM
    )


def get_current_user(
    authorization: str | None = Header(default=None)
):
    if not authorization:
        raise HTTPException(
            status_code=401,
            detail="Authorization required"
        )

    if not authorization.startswith("Bearer "):
        raise HTTPException(
            status_code=401,
            detail="Invalid authorization format"
        )

    token = authorization[7:]

    try:
        payload = jwt.decode(
            token,
            APP_SECRET,
            algorithms=[JWT_ALGORITHM]
        )

        return payload["sub"]

    except jwt.PyJWTError:
        raise HTTPException(
            status_code=401,
            detail="Invalid or expired token"
        )


# ---------------- BASIC ROUTES ----------------

@app.get("/")
def home():
    return {
        "name": "SecureChat API",
        "status": "running",
        "documentation": "/docs"
    }


@app.get("/health")
def health():
    return {"ok": True}


# ---------------- REGISTER ----------------

@app.post("/auth/register")
def register(body: RegisterRequest):

    username = body.username.strip()

    if not username:
        raise HTTPException(
            status_code=400,
            detail="Username is required"
        )

    password_hash = bcrypt.hashpw(
        body.password.encode("utf-8"),
        bcrypt.gensalt()
    ).decode("utf-8")

    conn = get_db()

    try:
        for _ in range(10):

            user_id = "SC" + secrets.token_hex(4).upper()

            try:
                conn.execute(
                    """
                    INSERT INTO users
                    (user_id, username, password_hash, created_at)
                    VALUES (?, ?, ?, ?)
                    """,
                    (
                        user_id,
                        username,
                        password_hash,
                        datetime.now(timezone.utc).isoformat()
                    )
                )

                conn.commit()

                return {
                    "user_id": user_id,
                    "username": username,
                    "access_token": create_token(user_id),
                    "token_type": "bearer"
                }

            except sqlite3.IntegrityError:
                continue

        raise HTTPException(
            status_code=500,
            detail="Could not create user ID"
        )

    finally:
        conn.close()


# ---------------- LOGIN ----------------

@app.post("/auth/login")
def login(body: LoginRequest):

    conn = get_db()

    try:
        user = conn.execute(
            "SELECT * FROM users WHERE user_id = ?",
            (body.user_id.upper(),)
        ).fetchone()

        if not user:
            raise HTTPException(
                status_code=401,
                detail="Incorrect ID or password"
            )

        if not bcrypt.checkpw(
            body.password.encode("utf-8"),
            user["password_hash"].encode("utf-8")
        ):
            raise HTTPException(
                status_code=401,
                detail="Incorrect ID or password"
            )

        return {
            "user_id": user["user_id"],
            "username": user["username"],
            "access_token": create_token(user["user_id"]),
            "token_type": "bearer"
        }

    finally:
        conn.close()


# ---------------- SEARCH USERS ----------------

@app.get("/users/search")
def search_users(
    q: str,
    me: str = Depends(get_current_user)
):

    q = q.strip().upper()

    if len(q) < 3:
        raise HTTPException(
            status_code=400,
            detail="Enter at least 3 characters"
        )

    conn = get_db()

    try:
        rows = conn.execute(
            """
            SELECT user_id, username
            FROM users
            WHERE user_id LIKE ?
            AND user_id != ?
            LIMIT 20
            """,
            (f"%{q}%", me)
        ).fetchall()

        return {
            "users": [dict(row) for row in rows]
        }

    finally:
        conn.close()


# ---------------- MESSAGE HISTORY ----------------

@app.get("/messages/{other_user_id}")
def get_messages(
    other_user_id: str,
    me: str = Depends(get_current_user)
):

    other_user_id = other_user_id.upper()

    conn = get_db()

    try:
        exists = conn.execute(
            "SELECT 1 FROM users WHERE user_id = ?",
            (other_user_id,)
        ).fetchone()

        if not exists:
            raise HTTPException(
                status_code=404,
                detail="User not found"
            )

        rows = conn.execute(
            """
            SELECT id, sender_id, recipient_id,
                   ciphertext, created_at
            FROM messages
            WHERE
                (sender_id = ? AND recipient_id = ?)
                OR
                (sender_id = ? AND recipient_id = ?)
            ORDER BY id DESC
            LIMIT 100
            """,
            (me, other_user_id, other_user_id, me)
        ).fetchall()

        return {
            "messages": [
                dict(row) for row in reversed(rows)
            ]
        }

    finally:
        conn.close()


# ---------------- SEND MESSAGE ----------------

@app.post("/messages")
def send_message(
    body: MessageRequest,
    me: str = Depends(get_current_user)
):

    recipient = body.recipient_id.upper()

    if recipient == me:
        raise HTTPException(
            status_code=400,
            detail="Cannot message yourself"
        )

    conn = get_db()

    try:
        exists = conn.execute(
            "SELECT 1 FROM users WHERE user_id = ?",
            (recipient,)
        ).fetchone()

        if not exists:
            raise HTTPException(
                status_code=404,
                detail="Recipient not found"
            )

        cur = conn.execute(
            """
            INSERT INTO messages
            (sender_id, recipient_id, ciphertext, created_at)
            VALUES (?, ?, ?, ?)
            """,
            (
                me,
                recipient,
                body.ciphertext,
                datetime.now(timezone.utc).isoformat()
            )
        )

        conn.commit()

        return {
            "ok": True,
            "message_id": cur.lastrowid
        }

    finally:
        conn.close()


# ---------------- WEBSOCKET ----------------

@app.websocket("/ws")
async def websocket_endpoint(
    ws: WebSocket,
    token: str = ""
):

    await ws.accept()

    try:
        payload = jwt.decode(
            token,
            APP_SECRET,
            algorithms=[JWT_ALGORITHM]
        )

        user_id = payload["sub"]

    except jwt.PyJWTError:
        await ws.close(code=1008)
        return

    await ws.send_json({
        "type": "connected",
        "user_id": user_id
    })

    try:
        while True:
            await ws.receive_text()

    except WebSocketDisconnect:
        pass
