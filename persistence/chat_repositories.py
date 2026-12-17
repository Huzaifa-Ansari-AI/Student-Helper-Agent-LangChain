"""CRUD repositories for persisted chat sessions and messages."""

from __future__ import annotations

import json
import re
from collections.abc import Mapping
from datetime import datetime, timezone
from typing import Any
from uuid import uuid4

from config.logging import redact_value
from domain import ChatMessage, ChatRole, ChatSession
from domain.models import MAX_ID_LENGTH, MAX_TEXT_LENGTH

from .database import Database

DEFAULT_SESSION_TITLE = "New conversation"
MAX_PREVIEW_LENGTH = 160
SESSION_ID_PATTERN = re.compile(rf"^[A-Za-z0-9_-]{{1,{MAX_ID_LENGTH}}}$")


class ChatRepositoryError(ValueError):
    """Raised for invalid session or message repository input."""


def validate_session_id(session_id: object) -> str:
    """Return a bounded session id safe for storage and thread scoping."""
    if not isinstance(session_id, str):
        raise ChatRepositoryError("Session id must be a string")
    cleaned = session_id.strip()
    if not SESSION_ID_PATTERN.fullmatch(cleaned):
        raise ChatRepositoryError("Session id is invalid")
    return cleaned


def _utc_now() -> datetime:
    """Return a timezone-aware UTC timestamp."""
    return datetime.now(tz=timezone.utc)


def _timestamp(value: datetime | None = None) -> str:
    """Return a sortable ISO timestamp for SQLite storage."""
    return (value or _utc_now()).astimezone(timezone.utc).isoformat()


def _clean_title(title: object) -> str:
    """Return a bounded, non-empty session title."""
    if not isinstance(title, str):
        return DEFAULT_SESSION_TITLE
    cleaned = " ".join(title.strip().split())
    if not cleaned:
        return DEFAULT_SESSION_TITLE
    if len(cleaned) > 200:
        return cleaned[:199] + "…"
    return cleaned


def _clean_content(content: object) -> str | None:
    """Return redacted, bounded message content or None when unusable."""
    if not isinstance(content, str):
        return None
    cleaned = " ".join(content.strip().split())
    if not cleaned:
        return None
    redacted = redact_value(cleaned)
    if not isinstance(redacted, str) or not redacted:
        return None
    if len(redacted) > MAX_TEXT_LENGTH:
        return redacted[: MAX_TEXT_LENGTH - 1] + "…"
    return redacted


def _preview(content: str) -> str:
    """Return a short session preview derived from a message."""
    if len(content) <= MAX_PREVIEW_LENGTH:
        return content
    return content[: MAX_PREVIEW_LENGTH - 1] + "…"


def _encode_metadata(metadata: object) -> str:
    """Redact and serialize message metadata without secret values."""
    if not isinstance(metadata, Mapping):
        return "{}"
    redacted = redact_value(dict(metadata))
    try:
        return json.dumps(redacted, ensure_ascii=False, sort_keys=True, default=str)
    except (TypeError, ValueError):
        return "{}"


def _decode_metadata(raw_value: object) -> dict[str, Any]:
    """Decode stored metadata, falling back to an empty mapping."""
    if not isinstance(raw_value, str):
        return {}
    try:
        decoded = json.loads(raw_value)
    except (TypeError, ValueError):
        return {}
    return decoded if isinstance(decoded, dict) else {}


