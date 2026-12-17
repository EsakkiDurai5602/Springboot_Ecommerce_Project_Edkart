from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    AI_SERVICE_HOST: str = "0.0.0.0"
    AI_SERVICE_PORT: int = 8000
    ENVIRONMENT: str = "development"

    # Spring Boot Backend Bridge (fallback when MCP is disabled in local unit tests)
    BACKEND_BASE_URL: str = "http://localhost:8085"
    AI_SERVICE_SECRET: str = ""

    # Independent MCP Server Integration
    MCP_ENABLED: bool = True
    MCP_SERVER_URL: str = "http://localhost:3100"
    MCP_AUTH_TOKEN: str = ""
    MCP_TIMEOUT_SECONDS: float = 10.0

    # AI Request Rate Limiting
    AI_RATE_LIMIT_PER_MINUTE: int = 30

    # Shared JWT Verification
    JWT_SECRET: str = ""

    # CORS Origins (comma-separated; avoid wildcard "*" in production)
    CORS_ALLOWED_ORIGINS: str = "http://localhost:3000,http://127.0.0.1:3000"

    # LLM Provider Abstraction ("gemini" or "ollama")
    LLM_PROVIDER: str = "gemini"

    # Google Gemini API Configuration
    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-2.5-flash"
    GEMINI_TIMEOUT_SECONDS: float = 25.0
    GEMINI_MAX_RETRIES: int = 2
    GEMINI_MAX_OUTPUT_TOKENS: int = 900
    LLM_MAX_CONCURRENCY: int = 8

    # Future Local Ollama Configuration (inactive unless LLM_PROVIDER=ollama)
    OLLAMA_BASE_URL: str = "http://localhost:11434"
    OLLAMA_MODEL: str = "llama3.2:3b"

    # Conversation SQLite Storage
    CONVERSATION_DB_PATH: str = "./data/conversations.db"

    # Short TTL cache for public product catalog lookups (seconds)
    CATALOG_CACHE_TTL_SECONDS: int = 60

    model_config = SettingsConfigDict(
        env_file=".env",
        extra="ignore",
        case_sensitive=True,
    )

    @property
    def cors_origins_list(self) -> List[str]:
        origins = [o.strip() for o in self.CORS_ALLOWED_ORIGINS.split(",") if o.strip()]
        return origins or ["http://localhost:3000"]


settings = Settings()
