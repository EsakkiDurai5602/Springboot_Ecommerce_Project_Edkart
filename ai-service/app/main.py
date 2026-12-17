from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import router as ai_router
from app.config.settings import settings
from app.mcp_client.client import mcp_client
from app.services.backend_client import backend_client
from app.services.chat_service import chat_service


@asynccontextmanager
async def lifespan(_: FastAPI):
    yield
    await mcp_client.aclose()
    await backend_client.aclose()


app = FastAPI(
    title="EdKart AI Assistant Microservice",
    description="Modular e-commerce AI assistant powered by configurable LLM providers (Gemini / Ollama) and live backend data.",
    version="2.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)

app.include_router(ai_router)


@app.get("/health")
async def health_check():
    provider_info = await chat_service.provider.health_check()
    mcp_info = await mcp_client.health_check()
    return {
        "status": "UP",
        "service": "edkart-ai-service",
        "environment": settings.ENVIRONMENT,
        "llm": provider_info,
        "mcp": mcp_info,
    }