class ChatSessionRepository:
    """Create, load, list, update, and delete conversation sessions."""

    def __init__(self, database: Database) -> None:
        self._database = database

    def create(
        self, title: object = None, *, session_id: object = None
    ) -> ChatSession:
        """Create a session with a unique id or return an existing one."""
        identifier = (
            validate_session_id(session_id)
            if session_id is not None
            else uuid4().hex
        )
        created_at = _timestamp()
        with self._database.connection() as connection:
            with connection:
                try:
                    connection.execute(
                        """
                        INSERT INTO chat_sessions(
                            id, title, created_at, updated_at, last_message_preview
                        ) VALUES (?, ?, ?, ?, NULL)
                        """,
                        (identifier, _clean_title(title), created_at, created_at),
                    )
                except Exception:
                    existing = self.get(identifier)
                    if existing is not None:
                        return existing
                    raise

        session = self.get(identifier)
        if session is None:
            raise ChatRepositoryError("Session could not be created")
        return session

    def get(self, session_id: object) -> ChatSession | None:
        """Return session metadata or None for an unknown session."""
        identifier = validate_session_id(session_id)
        with self._database.connection() as connection:
            row = connection.execute(
                """
                SELECT id, title, created_at, updated_at, last_message_preview
                FROM chat_sessions WHERE id = ?
                """,
                (identifier,),
            ).fetchone()
        return self._from_row(row) if row is not None else None

    def get_or_create(
        self, session_id: object, title: object = None
    ) -> ChatSession:
        """Return an existing session or create it with the requested id."""
        identifier = validate_session_id(session_id)
        existing = self.get(identifier)
        if existing is not None:
            return existing
        return self.create(title, session_id=identifier)

    def list_all(self) -> tuple[ChatSession, ...]:
        """List sessions, most recently updated first."""
        with self._database.connection() as connection:
            rows = connection.execute(
                """
                SELECT id, title, created_at, updated_at, last_message_preview
                FROM chat_sessions
                ORDER BY updated_at DESC, id DESC
                """
            ).fetchall()
        return tuple(self._from_row(row) for row in rows)

    def update_title(self, session_id: object, title: object) -> ChatSession | None:
        """Update a session title; return None when the session is unknown."""
        identifier = validate_session_id(session_id)
        with self._database.connection() as connection:
            with connection:
                cursor = connection.execute(
                    "UPDATE chat_sessions SET title = ? WHERE id = ?",
                    (_clean_title(title), identifier),
                )
        if cursor.rowcount == 0:
            return None
        return self.get(identifier)

    def delete(self, session_id: object) -> bool:
        """Delete a session; stored messages cascade automatically."""
        identifier = validate_session_id(session_id)
        with self._database.connection() as connection:
            with connection:
                cursor = connection.execute(
                    "DELETE FROM chat_sessions WHERE id = ?", (identifier,)
                )
        return cursor.rowcount > 0

    @staticmethod
    def _from_row(row: Any) -> ChatSession:
        """Validate a database row into a domain session model."""
        try:
            return ChatSession.model_validate(
                {
                    "id": row["id"],
                    "title": row["title"],
                    "created_at": row["created_at"],
                    "updated_at": row["updated_at"],
                    "last_message_preview": row["last_message_preview"],
                }
            )
        except Exception as error:
            raise ChatRepositoryError("Stored session data is invalid") from error


