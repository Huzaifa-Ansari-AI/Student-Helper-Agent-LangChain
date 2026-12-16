"""SQLite connection and schema management for local persistence."""

from __future__ import annotations

import sqlite3
from contextlib import contextmanager
from pathlib import Path
from typing import Iterator

from config.settings import PROJECT_ROOT

SCHEMA_VERSION = 1

SCHEMA = """
CREATE TABLE IF NOT EXISTS schema_info (
    name TEXT PRIMARY KEY,
    value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS chat_sessions (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    last_message_preview TEXT
);

CREATE TABLE IF NOT EXISTS chat_messages (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at TEXT NOT NULL,
    metadata TEXT NOT NULL DEFAULT '{}',
    FOREIGN KEY (session_id) REFERENCES chat_sessions(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_chat_messages_session
    ON chat_messages(session_id, created_at, id);

CREATE TABLE IF NOT EXISTS checkpoints (
    thread_id TEXT NOT NULL,
    checkpoint_ns TEXT NOT NULL,
    checkpoint_id TEXT NOT NULL,
    parent_checkpoint_id TEXT,
    checkpoint_type TEXT NOT NULL,
    checkpoint BLOB NOT NULL,
    metadata_type TEXT NOT NULL,
    metadata BLOB NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (thread_id, checkpoint_ns, checkpoint_id)
);

CREATE TABLE IF NOT EXISTS checkpoint_blobs (
    thread_id TEXT NOT NULL,
    checkpoint_ns TEXT NOT NULL,
    channel TEXT NOT NULL,
    version TEXT NOT NULL,
    blob_type TEXT NOT NULL,
    blob BLOB NOT NULL,
    PRIMARY KEY (thread_id, checkpoint_ns, channel, version)
);

CREATE TABLE IF NOT EXISTS checkpoint_writes (
    thread_id TEXT NOT NULL,
    checkpoint_ns TEXT NOT NULL,
    checkpoint_id TEXT NOT NULL,
    task_id TEXT NOT NULL,
    idx INTEGER NOT NULL,
    channel TEXT NOT NULL,
    value_type TEXT NOT NULL,
    value BLOB NOT NULL,
    task_path TEXT NOT NULL DEFAULT '',
    PRIMARY KEY (thread_id, checkpoint_ns, checkpoint_id, task_id, idx)
);

CREATE INDEX IF NOT EXISTS idx_checkpoints_thread
    ON checkpoints(thread_id, checkpoint_ns, created_at);
"""


class DatabaseError(RuntimeError):
    """Raised when local persistence cannot be initialized or accessed."""


class Database:
    """Own the configured SQLite database path and initialise its schema."""

    def __init__(self, path: Path | str) -> None:
        candidate = Path(path).expanduser()
        if not candidate.is_absolute():
            candidate = PROJECT_ROOT / candidate
        self.path = candidate.resolve()
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self._initialize()

    @contextmanager
    def connection(self) -> Iterator[sqlite3.Connection]:
        """Yield a configured connection that is closed after use."""
        try:
            connection = sqlite3.connect(self.path, timeout=10.0)
        except sqlite3.Error as error:
            raise DatabaseError("Local database could not be opened") from error

        connection.row_factory = sqlite3.Row
        try:
            connection.execute("PRAGMA foreign_keys = ON")
            connection.execute("PRAGMA busy_timeout = 5000")
            yield connection
        except sqlite3.Error as error:
            raise DatabaseError("Local database operation failed") from error
        finally:
            connection.close()

    def _initialize(self) -> None:
        """Create the schema once; repeated startup is safe."""
        try:
            with self.connection() as connection:
                connection.execute("PRAGMA foreign_keys = OFF")
                with connection:
                    connection.executescript(SCHEMA)
                    self._migrate_checkpoint_writes(connection)
                    connection.execute(
                        "INSERT OR REPLACE INTO schema_info(name, value) VALUES (?, ?)",
                        ("version", str(SCHEMA_VERSION)),
                    )
                connection.execute("PRAGMA foreign_keys = ON")
        except sqlite3.Error as error:
            raise DatabaseError("Local database schema could not be initialized") from error

    @staticmethod
    def _migrate_checkpoint_writes(connection: sqlite3.Connection) -> None:
        """Remove an obsolete foreign key that blocked early intermediate writes."""
        foreign_keys = connection.execute(
            "PRAGMA foreign_key_list(checkpoint_writes)"
        ).fetchall()
        if not foreign_keys:
            return
        connection.execute(
            "ALTER TABLE checkpoint_writes RENAME TO checkpoint_writes_with_fk"
        )
        connection.execute(
            """
            CREATE TABLE checkpoint_writes (
                thread_id TEXT NOT NULL,
                checkpoint_ns TEXT NOT NULL,
                checkpoint_id TEXT NOT NULL,
                task_id TEXT NOT NULL,
                idx INTEGER NOT NULL,
                channel TEXT NOT NULL,
                value_type TEXT NOT NULL,
                value BLOB NOT NULL,
                task_path TEXT NOT NULL DEFAULT '',
                PRIMARY KEY (thread_id, checkpoint_ns, checkpoint_id, task_id, idx)
            )
            """
        )
        connection.execute(
            """
            INSERT INTO checkpoint_writes(
                thread_id, checkpoint_ns, checkpoint_id, task_id, idx,
                channel, value_type, value, task_path
            )
            SELECT
                thread_id, checkpoint_ns, checkpoint_id, task_id, idx,
                channel, value_type, value, task_path
            FROM checkpoint_writes_with_fk
            """
        )
        connection.execute("DROP TABLE checkpoint_writes_with_fk")
