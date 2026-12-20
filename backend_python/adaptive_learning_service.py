"""
STOIC Adaptive Learning Engine Service
SQLite-backed persistent knowledge, performance metrics, mastery Bayesian smoothing,
3D anatomical mesh labeling, and private student resource retrieval.
"""

import os
import re
import sqlite3
import uuid
from contextlib import contextmanager
from datetime import datetime, timezone
from typing import Dict, Any, Iterator, List, Optional

from config import LEARNING_DB


def extract_words(text: str) -> set:
    return set(re.findall(r"[a-z0-9]+", text.lower()))


class AdaptiveLearningService:
    def __init__(self, database_path: Optional[str] = None):
        self.db_path = database_path or LEARNING_DB
        self._mem_conn: Optional[sqlite3.Connection] = None
        if self.db_path == ":memory:":
            self._mem_conn = sqlite3.connect(":memory:", timeout=5.0, check_same_thread=False)
            self._mem_conn.row_factory = sqlite3.Row
            self._mem_conn.execute("PRAGMA busy_timeout=5000;")
            self._mem_conn.execute("PRAGMA foreign_keys = ON;")
        self._init_db()

    @contextmanager
    def _connection(self) -> Iterator[sqlite3.Connection]:
        if self._mem_conn is not None:
            try:
                yield self._mem_conn
                self._mem_conn.commit()
            except Exception:
                self._mem_conn.rollback()
                raise
            return

        conn = sqlite3.connect(self.db_path, timeout=5.0)
        try:
            conn.row_factory = sqlite3.Row
            conn.execute("PRAGMA busy_timeout=5000;")
            conn.execute("PRAGMA journal_mode=WAL;")
            conn.execute("PRAGMA foreign_keys = ON;")
            yield conn
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()

    def close(self):
        if self._mem_conn is not None:
            try:
                self._mem_conn.close()
            except Exception:
                pass
            self._mem_conn = None

    def __del__(self):
        self.close()

    def _init_db(self):
        with self._connection() as conn:
            conn.executescript("""
            CREATE TABLE IF NOT EXISTS resources (
                id TEXT PRIMARY KEY,
                owner_id TEXT NOT NULL,
                topic TEXT NOT NULL,
                content TEXT NOT NULL,
                approved INTEGER NOT NULL DEFAULT 0
            );

            CREATE TABLE IF NOT EXISTS performance (
                user_id TEXT NOT NULL,
                topic TEXT NOT NULL,
                attempts INTEGER NOT NULL DEFAULT 0,
                correct INTEGER NOT NULL DEFAULT 0,
                PRIMARY KEY (user_id, topic)
            );

            CREATE TABLE IF NOT EXISTS anatomy_labels (
                id TEXT PRIMARY KEY,
                resource_id TEXT NOT NULL REFERENCES resources(id),
                model_id TEXT NOT NULL,
                mesh_name TEXT NOT NULL,
                label TEXT NOT NULL,
                description TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS audit (
                created_at TEXT NOT NULL,
                action TEXT NOT NULL,
                record_id TEXT NOT NULL
            );
            """)

    def add_resource(self, user_id: str, topic: str, extracted_text: str) -> str:
        """Store plain text extracted by user upload."""
        if not topic.strip() or not extracted_text.strip():
            raise ValueError("Topic and resource text are required.")
        if len(extracted_text) > 500_000:
            raise ValueError("Split this resource into smaller documents (< 500KB).")

        resource_id = str(uuid.uuid4())
        with self._connection() as conn:
            conn.execute(
                "INSERT INTO resources VALUES (?, ?, ?, ?, 0)",  # Require reviewer approval before retrieval
                (resource_id, user_id, topic.strip(), extracted_text),
            )
        return resource_id

    def approve_resource(self, resource_id: str):
        """Reviewer approval for content."""
        with self._connection() as conn:
            result = conn.execute(
                "UPDATE resources SET approved = 1 WHERE id = ?",
                (resource_id,),
            )
            if result.rowcount != 1:
                raise ValueError("Resource not found.")
            conn.execute(
                "INSERT INTO audit VALUES (?, ?, ?)",
                (
                    datetime.now(timezone.utc).isoformat(),
                    "resource_approved",
                    resource_id,
                ),
            )

    def retrieve(self, user_id: str, topic: str, query: str, limit: int = 4) -> List[Dict[str, Any]]:
        with self._connection() as conn:
            rows = conn.execute(
                """
                SELECT id, content FROM resources
                WHERE owner_id = ? AND topic = ? AND approved = 1
                """,
                (user_id, topic),
            ).fetchall()

        query_words = extract_words(query)
        chunks = []
        for row in rows:
            content = row["content"]
            for start in range(0, len(content), 1000):
                text = content[start : start + 1200]
                score = len(query_words & extract_words(text))
                if score:
                    chunks.append({
                        "source_id": row["id"],
                        "text": text,
                        "score": score,
                    })

        return sorted(chunks, key=lambda c: c["score"], reverse=True)[:limit]

    def record_answer(self, user_id: str, topic: str, correct: bool) -> Dict[str, Any]:
        """Records student quiz performance."""
        with self._connection() as conn:
            conn.execute(
                """
                INSERT INTO performance VALUES (?, ?, 1, ?)
                ON CONFLICT(user_id, topic) DO UPDATE SET
                    attempts = attempts + 1,
                    correct = correct + excluded.correct
                """,
                (user_id, topic, int(correct)),
            )
        return self.get_learning_plan(user_id, topic)

    def get_learning_plan(self, user_id: str, topic: str) -> Dict[str, Any]:
        """Calculates Bayesian-smoothed mastery score and recommended learning depth."""
        with self._connection() as conn:
            row = conn.execute(
                "SELECT * FROM performance WHERE user_id = ? AND topic = ?",
                (user_id, topic),
            ).fetchone()

        attempts = row["attempts"] if row else 0
        correct = row["correct"] if row else 0

        # Bayesian smoothing: avoids extreme 0% or 100% on first question
        mastery = (correct + 1) / (attempts + 2)
        difficulty = (
            "beginner" if attempts < 5 or mastery < 0.5
            else "intermediate" if mastery < 0.8
            else "advanced"
        )

        return {
            "topic": topic,
            "attempts": attempts,
            "correct": correct,
            "mastery_estimate": round(mastery, 3),
            "difficulty": difficulty,
            "recommend_3d_review": attempts < 5 or mastery < 0.6,
        }

    def add_anatomy_label(
        self, resource_id: str, model_id: str, mesh_name: str, label: str, description: str
    ) -> str:
        label_id = str(uuid.uuid4())
        with self._connection() as conn:
            conn.execute(
                "INSERT INTO anatomy_labels VALUES (?, ?, ?, ?, ?, ?)",
                (label_id, resource_id, model_id, mesh_name, label, description),
            )
        return label_id

    def get_anatomy_labels(self, user_id: str, model_id: str) -> List[Dict[str, Any]]:
        with self._connection() as conn:
            rows = conn.execute(
                """
                SELECT a.mesh_name, a.label, a.description,
                       a.resource_id AS source_id
                FROM anatomy_labels a
                JOIN resources r ON r.id = a.resource_id
                WHERE r.owner_id = ? AND r.approved = 1 AND a.model_id = ?
                """,
                (user_id, model_id),
            ).fetchall()
        return [dict(row) for row in rows]

    def list_resources(self, user_id: str, topic: Optional[str] = None) -> List[Dict[str, Any]]:
        with self._connection() as conn:
            if topic:
                rows = conn.execute(
                    """
                    SELECT id, owner_id, topic, approved, length(content) as content_length,
                           substr(content, 1, 160) as preview
                    FROM resources
                    WHERE owner_id = ? AND topic = ?
                    ORDER BY id DESC
                    """,
                    (user_id, topic),
                ).fetchall()
            else:
                rows = conn.execute(
                    """
                    SELECT id, owner_id, topic, approved, length(content) as content_length,
                           substr(content, 1, 160) as preview
                    FROM resources
                    WHERE owner_id = ?
                    ORDER BY id DESC
                    """,
                    (user_id,),
                ).fetchall()
        return [dict(row) for row in rows]


# Singleton adaptive service
adaptive_service = AdaptiveLearningService()