class ChatMessageRepository:
    """Append and load messages scoped to one conversation session."""

    def __init__(self, database: Database) -> None:
        self._database = database

    def add(
        self,
        session_id: object,
        role: ChatRole | str,
        content: object,
        metadata: object = None,
    ) -> ChatMessage | None:
        """Append one validated message or return None for an unknown session."""
        identifier = validate_session_id(session_id)
        clean_content = _clean_content(content)
        if clean_content is None:
            return None
        try:
            clean_role = role if isinstance(role, ChatRole) else ChatRole(str(role).strip().lower())
        except ValueError as error:
            raise ChatRepositoryError("Message role is invalid") from error

        message_id = uuid4().hex
        created_at = _timestamp()
        encoded_metadata = _encode_metadata(metadata)
        with self._database.connection() as connection:
            with connection:
                session_row = connection.execute(
                    "SELECT id FROM chat_sessions WHERE id = ?", (identifier,)
                ).fetchone()
                if session_row is None:
                    return None
                connection.execute(
                    """
                    INSERT INTO chat_messages(
                        id, session_id, role, content, created_at, metadata
                    ) VALUES (?, ?, ?, ?, ?, ?)
                    """,
                    (
                        message_id,
                        identifier,
                        clean_role.value,
                        clean_content,
                        created_at,
                        encoded_metadata,
                    ),
                )
                connection.execute(
                    """
                    UPDATE chat_sessions
                    SET updated_at = ?, last_message_preview = ?
                    WHERE id = ?
                    """,
                    (created_at, _preview(clean_content), identifier),
                )

        message = self.get(message_id)
        if message is None:
            raise ChatRepositoryError("Message could not be stored")
        return message

    def get(self, message_id: object) -> ChatMessage | None:
        """Return one message by its unique id."""
        if not isinstance(message_id, str) or not message_id.strip():
            return None
        with self._database.connection() as connection:
            row = connection.execute(
                """
                SELECT id, session_id, role, content, created_at, metadata
                FROM chat_messages WHERE id = ?
                """,
                (message_id.strip(),),
            ).fetchone()
        return self._from_row(row) if row is not None else None

    def update_content(
        self,
        message_id: object,
        content: object,
        metadata: object = None,
    ) -> ChatMessage | None:
        """Replace a message's content in place, preserving its id and timestamp."""
        if not isinstance(message_id, str) or not message_id.strip():
            return None
        clean_content = _clean_content(content)
        if clean_content is None:
            return None
        identifier = message_id.strip()
        encoded_metadata = _encode_metadata(metadata if metadata is not None else {})
        with self._database.connection() as connection:
            with connection:
                row = connection.execute(
                    "SELECT session_id FROM chat_messages WHERE id = ?", (identifier,)
                ).fetchone()
                if row is None:
                    return None
                session_id = row["session_id"]
                cursor = connection.execute(
                    """
                    UPDATE chat_messages
                    SET content = ?, metadata = ?
                    WHERE id = ?
                    """,
                    (clean_content, encoded_metadata, identifier),
                )
                if cursor.rowcount == 0:
                    return None
                connection.execute(
                    """
                    UPDATE chat_sessions
                    SET updated_at = ?, last_message_preview = ?
                    WHERE id = ?
                    """,
                    (_timestamp(), _preview(clean_content), session_id),
                )
        return self.get(identifier)

    def list_for_session(
        self,
        session_id: object,
        *,
        limit: int | None = None,
        newest_first: bool = False,
    ) -> tuple[ChatMessage, ...]:
        """Load one session's history in chronological order by default."""
        identifier = validate_session_id(session_id)
        if limit is not None and limit <= 0:
            return ()
        direction = "DESC" if newest_first else "ASC"
        with self._database.connection() as connection:
            statement = f"""
                SELECT id, session_id, role, content, created_at, metadata
                FROM chat_messages WHERE session_id = ?
                ORDER BY created_at {direction}, id {direction}
            """
            parameters: tuple[object, ...] = (identifier,)
            if limit is not None:
                statement += " LIMIT ?"
                parameters = (identifier, limit)
            rows = connection.execute(statement, parameters).fetchall()
        return tuple(self._from_row(row) for row in rows)

    def latest(self, session_id: object) -> ChatMessage | None:
        """Return the newest message in one session."""
        identifier = validate_session_id(session_id)
        with self._database.connection() as connection:
            row = connection.execute(
                """
                SELECT id, session_id, role, content, created_at, metadata
                FROM chat_messages WHERE session_id = ?
                ORDER BY created_at DESC, id DESC LIMIT 1
                """,
                (identifier,),
            ).fetchone()
        return self._from_row(row) if row is not None else None

    def delete_for_session(self, session_id: object) -> int:
        """Delete all messages for one session (normally handled by cascade)."""
        identifier = validate_session_id(session_id)
        with self._database.connection() as connection:
            with connection:
                cursor = connection.execute(
                    "DELETE FROM chat_messages WHERE session_id = ?", (identifier,)
                )
        return cursor.rowcount

    @staticmethod
    def _from_row(row: Any) -> ChatMessage:
        """Validate a database row into a domain message model."""
        try:
            return ChatMessage.model_validate(
                {
                    "id": row["id"],
                    "session_id": row["session_id"],
                    "role": row["role"],
                    "content": row["content"],
                    "created_at": row["created_at"],
                    "metadata": _decode_metadata(row["metadata"]),
                }
            )
        except Exception as error:
            raise ChatRepositoryError("Stored message data is invalid") from error
