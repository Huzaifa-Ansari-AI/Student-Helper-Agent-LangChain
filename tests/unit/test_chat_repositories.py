"""Tests for chat session/message repositories and conversation service."""

from __future__ import annotations

from pathlib import Path

import pytest

from domain import ChatRole
from persistence import (
    ChatMessageRepository,
    ChatRepositoryError,
    ChatSessionRepository,
    Database,
    validate_session_id,
)
from services import ConversationService


class RecordingCheckpointer:
    """Checkpointer stub that records deleted thread ids."""

    def __init__(self) -> None:
        self.deleted: list[str] = []

    def delete_thread(self, thread_id: str) -> None:
        self.deleted.append(thread_id)


def _database(tmp_path: Path) -> Database:
    return Database(tmp_path / "chat.db")


def _service(tmp_path: Path, *, max_context_messages: int = 20) -> ConversationService:
    database = _database(tmp_path)
    return ConversationService.from_database(
        database, max_context_messages=max_context_messages
    )


def test_session_crud_and_listing(tmp_path: Path) -> None:
    repository = ChatSessionRepository(_database(tmp_path))

    created = repository.create(" Algebra help ", session_id="session-a")
    fetched = repository.get("session-a")
    renamed = repository.update_title("session-a", "Python help")
    sessions = repository.list_all()

    assert created.id == "session-a"
    assert created.title == "Algebra help"
    assert fetched is not None and fetched.title == "Algebra help"
    assert renamed is not None and renamed.title == "Python help"
    assert [session.id for session in sessions] == ["session-a"]
    assert repository.delete("unknown") is False
    assert repository.delete("session-a") is True
    assert repository.get("session-a") is None


def test_session_id_validation_is_bounded() -> None:
    assert validate_session_id(" student-1 ") == "student-1"

    with pytest.raises(ChatRepositoryError, match="invalid"):
        validate_session_id("bad id")


def test_messages_are_scoped_and_deleted_with_session(tmp_path: Path) -> None:
    service = _service(tmp_path)
    first = service.get_or_create_session("first", "First")
    second = service.get_or_create_session("second", "Second")

    service.messages.add(first.id, ChatRole.USER, "first only")
    service.messages.add(second.id, ChatRole.USER, "second only")

    first_messages = service.get_messages(first.id)
    second_messages = service.get_messages(second.id)

    assert [message.content for message in first_messages] == ["first only"]
    assert [message.content for message in second_messages] == ["second only"]

    assert service.delete_session(first.id) is True
    assert service.get_messages(first.id) == ()
    assert [message.content for message in service.get_messages(second.id)] == [
        "second only"
    ]


def test_message_inputs_are_validated_and_redacted(tmp_path: Path) -> None:
    service = _service(tmp_path)
    session = service.create_session()

    empty = service.messages.add(session.id, ChatRole.USER, "   ")
    missing_session = service.messages.add(
        "unknown", ChatRole.USER, "hello"
    )
    secret = "AI" + "zaTestValue1234567890"
    stored = service.messages.add(
        session.id,
        ChatRole.USER,
        secret,
        {"authorization": "Bearer token"},
    )

    assert empty is None
    assert missing_session is None
    assert stored is not None
    assert secret not in stored.content
    assert "token" not in str(stored.metadata)

    with pytest.raises(ChatRepositoryError, match="role is invalid"):
        service.messages.add(session.id, "admin", "hello")


def test_recent_messages_respect_context_cap(tmp_path: Path) -> None:
    service = _service(tmp_path, max_context_messages=2)
    session = service.create_session()
    for index in range(5):
        service.messages.add(session.id, ChatRole.USER, f"message-{index}")

    recent = service.get_recent_messages(session.id)

    assert [message.content for message in recent] == ["message-3", "message-4"]
    assert len(service.get_messages(session.id)) == 5


def test_delete_session_also_clears_checkpointer(tmp_path: Path) -> None:
    database = _database(tmp_path)
    checkpointer = RecordingCheckpointer()
    service = ConversationService.from_database(
        database, checkpointer=checkpointer
    )
    session = service.create_session()

    assert service.delete_session(session.id) is True
    assert checkpointer.deleted == [session.id]


def test_message_repository_rejects_invalid_session_id(tmp_path: Path) -> None:
    repository = ChatMessageRepository(_database(tmp_path))

    with pytest.raises(ChatRepositoryError, match="invalid"):
        repository.list_for_session("../escape")
