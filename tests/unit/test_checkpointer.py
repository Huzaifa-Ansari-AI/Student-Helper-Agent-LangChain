"""Tests for SQLite-backed LangGraph checkpoint persistence."""

from __future__ import annotations

from pathlib import Path
from typing import Any

from persistence import Database, SQLiteCheckpointer


def _config(thread_id: str, checkpoint_id: str | None = None) -> dict[str, Any]:
    configurable: dict[str, Any] = {"thread_id": thread_id, "checkpoint_ns": ""}
    if checkpoint_id:
        configurable["checkpoint_id"] = checkpoint_id
    return {"configurable": configurable}


def _checkpoint(identifier: str, content: str) -> dict[str, Any]:
    return {
        "v": 1,
        "id": identifier,
        "ts": "2026-01-01T00:00:00+00:00",
        "channel_values": {"messages": [{"role": "user", "content": content}]},
        "channel_versions": {"messages": 1},
        "versions_seen": {},
    }


def test_checkpoint_roundtrip_is_thread_scoped(tmp_path: Path) -> None:
    database = Database(tmp_path / "checkpoints.db")
    first = SQLiteCheckpointer(database)
    second = SQLiteCheckpointer(database)

    first.put(
        _config("session-a"),
        _checkpoint("cp-a", "remember this"),
        {"source": "loop", "step": 1},
        {"messages": 1},
    )
    first.put_writes(
        _config("session-a", "cp-a"),
        [("messages", {"role": "assistant", "content": "stored write"})],
        "task-1",
    )

    restored = second.get_tuple(_config("session-a"))

    assert restored is not None
    assert restored.checkpoint["channel_values"]["messages"] == [
        {"role": "user", "content": "remember this"}
    ]
    assert restored.metadata["source"] == "loop"
    assert restored.pending_writes == [
        ("task-1", "messages", {"role": "assistant", "content": "stored write"})
    ]
    assert second.get_tuple(_config("session-b")) is None


def test_checkpoint_list_and_delete_thread(tmp_path: Path) -> None:
    database = Database(tmp_path / "checkpoints.db")
    checkpointer = SQLiteCheckpointer(database)

    checkpointer.put(
        _config("session-a"),
        _checkpoint("cp-a", "one"),
        {"source": "loop"},
        {"messages": 1},
    )
    checkpointer.put(
        _config("session-a", "cp-a"),
        _checkpoint("cp-b", "two"),
        {"source": "loop"},
        {"messages": 2},
    )
    checkpointer.put(
        _config("session-b"),
        _checkpoint("cp-c", "other"),
        {"source": "loop"},
        {"messages": 1},
    )

    listed = list(checkpointer.list(_config("session-a")))
    assert {item.checkpoint["id"] for item in listed} == {"cp-a", "cp-b"}

    checkpointer.delete_thread("session-a")
    assert checkpointer.get_tuple(_config("session-a")) is None
    assert checkpointer.get_tuple(_config("session-b")) is not None
