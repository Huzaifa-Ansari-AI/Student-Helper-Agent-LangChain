"""Optional tracing integrations.

LangSmith/LangChain tracing is opt-in and disabled by default. Secrets are never
logged; API keys must be provided via environment variables when tracing is
intentionally enabled.
"""

from __future__ import annotations

import os

from config.logging import get_logger
from config.settings import Settings

logger = get_logger("student_helper.observability")


def configure_tracing(settings: Settings) -> None:
    """Enable optional LangSmith/LangChain tracing when explicitly configured."""
    if not settings.langsmith_tracing:
        return

    # Opt-in only: enable LangChain's tracing flag without logging secrets.
    os.environ.setdefault("LANGCHAIN_TRACING_V2", "true")
    logger.info(
        "tracing_enabled",
        extra={"extra_fields": {"provider": "langsmith", "enabled": True}},
    )
