"""Uvicorn entry point for the Student Helper Agent API."""

from __future__ import annotations

from .app import create_app

app = create_app()
