
# SecureChat API

SecureChat is a private messaging backend built with Python and FastAPI.

## Features

- User registration
- User login
- Unique SecureChat IDs
- User search
- Message storage
- JWT authentication
- WebSocket connection

## Installation

Install dependencies:

```bash
pip install -r requirements.txt
```

## Run locally

```bash
uvicorn main:app --reload
```

## API Documentation

After starting the server:

http://127.0.0.1:8000/docs

## Deployment

This project is configured for deployment on Render.

## Security

Never publish passwords, access tokens, or secret keys.

This is an experimental project and is not yet production-ready.
