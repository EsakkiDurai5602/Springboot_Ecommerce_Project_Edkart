import os
import secrets
import tempfile

# Set deterministic test secrets and isolated SQLite database BEFORE importing app modules
os.environ["JWT_SECRET"] = secrets.token_hex(32)
os.environ["AI_SERVICE_SECRET"] = secrets.token_hex(32)
os.environ["CONVERSATION_DB_PATH"] = os.path.join(tempfile.gettempdir(), "edkart_ai_test_conversations.db")
os.environ.setdefault("GEMINI_API_KEY", "")
