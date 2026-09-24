"""
Base class for all SQLAlchemy ORM models.

Every database model in the project should inherit from this class.
"""

from sqlalchemy.orm import DeclarativeBase


class Base(DeclarativeBase):
    """Base class for all ORM models."""
    pass