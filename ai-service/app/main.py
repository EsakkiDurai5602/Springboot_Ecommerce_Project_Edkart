from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.config.settings import settings
from app.api.routes import router as ai_router

app = FastAPI(
    title="EdKart AI E-Commerce Assistant Service",
    description="Multi-Tenant RAG & Tool Execution Microservice with Gemini generation and Ollama embeddings",
    version="1.0.0"
)

# CORS Middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include AI Endpoints
app.include_router(ai_router)

@app.get("/health", tags=["System"])
async def health_check():
    return {
        "status": "UP",
        "service": "edkart-ai-service",
        "gemini_model": settings.GEMINI_MODEL,
        "embedding_model": settings.OLLAMA_EMBEDDING_MODEL,
        "chroma_storage": settings.CHROMA_PERSIST_DIRECTORY
    }

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host=settings.AI_SERVICE_HOST, port=settings.AI_SERVICE_PORT, reload=True)
