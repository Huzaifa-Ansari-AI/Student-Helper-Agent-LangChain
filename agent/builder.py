"""Agent construction for the Student Helper Agent."""

from __future__ import annotations

from collections.abc import Callable
from typing import Any

from langchain.agents import create_agent
from langchain.agents.middleware import (
    ModelCallLimitMiddleware,
    ModelRetryMiddleware,
    ToolCallLimitMiddleware,
)
from langchain_core.language_models.chat_models import BaseChatModel

from config.settings import (
    DEFAULT_DATABASE_PATH,
    DEFAULT_MAX_AGENT_STEPS,
    DEFAULT_MAX_CONTEXT_MESSAGES,
    DEFAULT_MAX_RETRIES,
    DEFAULT_MAX_TOOL_CALLS,
    DEFAULT_RETRY_BACKOFF_FACTOR,
    DEFAULT_RETRY_INITIAL_DELAY_SECONDS,
    DEFAULT_RETRY_MAX_DELAY_SECONDS,
    Settings,
    get_model,
)
from persistence import Database, SQLiteCheckpointer
from tools.student_tools import (
    course_schedule,
    define_term,
    generate_study_plan,
    list_courses,
    search_glossary,
    study_hours,
)

from .context import build_context_window_middleware
from .errors import is_transient_provider_error
from .prompts import SYSTEM_PROMPT


def build_agent(
    model: BaseChatModel | None = None,
    model_factory: Callable[..., BaseChatModel] | None = None,
    settings: Settings | None = None,
    checkpointer: Any | None = None,
) -> Any:
    """Create and return the Student Helper Agent.

    A prebuilt model, model factory, or checkpointer can be injected for
    testing. By default conversation state is persisted to the configured
    SQLite database rather than kept only in memory.
    """
    selected_model = model or get_model(
        settings=settings,
        model_factory=model_factory,
    )
    active_checkpointer = checkpointer or SQLiteCheckpointer(
        Database(settings.database_path if settings else DEFAULT_DATABASE_PATH)
    )

    middleware = [
        build_context_window_middleware(
            settings.max_context_messages if settings else DEFAULT_MAX_CONTEXT_MESSAGES
        ),
        ModelCallLimitMiddleware(
            run_limit=(
                settings.max_agent_steps if settings else DEFAULT_MAX_AGENT_STEPS
            ),
            exit_behavior="error",
        ),
        ToolCallLimitMiddleware(
            run_limit=(
                settings.max_tool_calls if settings else DEFAULT_MAX_TOOL_CALLS
            ),
            exit_behavior="error",
        ),
        ModelRetryMiddleware(
            max_retries=settings.max_retries if settings else DEFAULT_MAX_RETRIES,
            retry_on=is_transient_provider_error,
            on_failure="error",
            backoff_factor=(
                settings.retry_backoff_factor
                if settings
                else DEFAULT_RETRY_BACKOFF_FACTOR
            ),
            initial_delay=(
                settings.retry_initial_delay_seconds
                if settings
                else DEFAULT_RETRY_INITIAL_DELAY_SECONDS
            ),
            max_delay=(
                settings.retry_max_delay_seconds
                if settings
                else DEFAULT_RETRY_MAX_DELAY_SECONDS
            ),
            jitter=False,
        ),
    ]

    tools = [
        course_schedule,
        define_term,
        list_courses,
        search_glossary,
        study_hours,
        generate_study_plan,
    ]

    return create_agent(
        model=selected_model,
        tools=tools,
        system_prompt=SYSTEM_PROMPT,
        middleware=middleware,
        checkpointer=active_checkpointer,
    )
