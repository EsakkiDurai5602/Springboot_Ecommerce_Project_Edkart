from fastapi import APIRouter, Depends, HTTPException, status
from typing import List, Dict, Any
from app.core.security import AuthenticatedUser, get_current_user
from app.schemas.chat import ChatRequest, ChatResponse, ConversationSummary, ConversationDetail
from app.services.rag_service import rag_service
from app.services.conversation_manager import conversation_manager
from app.services.backend_client import backend_client
from app.rag.embeddings import embedding_service
from app.rag.vector_store import vector_store

router = APIRouter(prefix="/api/ai", tags=["AI Operations"])

@router.post("/chat", response_model=ChatResponse)
async def chat(request: ChatRequest, user: AuthenticatedUser = Depends(get_current_user)):
    """
    Main AI conversation processing endpoint.
    Guarantees user identity derivation from verified JWT, guardrail checks, and authorized tool dispatch.
    """
    return await rag_service.process_chat(
        user=user,
        message=request.message,
        conversation_id=request.conversation_id
    )

@router.get("/conversations", response_model=List[ConversationSummary])
async def list_conversations(user: AuthenticatedUser = Depends(get_current_user)):
    """
    Retrieves all conversation sessions belonging to the authenticated user.
    """
    return conversation_manager.list_user_conversations(user.user_id, user.role)

@router.get("/conversations/{conversation_id}", response_model=ConversationDetail)
async def get_conversation(conversation_id: str, user: AuthenticatedUser = Depends(get_current_user)):
    """
    Retrieves message history for a specific conversation.
    Enforces strict user ownership; returns 404 if not found or unauthorized.
    """
    conv = conversation_manager.get_conversation(conversation_id, user.user_id)
    if not conv:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Conversation not found or access denied"
        )
    return conv

@router.delete("/conversations/{conversation_id}")
async def delete_conversation(conversation_id: str, user: AuthenticatedUser = Depends(get_current_user)):
    """
    Deletes conversation history owned by the authenticated user.
    """
    deleted = conversation_manager.delete_conversation(conversation_id, user.user_id)
    if not deleted:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Conversation not found or access denied"
        )
    return {"status": "SUCCESS", "message": "Conversation deleted successfully"}

@router.post("/catalog/sync")
async def sync_catalog():
    """
    Fetches the latest catalog from Spring Boot and synchronizes embeddings in ChromaDB.
    """
    try:
        products = await backend_client.get_catalog_for_rag()
        if not products:
            return {"status": "NO_OP", "message": "No products returned from backend"}

        embeddings = []
        for p in products:
            doc = f"{p.get('name')} {p.get('category')} {p.get('seller')} {p.get('description')}"
            emb = await embedding_service.get_embedding(doc)
            embeddings.append(emb)

        vector_store.index_products(products, embeddings)
        return {
            "status": "SUCCESS",
            "message": f"Successfully synchronized and indexed {len(products)} products into vector store"
        }
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to synchronize catalog: {str(e)}"
        )
