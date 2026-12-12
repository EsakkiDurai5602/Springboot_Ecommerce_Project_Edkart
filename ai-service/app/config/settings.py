from pydantic import Field
from pydantic_settings import BaseSettings

class Settings(BaseSettings):
    AI_SERVICE_HOST: str = "0.0.0.0"
    AI_SERVICE_PORT: int = 8000
    BACKEND_BASE_URL: str = "http://localhost:8085"
    AI_SERVICE_SECRET: str = Field(min_length=32)
    JWT_SECRET: str = Field(min_length=32)
    
    # Gemini Text Generation
    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-2.5-flash"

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
