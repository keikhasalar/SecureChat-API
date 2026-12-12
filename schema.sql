CREATE TABLE IF NOT EXISTS projects (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 title TEXT NOT NULL,
 description TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('completed','ongoing')),
 category TEXT DEFAULT '',
 url TEXT DEFAULT '',
 media_url TEXT DEFAULT '',
 media_type TEXT DEFAULT '',
 created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS contacts (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 name TEXT NOT NULL,
 contact TEXT NOT NULL,
 kind TEXT NOT NULL,
 message TEXT NOT NULL,
 created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS chat_messages (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 chat_id TEXT NOT NULL,
 sender TEXT NOT NULL CHECK(sender IN ('visitor','admin')),
 message TEXT NOT NULL,
 created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_chat_messages_chat ON chat_messages(chat_id,id);
CREATE TABLE IF NOT EXISTS settings (
 setting_key TEXT PRIMARY KEY,
 setting_value TEXT NOT NULL DEFAULT ''
);