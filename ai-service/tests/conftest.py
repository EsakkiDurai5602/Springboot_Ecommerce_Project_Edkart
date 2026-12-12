import os
import secrets

os.environ.setdefault("JWT_SECRET", secrets.token_hex(32))
os.environ.setdefault("AI_SERVICE_SECRET", secrets.token_hex(32))
