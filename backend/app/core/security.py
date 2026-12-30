"""
Security Module:
Handles password hashing, password verification, and JWT (JSON Web Token) creation/decoding.
"""

from datetime import datetime, timedelta, timezone
from typing import Any
import uuid

from jose import JWTError, jwt
from passlib.context import CryptContext

from app.core.config import get_settings

settings = get_settings()

# Initialize Passlib CryptContext with Bcrypt
pwd_context = CryptContext(
    schemes=["bcrypt"],
    deprecated="auto"
)


# ==========================================================
# Password Security Functions
# ==========================================================

def hash_password(password: str) -> str:
    """
    Hashes a plain-text password using Bcrypt with automatic salting.
    """
    return pwd_context.hash(password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """
    Verifies a plain-text password against a stored Bcrypt hash.
    Returns True if matched, False otherwise.
    """
    return pwd_context.verify(plain_password, hashed_password)


# ==========================================================
# JWT Token Generation & Verification
# ==========================================================

def create_access_token(
    data: dict[str, Any],
    expires_delta: timedelta | None = None
) -> str:
    """
    Generates a short-lived JWT Access Token.
    
    Args:
        data: Dictionary of claims to embed in payload (e.g., {"sub": user_id, "role": role}).
        expires_delta: Optional custom expiry duration. Defaults to ACCESS_TOKEN_EXPIRE_MINUTES.
        
    Returns:
        Encoded JWT string.
    """
    to_encode = data.copy()
    now = datetime.now(timezone.utc)
    
    if expires_delta:
        expire = now + expires_delta
    else:
        expire = now + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
        
    to_encode.update({
        "exp": expire,
        "iat": now,
        "type": "access",
        "jti": str(uuid.uuid4()),
    })
    
    return jwt.encode(
        to_encode,
        settings.JWT_SECRET_KEY,
        algorithm=settings.JWT_ALGORITHM
    )


def create_refresh_token(
    data: dict[str, Any],
    expires_delta: timedelta | None = None
) -> str:
    """
    Generates a long-lived JWT Refresh Token.
    
    Args:
        data: Dictionary of claims to embed in payload (e.g., {"sub": user_id}).
        expires_delta: Optional custom expiry duration. Defaults to REFRESH_TOKEN_EXPIRE_DAYS.
        
    Returns:
        Encoded JWT string.
    """
    to_encode = data.copy()
    now = datetime.now(timezone.utc)
    
    if expires_delta:
        expire = now + expires_delta
    else:
        expire = now + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS)
        
    to_encode.update({
        "exp": expire,
        "iat": now,
        "type": "refresh",
        "jti": str(uuid.uuid4()),
    })
    
    return jwt.encode(
        to_encode,
        settings.JWT_SECRET_KEY,
        algorithm=settings.JWT_ALGORITHM
    )


def decode_token(token: str) -> dict[str, Any] | None:
    """
    Decodes and verifies a JWT token using the application secret key and algorithm.
    
    Args:
        token: Encoded JWT token string.
        
    Returns:
        Decoded payload dict if token is valid, None if invalid or expired.
    """
    try:
        payload = jwt.decode(
            token,
            settings.JWT_SECRET_KEY,
            algorithms=[settings.JWT_ALGORITHM]
        )
        return payload
    except JWTError:
        return None