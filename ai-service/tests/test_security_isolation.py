import pytest
from jose import jwt
from app.config.settings import settings
from app.core.security import get_current_user
from app.services.conversation_manager import conversation_manager
from app.rag.vector_store import vector_store
from app.rag.embeddings import embedding_service
from fastapi import HTTPException

def test_jwt_validation_and_claims():
    # Valid customer token
    token_claims = {
        "userId": 101,
        "email": "customer@edkart.com",
        "role": "USER",
        "fullName": "Alice Customer"
    }
    token = jwt.encode(token_claims, settings.JWT_SECRET, algorithm="HS256")
    user = get_current_user(f"Bearer {token}")
    assert user.user_id == 101
    assert user.email == "customer@edkart.com"
    assert user.role == "USER"
    assert user.seller_id is None

def test_missing_or_invalid_jwt():
    with pytest.raises(HTTPException):
        get_current_user(None)

    with pytest.raises(HTTPException):
        get_current_user("Bearer invalid.fake.token")

def test_cross_user_conversation_isolation():
    user1_id = 101
    user2_id = 102

    # User 1 creates a conversation
    conv_id = conversation_manager.get_or_create(user_id=user1_id, user_role="USER", initial_title="User 1 Secret Order")
    conversation_manager.add_message(conv_id, user1_id, "user", "I want to buy a laptop")

    # User 1 can retrieve it
    conv_user1 = conversation_manager.get_conversation(conv_id, user_id=user1_id)
    assert conv_user1 is not None
    assert len(conv_user1.messages) == 1

    # User 2 tries to retrieve User 1's conversation -> MUST return None (isolated)
    conv_user2 = conversation_manager.get_conversation(conv_id, user_id=user2_id)
    assert conv_user2 is None

    # User 2 tries to delete User 1's conversation -> MUST fail
    deleted = conversation_manager.delete_conversation(conv_id, user_id=user2_id)
    assert deleted is False

    # User 2 tries to add a message to User 1's conversation -> MUST raise PermissionError
    with pytest.raises(PermissionError):
        conversation_manager.add_message(conv_id, user_id=user2_id, role="user", content="Sneaky message")

@pytest.mark.asyncio
async def test_cross_seller_vector_isolation():
    seller_a_id = 201
    seller_b_id = 202

    # Ingest document for Seller A
    emb_a = await embedding_service.get_embedding("Special Supplier Terms for Seller A")
    vector_store.index_seller_doc(
        seller_id=seller_a_id,
        doc_id="terms_01",
        title="Seller A Secret Supplier Terms",
        content="Confidential wholesale discounts at 40% margin.",
        embedding=emb_a
    )

    # Seller A searches -> finds document
    results_a = vector_store.search_seller_docs(seller_id=seller_a_id, query_embedding=emb_a)
    assert len(results_a) > 0
    assert results_a[0]["sellerId"] == seller_a_id

    # Seller B searches with identical query -> MUST return 0 documents (strictly isolated)
    results_b = vector_store.search_seller_docs(seller_id=seller_b_id, query_embedding=emb_a)
    assert len(results_b) == 0
