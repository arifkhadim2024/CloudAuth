# CloudAuth RBAC

**Cloud-Based Secure User Authentication and Access Management System** built with **FastAPI**, **SQLAlchemy** (**SQLite** / **PostgreSQL**), **React**, and **Tailwind CSS**.

- **Live App (Render):** https://cloudauth.onrender.com/
- **Repository:** https://github.com/arifkhadim2024/CloudAuth

## Features

- **Password & Token Security**: `bcrypt` password hashing (12 salt rounds, 72-byte UTF-8 enforcement) and signed `HS256` JWT access tokens.
- **Database Persistence (`SQLite` & `PostgreSQL`)**: `users` (`id`, `username`, `email`, `hashed_password`, `role`, `created_at`) and `audit_logs` (`actor_id`, `actor_username`, `action`, `target_user_id`, `target_username`, `details`, `ip_address`, `created_at`) tables managed via SQLAlchemy.
- **Role-Based Access Control Middleware**:
  - `RoleBasedAccessMiddleware` enforces JWT validation and queries the user's authoritative role from the database on every request so role promotions and demotions take effect immediately.
  - Standard `'user'` accounts can access `GET /api/user/profile` and receive `403 Forbidden` (plus an `ACCESS_DENIED` audit log entry) on `/api/admin/*`.
  - `'admin'` accounts can access `GET /api/admin/users`, `PATCH /api/admin/users/{user_id}/role`, and `GET /api/admin/audit-logs`.
- **Optional Bootstrap Admin**: Setting `BOOTSTRAP_ADMIN_USERNAME`, `BOOTSTRAP_ADMIN_EMAIL`, and `BOOTSTRAP_ADMIN_PASSWORD` seeds an initial admin account on startup if not already present.
- **React + Tailwind CSS UI**: Login, Register, User Dashboard with effective RBAC permissions, and a Restricted Admin Panel that redirects unauthorized users with a clear Access Denied alert.

## Local Setup

### 1. Environment Variables
Copy `.env.example` to `.env` and update `JWT_SECRET_KEY`, `DATABASE_URL` (SQLite by default if omitted, or PostgreSQL), and optional `BOOTSTRAP_ADMIN_*` variables.

### 2. Backend
```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000 --reload
```

### 3. Frontend (Development)
```bash
cd frontend
npm install
npm run dev
```

### 4. Production Single-Server Build (FastAPI + React SPA)
```bash
npm --prefix frontend install && npm --prefix frontend run build
uvicorn app.main:app --app-dir backend --host 0.0.0.0 --port 8000
```

## Render Deployment

The project includes [`render.yaml`](render.yaml) and serves the built React SPA (`frontend/dist`) directly from FastAPI:

- **Build Command:** `pip install -r requirements.txt`
- **Start Command:** `uvicorn app.main:app --app-dir backend --host 0.0.0.0 --port $PORT`
- **Health Check:** `/api/health`
- **Environment Variables:** `JWT_SECRET_KEY`, plus optional `DATABASE_URL` and `BOOTSTRAP_ADMIN_*`

## Tests

```bash
.venv/bin/pytest backend/tests -v
```
