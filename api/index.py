"""
Vercel Serverless Function Entrypoint for the Digital e-Vote FastAPI Backend.
All /api/* requests on Vercel are routed here.
"""

from backend.main import app  # noqa: F401
