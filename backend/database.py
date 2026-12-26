"""
SQL Database Connector for Digital e-Vote System using SQLAlchemy ORM.
Supports SQLite (default local file) and PostgreSQL / MySQL via DATABASE_URL.
"""

import os
from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker

DEFAULT_SQLITE_URL = (
    "sqlite:////tmp/evote_elections.db" if os.getenv("VERCEL") else "sqlite:///./evote_elections.db"
)
DATABASE_URL = os.getenv("DATABASE_URL") or DEFAULT_SQLITE_URL

# For SQLite, enable check_same_thread=False
connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}

engine = create_engine(DATABASE_URL, connect_args=connect_args)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()

def get_db():
    """Dependency generator for FastAPI route database sessions."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
