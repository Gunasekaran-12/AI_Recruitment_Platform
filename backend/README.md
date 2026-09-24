# AI Recruitment Platform – Backend

A production-ready, scalable FastAPI backend following **Clean Architecture** principles.

## Tech Stack

| Layer | Technology |
|---|---|
| Language | Python 3.13+ |
| Framework | FastAPI |
| Database | PostgreSQL |
| ORM | SQLAlchemy 2.0 (async) |
| Migrations | Alembic |
| Validation | Pydantic V2 |
| Auth | JWT + OAuth2 (python-jose, passlib/bcrypt) |
| Config | pydantic-settings + python-dotenv |
| Testing | pytest + pytest-asyncio |

## Project Structure

```
backend/
├── app/
│   ├── api/
│   │   └── v1/
│   │       ├── routes/
│   │       │   └── health.py        # GET /  and  GET /health
│   │       └── router.py            # Central v1 router
│   ├── core/
│   │   ├── config.py                # pydantic-settings (all env vars)
│   │   ├── constants.py             # App-wide constants
│   │   ├── dependencies.py          # FastAPI DI (DB session, auth guards)
│   │   ├── logging.py               # Rotating file + colour console logs
│   │   └── security.py             # bcrypt + JWT utilities
│   ├── database/
│   │   ├── base.py                  # DeclarativeBase + mixins
│   │   ├── init_db.py               # create_tables / drop_tables helpers
│   │   └── session.py               # Async engine + session factory
│   ├── exceptions/
│   │   └── base.py                  # AppException hierarchy
│   ├── middleware/
│   │   ├── exception_handler.py     # Global error → JSON response
│   │   └── logging.py               # Request timing + X-Request-ID
│   ├── models/                      # ORM models (add here)
│   ├── repositories/                # Data access layer (add here)
│   ├── schemas/                     # Pydantic schemas (add here)
│   ├── services/                    # Business logic (add here)
│   └── utils/
│       ├── datetime_utils.py        # UTC helpers, formatting
│       ├── file_utils.py            # Upload validation, secure names
│       ├── pagination.py            # PaginationParams + PaginatedResult
│       └── response.py              # Standard JSON envelope helpers
├── migrations/
│   ├── env.py                       # Alembic async runner
│   └── script.py.mako               # Migration file template
├── tests/
│   └── test_health.py
├── .env                             # Local secrets (git-ignored)
├── .env.example                     # Template (committed)
├── alembic.ini
├── requirements.txt
└── README.md
```

## Quick Start

### 1. Prerequisites

- Python 3.13+
- PostgreSQL 16+

### 2. Clone & create virtual environment

```bash
python -m venv .venv
# Windows
.venv\Scripts\activate
# macOS/Linux
source .venv/bin/activate
```

### 3. Install dependencies

```bash
pip install -r requirements.txt
```

### 4. Configure environment

```bash
copy .env.example .env   # Windows
# or
cp .env.example .env     # macOS/Linux
```

Edit `.env` and set your `DATABASE_URL` and `JWT_SECRET_KEY`.

### 5. Create the database

```sql
-- In psql:
CREATE DATABASE ai_recruitment;
```

### 6. Run migrations

```bash
alembic upgrade head
```

### 7. Start the server

```bash
python -m uvicorn app.main:app --reload
```

Visit:
- **Swagger UI**: http://localhost:8000/docs
- **ReDoc**: http://localhost:8000/redoc
- **Health**: http://localhost:8000/api/v1/health

## API Endpoints

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/` | Root welcome message |
| GET | `/api/v1/health` | Liveness/readiness probe |
| GET | `/api/v1/openapi.json` | OpenAPI schema |

## Running Tests

```bash
pytest tests/ -v --cov=app --cov-report=term-missing
```

## Adding a New Feature Module

1. Create `app/models/my_model.py` (ORM model extending `Base + UUIDMixin + TimestampMixin`)
2. Create `app/schemas/my_schema.py` (Pydantic V2 request/response schemas)
3. Create `app/repositories/my_repo.py` (data access: CRUD via SQLAlchemy)
4. Create `app/services/my_service.py` (business logic, calls repository)
5. Create `app/api/v1/routes/my_route.py` (FastAPI router, calls service)
6. Register in `app/api/v1/router.py`
7. Import model in `migrations/env.py` for Alembic autogenerate
8. Run `alembic revision --autogenerate -m "add my_model"`
9. Run `alembic upgrade head`

## Environment Variables

See `.env.example` for the full list. Key variables:

| Variable | Description | Default |
|---|---|---|
| `DATABASE_URL` | PostgreSQL async connection string | — |
| `JWT_SECRET_KEY` | HS256 signing key (≥32 chars) | — |
| `ENVIRONMENT` | `development` / `staging` / `production` | `development` |
| `LOG_LEVEL` | `DEBUG` / `INFO` / `WARNING` / `ERROR` | `INFO` |
| `ALLOWED_ORIGINS` | CORS allowed origins (JSON array) | localhost |

## Architecture Principles

- **Clean Architecture** – strict layer separation (routes → services → repos → DB)
- **Repository Pattern** – all DB access through typed repository classes
- **Dependency Injection** – FastAPI `Depends()` for DB session and auth
- **SOLID** – single responsibility, open/closed, interface segregation
- **DRY** – shared utilities, base classes, and response helpers
- **12-Factor App** – config from environment, stateless processes
