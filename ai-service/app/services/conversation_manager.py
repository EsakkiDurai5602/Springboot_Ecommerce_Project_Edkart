import os
import sqlite3
import uuid
import json
from datetime import datetime
from typing import List, Dict, Any, Optional
from app.config.settings import settings
from app.schemas.chat import ConversationSummary, ConversationDetail, MessageSchema

class ConversationManager:
    def __init__(self):
        os.makedirs(os.path.dirname(settings.CONVERSATION_DB_PATH), exist_ok=True)
        self.db_path = settings.CONVERSATION_DB_PATH
        self._init_db()

    def _get_connection(self):
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        return conn

    def _init_db(self):
        with self._get_connection() as conn:
            conn.execute("""
                CREATE TABLE IF NOT EXISTS conversations (
                    id TEXT PRIMARY KEY,
                    user_id INTEGER NOT NULL,
                    user_role TEXT NOT NULL,
                    title TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                )
            """)
            conn.execute("""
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
            """)
            conn.execute("CREATE INDEX IF NOT EXISTS idx_conv_user ON conversations(user_id, user_role)")
            conn.execute("CREATE INDEX IF NOT EXISTS idx_msg_conv ON messages(conversation_id)")
            conn.commit()

    def get_or_create(self, user_id: int, user_role: str, conversation_id: Optional[str] = None, initial_title: str = "New Shopping Assistant Chat") -> str:
        with self._get_connection() as conn:
            if conversation_id:
                row = conn.execute(
                    "SELECT id FROM conversations WHERE id = ? AND user_id = ?",
                    (conversation_id, user_id)
                ).fetchone()
                if row:
                    return row["id"]

            new_id = f"conv_{uuid.uuid4().hex[:12]}"
            now = datetime.utcnow().isoformat()
            conn.execute(
                "INSERT INTO conversations (id, user_id, user_role, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
                (new_id, user_id, user_role, initial_title, now, now)
            )
            conn.commit()
            return new_id

    def add_message(self, conversation_id: str, user_id: int, role: str, content: str, tool_executed: Optional[str] = None, data: Optional[Dict[str, Any]] = None):
        with self._get_connection() as conn:
            # Enforce ownership before appending message
            row = conn.execute("SELECT id FROM conversations WHERE id = ? AND user_id = ?", (conversation_id, user_id)).fetchone()
            if not row:
                raise PermissionError("Access denied: Conversation does not belong to authenticated user")

            msg_id = f"msg_{uuid.uuid4().hex[:12]}"
            now = datetime.utcnow().isoformat()
            data_json = json.dumps(data) if data is not None else None

            conn.execute(
                "INSERT INTO messages (id, conversation_id, role, content, tool_executed, data_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
                (msg_id, conversation_id, role, content, tool_executed, data_json, now)
            )
            conn.execute("UPDATE conversations SET updated_at = ? WHERE id = ?", (now, conversation_id))
            conn.commit()

    def get_conversation(self, conversation_id: str, user_id: int) -> Optional[ConversationDetail]:
        with self._get_connection() as conn:
            conv = conn.execute(
                "SELECT * FROM conversations WHERE id = ? AND user_id = ?",
                (conversation_id, user_id)
            ).fetchone()
            if not conv:
                return None

            msg_rows = conn.execute(
                "SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at ASC",
                (conversation_id,)
            ).fetchall()

            messages = []
            for r in msg_rows:
                data = json.loads(r["data_json"]) if r["data_json"] else None
                messages.append(MessageSchema(
                    id=r["id"],
                    role=r["role"],
                    content=r["content"],
                    timestamp=r["created_at"],
                    tool_executed=r["tool_executed"],
                    data=data
                ))

            return ConversationDetail(
                id=conv["id"],
                title=conv["title"],
                user_id=conv["user_id"],
                user_role=conv["user_role"],
                created_at=conv["created_at"],
                updated_at=conv["updated_at"],
                messages=messages
            )

    def list_user_conversations(self, user_id: int, user_role: str) -> List[ConversationSummary]:
        with self._get_connection() as conn:
            rows = conn.execute("""
                SELECT c.*, COUNT(m.id) as msg_count 
                FROM conversations c 
                LEFT JOIN messages m ON c.id = m.conversation_id 
                WHERE c.user_id = ? AND c.user_role = ?
                GROUP BY c.id 
                ORDER BY c.updated_at DESC
            """, (user_id, user_role)).fetchall()

            summaries = []
            for r in rows:
                summaries.append(ConversationSummary(
                    id=r["id"],
                    title=r["title"],
                    user_id=r["user_id"],
                    user_role=r["user_role"],
                    created_at=r["created_at"],
                    updated_at=r["updated_at"],
                    message_count=r["msg_count"]
                ))
            return summaries

    def delete_conversation(self, conversation_id: str, user_id: int) -> bool:
        with self._get_connection() as conn:
            cur = conn.execute(
                "DELETE FROM conversations WHERE id = ? AND user_id = ?",
                (conversation_id, user_id)
            )
            conn.execute("DELETE FROM messages WHERE conversation_id = ?", (conversation_id,))
            conn.commit()
            return cur.rowcount > 0

    def get_recent_history(self, conversation_id: str, user_id: int, limit: int = 6) -> List[Dict[str, str]]:
        with self._get_connection() as conn:
            rows = conn.execute("""
                SELECT role, content FROM messages 
                WHERE conversation_id = ? 
                ORDER BY created_at DESC LIMIT ?
            """, (conversation_id, limit)).fetchall()
            
            history = [{"role": r["role"], "content": r["content"]} for r in reversed(rows)]
            return history

conversation_manager = ConversationManager()
