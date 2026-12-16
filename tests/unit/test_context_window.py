"""Tests for bounded model context contribution to IMP-008 memory scoping."""

from __future__ import annotations

from typing import Any

from langchain.agents.middleware.types import ModelRequest
from langchain_core.messages import HumanMessage

from agent.context import build_context_window_middleware


def _request(messages: list[HumanMessage]) -> ModelRequest[Any]:
    return ModelRequest(model=object(), messages=messages)


def test_context_window_middleware_trims_old_messages() -> None:
    middleware = build_context_window_middleware(2)
    seen: list[list[str]] = []

    def handler(request: ModelRequest[Any]) -> list[str]:
        contents = [str(message.content) for message in request.messages]
        seen.append(contents)
        return contents

    messages = [HumanMessage(content=f"message-{index}") for index in range(5)]
    result = middleware.wrap_model_call(_request(messages), handler)

    assert result == ["message-3", "message-4"]
    assert seen == [["message-3", "message-4"]]


def test_context_window_middleware_preserves_short_history() -> None:
    middleware = build_context_window_middleware(3)
    messages = [HumanMessage(content="one"), HumanMessage(content="two")]

    result = middleware.wrap_model_call(_request(messages), lambda request: "ok")

    assert result == "ok"
