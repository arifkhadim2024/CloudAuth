# CloudAuth RBAC

Full-stack Secure User Authentication and Role-Based Access Control (RBAC) web application built with **FastAPI**, **PostgreSQL**, **React**, and **Tailwind CSS**.

## Features

- **Password & Token Security**: `bcrypt` password hashing and signed `HS256` JWT access tokens.
- **PostgreSQL Persistence**: `users` (`id`, `username`, `email`, `hashed_password`, `role`, `created_at`) and `audit_logs` tables.
- **Role-Based Access Control Middleware**:
  - `RoleBasedAccessMiddleware` enforces JWT validation and queries the authoritative user role from PostgreSQL on every request.
  - Regular `'user'` accounts can only access `GET /api/user/profile` and receive `403 Forbidden` (plus an `ACCESS_DENIED` audit entry) on `/api/admin/*`.
  - `'admin'` accounts can access `GET /api/admin/users`, `PATCH /api/admin/users/{user_id}/role`, and `GET /api/admin/audit-logs`.
- **React + Tailwind CSS UI**: Login, Register, User Dashboard, and a restricted Admin Panel that redirects unauthorized users with a clear Access Denied alert.

## Setup

### 1. Environment Variables
Copy `.env.example` to `.env` and update secrets as needed.

### 2. Backend
```powershell
python -m venv .venv
.\.venv\Scripts\pip install -r requirements.txt
.\.venv\Scripts\uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000 --reload
```

### 3. Frontend
```powershell
cd frontend
npm install
npm run dev
```

### 4. Tests
```powershell
.\.venv\Scripts\pytest backend/tests
```
