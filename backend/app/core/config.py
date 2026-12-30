"""
Application Configuration

Loads all application settings from the .env file
and provides them throughout the application.
"""

from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # ==========================================================
    # Project Information
    # ==========================================================
    PROJECT_NAME: str = "AI Recruitment Platform"
    VERSION: str = "1.0.0"
    DEBUG: bool = True
    ENVIRONMENT: str = "development"

    # ==========================================================
    # API Configuration
    # ==========================================================
    API_PREFIX: str = "/api/v1"

    # ==========================================================
    # Database Configuration
    # ==========================================================
    DATABASE_URL: str = Field(...)
    DATABASE_POOL_SIZE: int = 5
    DATABASE_MAX_OVERFLOW: int = 10
    DATABASE_POOL_TIMEOUT: int = 30
    DATABASE_ECHO: bool = False

    # ==========================================================
    # JWT Authentication
    # ==========================================================
    JWT_SECRET_KEY: str = Field(...)
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7

    # ==========================================================
    # AI & Real-Time Stack Configuration
    # ==========================================================
    OPENAI_API_KEY: str | None = None
    GEMINI_API_KEY: str | None = None
    GEMINI_MODEL: str = "gemini-3.5-flash-lite"

    # Local AI Stack
    OLLAMA_BASE_URL: str = "http://localhost:11434"
    OLLAMA_MODEL: str = "llama3"
    WHISPER_MODEL: str = "base"
    PIPER_MODEL_PATH: str | None = None
    PIPER_CONFIG_PATH: str | None = None
    PIPER_EXECUTABLE: str = "piper"

    # ==========================================================
    # Upload Configuration
    # ==========================================================
    UPLOAD_DIRECTORY: str = "uploads"
    MAX_UPLOAD_SIZE: int = 10 * 1024 * 1024

    # ==========================================================
    # Security, Webhooks & Rate Limiting
    # ==========================================================
    WEBHOOK_SECRET: str | None = None
    TRUSTED_HOSTS: list[str] = ["localhost", "127.0.0.1", "testserver", "*.localhost"]
    RATE_LIMIT_AUTH_PER_MINUTE: int = 30

    # ==========================================================
    # CORS Configuration
    # ==========================================================
    ALLOWED_ORIGINS: list[str] = [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:3001",
        "http://127.0.0.1:3001",
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ]
    ALLOW_CREDENTIALS: bool = True
    ALLOWED_METHODS: list[str] = ["*"]
    ALLOWED_HEADERS: list[str] = ["*"]

    # ==========================================================
    # Logging
    # ==========================================================
    LOG_LEVEL: str = "DEBUG"
    LOG_FILE: str = "logs/app.log"

    # ==========================================================
    # Documentation
    # ==========================================================
    DOCS_URL: str = "/docs"
    REDOC_URL: str = "/redoc"

    # ==========================================================
    # Read .env
    # ==========================================================
    model_config = SettingsConfigDict(
        env_file=".env",
        case_sensitive=True,
        extra="ignore",
    )


@lru_cache
def get_settings() -> Settings:
    """
    Returns a singleton Settings object.
    Configuration is loaded only once.
    """
    return Settings()