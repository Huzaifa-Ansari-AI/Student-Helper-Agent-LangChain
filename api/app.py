"""FastAPI application factory."""

from __future__ import annotations

import time
from typing import Any
from uuid import uuid4

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from agent import AgentRuntime, build_agent
from config.logging import get_logger
from config.settings import Settings, load_settings
from persistence import Database, SQLiteCheckpointer
from services import ConversationService

from .errors import install_error_handlers
from .routes import chat, data, health, sessions
from observability import configure_tracing

API_PREFIX = "/api/v1"
API_TITLE = "Student Helper Agent API"
API_VERSION = "1.0.0"
ALLOWED_METHODS = ["GET", "POST", "DELETE", "OPTIONS"]
ALLOWED_HEADERS = ["Content-Type"]
REQUEST_ID_HEADER = "X-Request-ID"

logger = get_logger("student_helper.api")


def create_app(
    settings: Settings | None = None,
    *,
    runtime: AgentRuntime | None = None,
    conversation: ConversationService | None = None,
    checkpointer: Any | None = None,
) -> FastAPI:
    """Build the API with injectable runtime and persistence dependencies.

    Injecting ``runtime`` and ``conversation`` keeps API tests free of provider
    calls while production uses the configured SQLite database and checkpointer.
    """
    active_settings = settings or load_settings()
    configure_tracing(active_settings)

    database = None
    if conversation is None:
        database = Database(active_settings.database_path)

    active_checkpointer = checkpointer
    if active_checkpointer is None and database is not None:
        active_checkpointer = SQLiteCheckpointer(database)

    active_conversation = conversation or ConversationService.from_database(
        database,
        checkpointer=active_checkpointer,
        max_context_messages=active_settings.max_context_messages,
    )
    active_runtime = runtime or AgentRuntime(
        build_agent(settings=active_settings, checkpointer=active_checkpointer),
        settings=active_settings,
    )

    app = FastAPI(title=API_TITLE, version=API_VERSION)
    app.state.settings = active_settings
    app.state.conversation = active_conversation
    app.state.runtime = active_runtime
    app.state.checkpointer = active_checkpointer

    app.add_middleware(
        CORSMiddleware,
        allow_origins=[active_settings.frontend_origin],
        allow_credentials=False,
        allow_methods=ALLOWED_METHODS,
        allow_headers=ALLOWED_HEADERS,
    )
    install_error_handlers(app)

    @app.middleware("http")
    async def request_context(request: Request, call_next):  # type: ignore[no-untyped-def]
        request_id = request.headers.get(REQUEST_ID_HEADER) or uuid4().hex
        request.state.request_id = request_id
        started_at = time.perf_counter()
        logger.info(
            "api_request_start",
            extra={
                "extra_fields": {
                    "request_id": request_id,
                    "method": request.method,
                    "path": request.url.path,
                }
            },
        )
        try:
            response = await call_next(request)
        except Exception:
            latency_ms = round((time.perf_counter() - started_at) * 1000, 2)
            logger.info(
                "api_request_error",
                extra={
                    "extra_fields": {
                        "request_id": request_id,
                        "method": request.method,
                        "path": request.url.path,
                        "latency_ms": latency_ms,
                    }
                },
            )
            raise
        latency_ms = round((time.perf_counter() - started_at) * 1000, 2)
        response.headers[REQUEST_ID_HEADER] = request_id
        logger.info(
            "api_request_end",
            extra={
                "extra_fields": {
                    "request_id": request_id,
                    "method": request.method,
                    "path": request.url.path,
                    "status_code": response.status_code,
                    "latency_ms": latency_ms,
                }
            },
        )
        return response

    app.include_router(health.router, prefix=API_PREFIX)
    app.include_router(sessions.router, prefix=API_PREFIX)
    app.include_router(chat.router, prefix=API_PREFIX)
    app.include_router(data.router, prefix=API_PREFIX)
    return app
