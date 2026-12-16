"""SQLite-backed LangGraph checkpointer for persistent conversation state."""

from __future__ import annotations

import json
from collections.abc import AsyncIterator, Iterator, Mapping, Sequence
from datetime import datetime, timezone
from typing import Any

from langgraph.checkpoint.base import (
    WRITES_IDX_MAP,
    BaseCheckpointSaver,
    CheckpointTuple,
    get_checkpoint_id,
    get_checkpoint_metadata,
    writes_sort_key,
)

from .database import Database


def _encode_version(version: object) -> str:
    """Encode a channel version as a stable SQLite key."""
    try:
        return json.dumps(version, ensure_ascii=False, sort_keys=True)
    except (TypeError, ValueError):
        return repr(version)


def _thread_config(
    thread_id: str, checkpoint_ns: str, checkpoint_id: str | None = None
) -> dict[str, Any]:
    """Build a LangGraph config scoped to one thread and namespace."""
    configurable: dict[str, Any] = {
        "thread_id": thread_id,
        "checkpoint_ns": checkpoint_ns,
    }
    if checkpoint_id:
        configurable["checkpoint_id"] = checkpoint_id
    return {"configurable": configurable}


class SQLiteCheckpointer(BaseCheckpointSaver[str]):
    """Persist LangGraph checkpoints and writes in the configured SQLite DB."""

    def __init__(self, database: Database) -> None:
        super().__init__()
        self._database = database

    def get_tuple(self, config: Mapping[str, Any]) -> CheckpointTuple | None:
        """Return the requested checkpoint or the latest one for the thread."""
        configurable = config.get("configurable", {})
        thread_id = str(configurable.get("thread_id", ""))
        checkpoint_ns = str(configurable.get("checkpoint_ns", ""))
        if not thread_id:
            return None

        with self._database.connection() as connection:
            if checkpoint_id := get_checkpoint_id(config):
                row = connection.execute(
                    """
                    SELECT * FROM checkpoints
                    WHERE thread_id = ? AND checkpoint_ns = ? AND checkpoint_id = ?
                    """,
                    (thread_id, checkpoint_ns, checkpoint_id),
                ).fetchone()
            else:
                row = connection.execute(
                    """
                    SELECT * FROM checkpoints
                    WHERE thread_id = ? AND checkpoint_ns = ?
                    ORDER BY created_at DESC, checkpoint_id DESC LIMIT 1
                    """,
                    (thread_id, checkpoint_ns),
                ).fetchone()
            if row is None:
                return None

            checkpoint = self.serde.loads_typed(
                (row["checkpoint_type"], bytes(row["checkpoint"]))
            )
            versions = checkpoint.get("channel_versions", {})
            values: dict[str, Any] = {}
            for channel, version in versions.items():
                blob_row = connection.execute(
                    """
                    SELECT blob_type, blob FROM checkpoint_blobs
                    WHERE thread_id = ? AND checkpoint_ns = ? AND channel = ?
                      AND version = ?
                    """,
                    (
                        thread_id,
                        checkpoint_ns,
                        channel,
                        _encode_version(version),
                    ),
                ).fetchone()
                if blob_row is None or blob_row["blob_type"] == "empty":
                    continue
                values[channel] = self.serde.loads_typed(
                    (blob_row["blob_type"], bytes(blob_row["blob"]))
                )

            write_rows = connection.execute(
                """
                SELECT task_id, idx, channel, value_type, value, task_path
                FROM checkpoint_writes
                WHERE thread_id = ? AND checkpoint_ns = ? AND checkpoint_id = ?
                """,
                (thread_id, checkpoint_ns, row["checkpoint_id"]),
            ).fetchall()
            pending_writes = [
                (
                    write["task_id"],
                    write["channel"],
                    self.serde.loads_typed(
                        (write["value_type"], bytes(write["value"]))
                    ),
                )
                for write in sorted(
                    write_rows,
                    key=lambda item: writes_sort_key(
                        item["task_path"], item["task_id"], item["idx"]
                    ),
                )
            ]
            metadata = self.serde.loads_typed(
                (row["metadata_type"], bytes(row["metadata"]))
            )

        parent_config = (
            _thread_config(thread_id, checkpoint_ns, row["parent_checkpoint_id"])
            if row["parent_checkpoint_id"]
            else None
        )
        return CheckpointTuple(
            config=_thread_config(thread_id, checkpoint_ns, row["checkpoint_id"]),
            checkpoint={**checkpoint, "channel_values": values},
            metadata=metadata,
            parent_config=parent_config,
            pending_writes=pending_writes,
        )

    def list(
        self,
        config: Mapping[str, Any] | None,
        *,
        filter: Mapping[str, Any] | None = None,
        before: Mapping[str, Any] | None = None,
        limit: int | None = None,
    ) -> Iterator[CheckpointTuple]:
        """List checkpoints with optional thread, metadata, and time filters."""
        thread_id = None
        checkpoint_ns = None
        checkpoint_id = None
        if config is not None:
            configurable = config.get("configurable", {})
            thread_id = configurable.get("thread_id")
            checkpoint_ns = configurable.get("checkpoint_ns")
            checkpoint_id = get_checkpoint_id(config)
        before_id = get_checkpoint_id(before) if before is not None else None

        statements = ["SELECT * FROM checkpoints WHERE 1 = 1"]
        parameters: list[Any] = []
        if thread_id is not None:
            statements.append("AND thread_id = ?")
            parameters.append(str(thread_id))
        if checkpoint_ns is not None:
            statements.append("AND checkpoint_ns = ?")
            parameters.append(str(checkpoint_ns))
        if checkpoint_id:
            statements.append("AND checkpoint_id = ?")
            parameters.append(checkpoint_id)
        if before_id:
            statements.append("AND checkpoint_id < ?")
            parameters.append(before_id)
        statements.append("ORDER BY created_at DESC, checkpoint_id DESC")
        if limit is not None and limit > 0:
            statements.append("LIMIT ?")
            parameters.append(limit)
        elif limit is not None:
            return

        with self._database.connection() as connection:
            rows = connection.execute(
                " ".join(statements), tuple(parameters)
            ).fetchall()
            for row in rows:
                metadata = self.serde.loads_typed(
                    (row["metadata_type"], bytes(row["metadata"]))
                )
                if filter and not all(
                    metadata.get(key) == value for key, value in filter.items()
                ):
                    continue
                yield self._tuple_from_row(connection, row, metadata)

    def put(
        self,
        config: Mapping[str, Any],
        checkpoint: Mapping[str, Any],
        metadata: Mapping[str, Any],
        new_versions: Mapping[str, Any],
    ) -> dict[str, Any]:
        """Persist one checkpoint and its changed channel values."""
        configurable = config.get("configurable", {})
        thread_id = str(configurable["thread_id"])
        checkpoint_ns = str(configurable.get("checkpoint_ns", ""))
        checkpoint_id = str(checkpoint["id"])
        parent_id = configurable.get("checkpoint_id")
        created_at = datetime.now(tz=timezone.utc).isoformat()
        stored_checkpoint = dict(checkpoint)
        raw_values = stored_checkpoint.pop("channel_values", {})
        values = raw_values if isinstance(raw_values, Mapping) else {}

        checkpoint_blob = self.serde.dumps_typed(stored_checkpoint)
        metadata_blob = self.serde.dumps_typed(get_checkpoint_metadata(config, metadata))
        blobs = [
            (
                thread_id,
                checkpoint_ns,
                str(channel),
                _encode_version(version),
                *(
                    self.serde.dumps_typed(values[channel])
                    if channel in values
                    else ("empty", b"")
                ),
            )
            for channel, version in new_versions.items()
        ]

        with self._database.connection() as connection:
            with connection:
                connection.executemany(
                    """
                    INSERT INTO checkpoint_blobs(
                        thread_id, checkpoint_ns, channel, version, blob_type, blob
                    ) VALUES (?, ?, ?, ?, ?, ?)
                    ON CONFLICT(thread_id, checkpoint_ns, channel, version)
                    DO UPDATE SET blob_type = excluded.blob_type, blob = excluded.blob
                    """,
                    blobs,
                )
                connection.execute(
                    """
                    INSERT INTO checkpoints(
                        thread_id, checkpoint_ns, checkpoint_id, parent_checkpoint_id,
                        checkpoint_type, checkpoint, metadata_type, metadata, created_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT(thread_id, checkpoint_ns, checkpoint_id)
                    DO UPDATE SET
                        parent_checkpoint_id = excluded.parent_checkpoint_id,
                        checkpoint_type = excluded.checkpoint_type,
                        checkpoint = excluded.checkpoint,
                        metadata_type = excluded.metadata_type,
                        metadata = excluded.metadata,
                        created_at = excluded.created_at
                    """,
                    (
                        thread_id,
                        checkpoint_ns,
                        checkpoint_id,
                        parent_id,
                        checkpoint_blob[0],
                        checkpoint_blob[1],
                        metadata_blob[0],
                        metadata_blob[1],
                        created_at,
                    ),
                )

        return _thread_config(thread_id, checkpoint_ns, checkpoint_id)

    def put_writes(
        self,
        config: Mapping[str, Any],
        writes: Sequence[tuple[str, Any]],
        task_id: str,
        task_path: str = "",
    ) -> None:
        """Persist intermediate writes for one checkpoint."""
        configurable = config.get("configurable", {})
        thread_id = str(configurable["thread_id"])
        checkpoint_ns = str(configurable.get("checkpoint_ns", ""))
        checkpoint_id = str(configurable["checkpoint_id"])
        rows: list[tuple[Any, ...]] = []

        with self._database.connection() as connection:
            for index, (channel, value) in enumerate(writes):
                write_index = WRITES_IDX_MAP.get(channel, index)
                if write_index >= 0:
                    existing = connection.execute(
                        """
                        SELECT 1 FROM checkpoint_writes
                        WHERE thread_id = ? AND checkpoint_ns = ? AND checkpoint_id = ?
                          AND task_id = ? AND idx = ?
                        """,
                        (thread_id, checkpoint_ns, checkpoint_id, task_id, write_index),
                    ).fetchone()
                    if existing is not None:
                        continue
                serialized = self.serde.dumps_typed(value)
                rows.append(
                    (
                        thread_id,
                        checkpoint_ns,
                        checkpoint_id,
                        task_id,
                        write_index,
                        str(channel),
                        serialized[0],
                        serialized[1],
                        task_path,
                    )
                )
            with connection:
                connection.executemany(
                    """
                    INSERT OR IGNORE INTO checkpoint_writes(
                        thread_id, checkpoint_ns, checkpoint_id, task_id, idx,
                        channel, value_type, value, task_path
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    rows,
                )

    def delete_thread(self, thread_id: str) -> None:
        """Delete all persisted state for one thread."""
        identifier = str(thread_id)
        with self._database.connection() as connection:
            with connection:
                connection.execute(
                    "DELETE FROM checkpoint_writes WHERE thread_id = ?", (identifier,)
                )
                connection.execute(
                    "DELETE FROM checkpoint_blobs WHERE thread_id = ?", (identifier,)
                )
                connection.execute(
                    "DELETE FROM checkpoints WHERE thread_id = ?", (identifier,)
                )

    def _tuple_from_row(
        self, connection: Any, row: Mapping[str, Any], metadata: Mapping[str, Any]
    ) -> CheckpointTuple:
        """Build a checkpoint tuple from one database row."""
        thread_id = row["thread_id"]
        checkpoint_ns = row["checkpoint_ns"]
        checkpoint_id = row["checkpoint_id"]
        checkpoint = self.serde.loads_typed(
            (row["checkpoint_type"], bytes(row["checkpoint"]))
        )
        values: dict[str, Any] = {}
        for channel, version in checkpoint.get("channel_versions", {}).items():
            blob_row = connection.execute(
                """
                SELECT blob_type, blob FROM checkpoint_blobs
                WHERE thread_id = ? AND checkpoint_ns = ? AND channel = ?
                  AND version = ?
                """,
                (
                    thread_id,
                    checkpoint_ns,
                    channel,
                    _encode_version(version),
                ),
            ).fetchone()
            if blob_row is None or blob_row["blob_type"] == "empty":
                continue
            values[channel] = self.serde.loads_typed(
                (blob_row["blob_type"], bytes(blob_row["blob"]))
            )
        write_rows = connection.execute(
            """
            SELECT task_id, idx, channel, value_type, value, task_path
            FROM checkpoint_writes
            WHERE thread_id = ? AND checkpoint_ns = ? AND checkpoint_id = ?
            """,
            (thread_id, checkpoint_ns, checkpoint_id),
        ).fetchall()
        pending_writes = [
            (
                write["task_id"],
                write["channel"],
                self.serde.loads_typed((write["value_type"], bytes(write["value"]))),
            )
            for write in sorted(
                write_rows,
                key=lambda item: writes_sort_key(
                    item["task_path"], item["task_id"], item["idx"]
                ),
            )
        ]
        return CheckpointTuple(
            config=_thread_config(thread_id, checkpoint_ns, checkpoint_id),
            checkpoint={**checkpoint, "channel_values": values},
            metadata=dict(metadata),
            parent_config=(
                _thread_config(thread_id, checkpoint_ns, row["parent_checkpoint_id"])
                if row["parent_checkpoint_id"]
                else None
            ),
            pending_writes=pending_writes,
        )

    async def aget_tuple(self, config: Mapping[str, Any]) -> CheckpointTuple | None:
        """Async wrapper around the synchronous checkpoint lookup."""
        return self.get_tuple(config)

    async def alist(
        self,
        config: Mapping[str, Any] | None,
        *,
        filter: Mapping[str, Any] | None = None,
        before: Mapping[str, Any] | None = None,
        limit: int | None = None,
    ) -> AsyncIterator[CheckpointTuple]:
        """Async wrapper around checkpoint listing."""
        for item in self.list(config, filter=filter, before=before, limit=limit):
            yield item

    async def aput(
        self,
        config: Mapping[str, Any],
        checkpoint: Mapping[str, Any],
        metadata: Mapping[str, Any],
        new_versions: Mapping[str, Any],
    ) -> dict[str, Any]:
        """Async wrapper around checkpoint storage."""
        return self.put(config, checkpoint, metadata, new_versions)

    async def aput_writes(
        self,
        config: Mapping[str, Any],
        writes: Sequence[tuple[str, Any]],
        task_id: str,
        task_path: str = "",
    ) -> None:
        """Async wrapper around intermediate write storage."""
        self.put_writes(config, writes, task_id, task_path)
