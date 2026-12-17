from typing import Any, Dict, List
from fastapi import APIRouter, Depends, HTTPException, status

from app.core.rate_limit import ai_rate_limiter
from app.core.security import AuthenticatedUser, get_current_user
from app.mcp_client.client import mcp_client
from app.schemas.chat import ChatRequest, ChatResponse, ConversationDetail, ConversationSummary
from app.services.chat_service import chat_service
from app.services.conversation_manager import conversation_manager
from app.services.retrieval_service import retrieval_service

router = APIRouter(prefix="/api/ai", tags=["AI Operations"])


@router.get("/health")
async def ai_health() -> Dict[str, Any]:
    provider_info = await chat_service.provider.health_check()
    mcp_info = await mcp_client.health_check()
    return {
        "status": "UP",
        "service": "edkart-ai-service",
        "llm": provider_info,
        "mcp": mcp_info,
    }


@router.post("/chat", response_model=ChatResponse)
async def chat(request: ChatRequest, user: AuthenticatedUser = Depends(get_current_user)):
    ai_rate_limiter.check(user.user_id)
    return await chat_service.process_chat(
        user=user,
        message=request.message,
        conversation_id=request.conversation_id,
    )


@router.get("/conversations", response_model=List[ConversationSummary])
async def list_conversations(user: AuthenticatedUser = Depends(get_current_user)):
    return conversation_manager.list_user_conversations(user.user_id, user.role)


@router.get("/conversations/{conversation_id}", response_model=ConversationDetail)
async def get_conversation(conversation_id: str, user: AuthenticatedUser = Depends(get_current_user)):
    conv = conversation_manager.get_conversation(conversation_id, user.user_id)
    if not conv:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Conversation not found or access denied",
        )
    return conv


@router.delete("/conversations/{conversation_id}")
async def delete_conversation(conversation_id: str, user: AuthenticatedUser = Depends(get_current_user)):
    deleted = conversation_manager.delete_conversation(conversation_id, user.user_id)
    if not deleted:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Conversation not found or access denied",
        )
    return {"status": "SUCCESS", "message": "Conversation deleted successfully"}


@router.post("/catalog/refresh")
async def refresh_catalog_cache(user: AuthenticatedUser = Depends(get_current_user)) -> Dict[str, Any]:
    if user.role != "ADMIN":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only administrators can force-refresh the AI product cache.",
        )
    products = await retrieval_service.get_catalog(force_refresh=True)
    return {
        "status": "SUCCESS",
        "cached_products": len(products),
    }
