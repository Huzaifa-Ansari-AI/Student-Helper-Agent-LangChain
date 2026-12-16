"""Context-window middleware for bounded conversation history."""

from __future__ import annotations

from collections.abc import Callable
from typing import Any

from langchain.agents.middleware import ModelRequest, wrap_model_call


def build_context_window_middleware(max_messages: int) -> Any:
    """Return middleware that sends only the newest model messages.

    The system message is held separately by LangChain and is therefore not
    counted in ``max_messages``. Full history remains in persisted storage, but
    the model never receives more than the configured number of messages.
    """
    if max_messages <= 0:
        raise ValueError("max_messages must be positive")

    @wrap_model_call(name="ContextWindowMiddleware")
    def limit_context(
        request: ModelRequest[Any],
        handler: Callable[[ModelRequest[Any]], Any],
    ) -> Any:
        """Trim older conversation messages before the provider call."""
        messages = list(request.messages)
        if len(messages) <= max_messages:
            return handler(request)
        return handler(request.override(messages=messages[-max_messages:]))

    return limit_context
