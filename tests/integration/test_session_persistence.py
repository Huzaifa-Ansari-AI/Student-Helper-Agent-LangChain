"""Integration tests for persistent sessions, messages, and agent state."""

from __future__ import annotations

import subprocess
import sys
from collections.abc import Mapping
from pathlib import Path
from types import SimpleNamespace
from typing import Any

from langchain_core.language_models.fake_chat_models import FakeMessagesListChatModel
from langchain_core.messages import AIMessage

from agent import AgentRuntime, build_agent
from config.settings import Settings
from domain import ChatRole
from main import run_agent_turn
from persistence import Database, SQLiteCheckpointer
from services import ConversationService

PROJECT_ROOT = Path(__file__).resolve().parents[2]

CHAT_REPOSITORY_SCRIPT = """
import sys
from pathlib import Path
from domain import ChatRole
from persistence import Database, ChatMessageRepository, ChatSessionRepository

mode = sys.argv[1]
database = Database(Path(sys.argv[2]))
sessions = ChatSessionRepository(database)
messages = ChatMessageRepository(database)

if mode == "write":
    sessions.get_or_create("restart-session", "Restart test")
    messages.add("restart-session", ChatRole.USER, "persist me")
    messages.add("restart-session", ChatRole.ASSISTANT, "persisted answer")
else:
    for message in messages.list_for_session("restart-session"):
        print(message.role.value + ":" + message.content)
"""


class ToolAwareFakeModel(FakeMessagesListChatModel):
    """Fake chat model that accepts tool binding without provider calls."""

    def bind_tools(self, tools: Any, **kwargs: Any) -> "ToolAwareFakeModel":
        return self


class StubAgent:
    """Agent stub that returns a deterministic answer."""

    def invoke(
        self, payload: dict[str, Any], config: dict[str, Any] | None = None
    ) -> dict[str, Any]:
        return {"messages": [SimpleNamespace(content="Persisted answer.")]}


def _settings(database_path: Path) -> Settings:
    return Settings(
        api_key="test-key-value",
        database_path=database_path,
        max_context_messages=4,
    )


def _message_content(message: object) -> str:
    """Read content from serialized or object messages."""
    if isinstance(message, Mapping):
        return str(message.get("content", ""))
    return str(getattr(message, "content", ""))


def test_messages_persist_across_process_restarts(tmp_path: Path) -> None:
    database_path = tmp_path / "restart.db"

    write_result = subprocess.run(
        [sys.executable, "-c", CHAT_REPOSITORY_SCRIPT, "write", str(database_path)],
        capture_output=True,
        text=True,
        cwd=PROJECT_ROOT,
        check=True,
    )
    read_result = subprocess.run(
        [sys.executable, "-c", CHAT_REPOSITORY_SCRIPT, "read", str(database_path)],
        capture_output=True,
        text=True,
        cwd=PROJECT_ROOT,
        check=True,
    )

    assert write_result.stdout.strip() == ""
    assert read_result.stdout.strip().splitlines() == [
        "user:persist me",
        "assistant:persisted answer",
    ]


def test_two_sessions_do_not_share_history(tmp_path: Path) -> None:
    settings = _settings(tmp_path / "isolation.db")
    database = Database(settings.database_path)
    service = ConversationService.from_database(database)
    first = service.get_or_create_session("first", "First")
    second = service.get_or_create_session("second", "Second")

    service.messages.add(first.id, ChatRole.USER, "first-only fact")
    service.messages.add(second.id, ChatRole.USER, "second-only fact")

    assert [message.content for message in service.get_messages(first.id)] == [
        "first-only fact"
    ]
    assert [message.content for message in service.get_messages(second.id)] == [
        "second-only fact"
    ]


def test_session_list_and_delete_work_through_repository(tmp_path: Path) -> None:
    database = Database(tmp_path / "sessions.db")
    checkpointer = SQLiteCheckpointer(database)
    service = ConversationService.from_database(database, checkpointer=checkpointer)
    first = service.create_session("First")
    second = service.create_session("Second")
    service.messages.add(first.id, ChatRole.ASSISTANT, "Message to delete")

    checkpointer.put(
        {"configurable": {"thread_id": first.id, "checkpoint_ns": ""}},
        {
            "v": 1,
            "id": "cp-delete",
            "ts": "2026-01-01T00:00:00+00:00",
            "channel_values": {"messages": []},
            "channel_versions": {"messages": 1},
            "versions_seen": {},
        },
        {"source": "test"},
        {"messages": 1},
    )

    listed = service.list_sessions()
    assert {session.id for session in listed} == {first.id, second.id}

    assert service.delete_session(first.id) is True
    assert [session.id for session in service.list_sessions()] == [second.id]
    assert service.get_messages(first.id) == ()
    assert checkpointer.get_tuple(
        {"configurable": {"thread_id": first.id, "checkpoint_ns": ""}}
    ) is None


def test_agent_checkpointer_state_persists_by_session(tmp_path: Path) -> None:
    settings = _settings(tmp_path / "agent.db")
    checkpointer = SQLiteCheckpointer(Database(settings.database_path))
    model = ToolAwareFakeModel(responses=[AIMessage(content="First answer.")])
    agent = build_agent(model=model, settings=settings, checkpointer=checkpointer)
    runtime = AgentRuntime(agent, settings)

    result = runtime.invoke(
        "My favorite color is blue.",
        {"configurable": {"thread_id": "persisted-thread"}},
    )

    assert result.success is True

    reopened = SQLiteCheckpointer(Database(settings.database_path))
    restored = reopened.get_tuple(
        {"configurable": {"thread_id": "persisted-thread", "checkpoint_ns": ""}}
    )
    assert restored is not None
    contents = [
        _message_content(message)
        for message in restored.checkpoint["channel_values"].get("messages", [])
    ]
    assert any("My favorite color is blue." in content for content in contents)
    assert reopened.get_tuple(
        {"configurable": {"thread_id": "other-thread", "checkpoint_ns": ""}}
    ) is None


def test_cli_turn_persists_user_and_assistant_messages(tmp_path: Path) -> None:
    settings = _settings(tmp_path / "cli.db")
    database = Database(settings.database_path)
    checkpointer = SQLiteCheckpointer(database)
    service = ConversationService.from_database(
        database, checkpointer=checkpointer
    )
    session = service.get_or_create_session("student-1", "CLI conversation")
    runtime = AgentRuntime(StubAgent(), settings)

    response = run_agent_turn(
        "  When is Python class?  ",
        runtime,
        {"configurable": {"thread_id": session.id}},
        conversation=service,
        session_id=session.id,
    )

    messages = service.get_messages(session.id)
    stored_session = service.get_session(session.id)

    assert response == "Persisted answer."
    assert [message.role for message in messages] == [
        ChatRole.USER,
        ChatRole.ASSISTANT,
    ]
    assert [message.content for message in messages] == [
        "When is Python class?",
        "Persisted answer.",
    ]
    assert stored_session is not None
    assert stored_session.last_message_preview == "Persisted answer."
