from pydantic_settings import BaseSettings

class Settings(BaseSettings):
    AI_SERVICE_HOST: str = "0.0.0.0"
    AI_SERVICE_PORT: int = 8000
    BACKEND_BASE_URL: str = "http://localhost:8085"
    AI_SERVICE_SECRET: str = "edkart-ai-internal-secret-key-2026"
    JWT_SECRET: str = "9a4f2c5e7b8a1c3d9e0f2a4b6c8d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d"
    
    # Gemini Text Generation
    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-4-hydrogen"

    # Ollama Embeddings
    OLLAMA_BASE_URL: str = "http://localhost:11434"
    OLLAMA_EMBEDDING_MODEL: str = "nomic-embed-text"
    
    # Vector Database Settings
    CHROMA_PERSIST_DIRECTORY: str = "./data/chroma"
    VECTOR_COLLECTION_PRODUCTS: str = "public_products"
    VECTOR_COLLECTION_SELLERS: str = "seller_knowledge"

    # SQLite Conversation Memory
    CONVERSATION_DB_PATH: str = "./data/conversations.db"

    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"
        extra = "ignore"

settings = Settings()
