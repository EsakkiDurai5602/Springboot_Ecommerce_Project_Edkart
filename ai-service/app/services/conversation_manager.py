import json
import os
import sqlite3
import threading
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from app.config.settings import settings
from app.schemas.chat import ConversationDetail, ConversationSummary, MessageSchema


class ConversationManager:
    def __init__(self, db_path: Optional[str] = None):
        self.db_path = db_path or settings.CONVERSATION_DB_PATH
        parent = os.path.dirname(self.db_path)
        if parent:
            os.makedirs(parent, exist_ok=True)
        self._lock = threading.Lock()
        self._init_db()

    def _get_connection(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path, timeout=10.0, check_same_thread=False)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON")
        conn.execute("PRAGMA busy_timeout = 5000")
        return conn

    def _init_db(self) -> None:
        with self._lock, self._get_connection() as conn:
            conn.execute("PRAGMA journal_mode = WAL")
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS conversations (
                    id TEXT PRIMARY KEY,
                    user_id INTEGER NOT NULL,
                    user_role TEXT NOT NULL,
                    title TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                )
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS messages (
                    id TEXT PRIMARY KEY,
                    conversation_id TEXT NOT NULL,
                    role TEXT NOT NULL,
                    content TEXT NOT NULL,
                    tool_executed TEXT,
                    data_json TEXT,
                    created_at TEXT NOT NULL,
                    FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
                )
                """
            )
            conn.execute("CREATE INDEX IF NOT EXISTS idx_conv_user ON conversations(user_id, user_role)")
            conn.execute("CREATE INDEX IF NOT EXISTS idx_msg_conv_created ON messages(conversation_id, created_at)")
            conn.commit()

    @staticmethod
    def _now_iso() -> str:
        return datetime.now(timezone.utc).isoformat()

    def get_or_create(
        self,
        user_id: int,
        user_role: str,
        conversation_id: Optional[str] = None,
        initial_title: str = "New Shopping Assistant Chat",
    ) -> str:
        with self._lock, self._get_connection() as conn:
            if conversation_id:
                row = conn.execute(
                    "SELECT id FROM conversations WHERE id = ? AND user_id = ?",
                    (conversation_id, user_id),
                ).fetchone()
                if row:
                    return row["id"]

            new_id = f"conv_{uuid.uuid4().hex[:12]}"
            now = self._now_iso()
            safe_title = (initial_title or "New Chat").strip()[:80]
            conn.execute(
                "INSERT INTO conversations (id, user_id, user_role, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
                (new_id, user_id, user_role, safe_title, now, now),
            )
            conn.commit()
            return new_id

    def add_message(
        self,
        conversation_id: str,
        user_id: int,
        role: str,
        content: str,
        tool_executed: Optional[str] = None,
        data: Optional[Dict[str, Any]] = None,
    ) -> None:
        with self._lock, self._get_connection() as conn:
            row = conn.execute(
                "SELECT id FROM conversations WHERE id = ? AND user_id = ?",
                (conversation_id, user_id),
            ).fetchone()
            if not row:
                raise PermissionError("Access denied: Conversation does not belong to authenticated user")

            msg_id = f"msg_{uuid.uuid4().hex[:12]}"
            now = self._now_iso()
            data_json = json.dumps(data) if data is not None else None

            conn.execute(
                "INSERT INTO messages (id, conversation_id, role, content, tool_executed, data_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
                (msg_id, conversation_id, role, content, tool_executed, data_json, now),
            )
            conn.execute("UPDATE conversations SET updated_at = ? WHERE id = ?", (now, conversation_id))
            conn.commit()

    def get_conversation(self, conversation_id: str, user_id: int) -> Optional[ConversationDetail]:
        with self._lock, self._get_connection() as conn:
            conv = conn.execute(
                "SELECT * FROM conversations WHERE id = ? AND user_id = ?",
                (conversation_id, user_id),
            ).fetchone()
            if not conv:
                return None

            msg_rows = conn.execute(
                "SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at ASC",
                (conversation_id,),
            ).fetchall()

            messages = [
                MessageSchema(
                    id=r["id"],
                    role=r["role"],
                    content=r["content"],
                    timestamp=r["created_at"],
                    tool_executed=r["tool_executed"],
                    data=json.loads(r["data_json"]) if r["data_json"] else None,
                )
                for r in msg_rows
            ]

            return ConversationDetail(
                id=conv["id"],
                title=conv["title"],
                user_id=conv["user_id"],
                user_role=conv["user_role"],
                created_at=conv["created_at"],
                updated_at=conv["updated_at"],
                messages=messages,
            )

    def list_user_conversations(self, user_id: int, user_role: str) -> List[ConversationSummary]:
        with self._lock, self._get_connection() as conn:
            rows = conn.execute(
                """
                SELECT c.*, COUNT(m.id) AS msg_count
                FROM conversations c
                LEFT JOIN messages m ON c.id = m.conversation_id
                WHERE c.user_id = ? AND c.user_role = ?
                GROUP BY c.id
                ORDER BY c.updated_at DESC
                """,
                (user_id, user_role),
            ).fetchall()

            return [
                ConversationSummary(
                    id=r["id"],
                    title=r["title"],
                    user_id=r["user_id"],
                    user_role=r["user_role"],
                    created_at=r["created_at"],
                    updated_at=r["updated_at"],
                    message_count=r["msg_count"],
                )
                for r in rows
            ]

    def delete_conversation(self, conversation_id: str, user_id: int) -> bool:
        with self._lock, self._get_connection() as conn:
            cur = conn.execute(
                "DELETE FROM conversations WHERE id = ? AND user_id = ?",
                (conversation_id, user_id),
            )
            conn.commit()
            return cur.rowcount > 0

    def get_recent_history(self, conversation_id: str, user_id: int, limit: int = 8) -> List[Dict[str, str]]:
        with self._lock, self._get_connection() as conn:
            rows = conn.execute(
                """
                SELECT m.role, m.content
                FROM messages m
                INNER JOIN conversations c ON c.id = m.conversation_id
                WHERE m.conversation_id = ? AND c.user_id = ?
                ORDER BY m.created_at DESC
                LIMIT ?
                """,
                (conversation_id, user_id, limit),
            ).fetchall()
            return [{"role": r["role"], "content": r["content"]} for r in reversed(rows)]

    def get_recent_products(self, conversation_id: str, user_id: int) -> List[Dict[str, Any]]:
        with self._lock, self._get_connection() as conn:
            rows = conn.execute(
                """
                SELECT m.data_json
                FROM messages m
                INNER JOIN conversations c ON c.id = m.conversation_id
                WHERE m.conversation_id = ? AND c.user_id = ? AND m.role = 'assistant' AND m.data_json IS NOT NULL
                ORDER BY m.created_at DESC
                LIMIT 5
                """,
                (conversation_id, user_id),
            ).fetchall()
            for r in rows:
                try:
                    data = json.loads(r["data_json"])
                    if isinstance(data, dict) and isinstance(data.get("products"), list) and data["products"]:
                        return data["products"]
                except Exception:
                    continue
            return []

    def get_recent_coupon(self, conversation_id: str, user_id: int) -> Optional[str]:
        with self._lock, self._get_connection() as conn:
            rows = conn.execute(
                """
                SELECT m.data_json
                FROM messages m
                INNER JOIN conversations c ON c.id = m.conversation_id
                WHERE m.conversation_id = ? AND c.user_id = ? AND m.role = 'assistant' AND m.data_json IS NOT NULL
                ORDER BY m.created_at DESC
                LIMIT 8
                """,
                (conversation_id, user_id),
            ).fetchall()
            for r in rows:
                try:
                    data = json.loads(r["data_json"])
                    if not isinstance(data, dict):
                        continue
                    action = data.get("action")
                    if action == "REDIRECT_CHECKOUT":
                        return data.get("coupon_code") or None
                    if action == "APPLY_COUPON" and data.get("coupon_code"):
                        return str(data["coupon_code"])
                except Exception:
                    continue
            return None

    def get_last_assistant_action(self, conversation_id: str, user_id: int) -> Optional[str]:
        with self._lock, self._get_connection() as conn:
            row = conn.execute(
                """
                SELECT m.data_json
                FROM messages m
                INNER JOIN conversations c ON c.id = m.conversation_id
                WHERE m.conversation_id = ? AND c.user_id = ? AND m.role = 'assistant'
                ORDER BY m.created_at DESC
                LIMIT 1
                """,
                (conversation_id, user_id),
            ).fetchone()
            if not row or not row["data_json"]:
                return None
            try:
                data = json.loads(row["data_json"])
                if isinstance(data, dict):
                    return data.get("action")
            except Exception:
                return None
            return None


conversation_manager = ConversationManager()
