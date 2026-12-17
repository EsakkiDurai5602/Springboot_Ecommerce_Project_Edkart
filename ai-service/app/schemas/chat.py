from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class ChatRequest(BaseModel):
    conversation_id: Optional[str] = Field(None, description="Optional existing conversation ID")
    message: str = Field(..., min_length=1, max_length=2000, description="User natural language message")


class ChatResponse(BaseModel):
    conversation_id: str
    response: str
    intent: str
    user_role: str
    tool_executed: Optional[str] = None
    data: Optional[Dict[str, Any]] = None
    suggested_queries: List[str] = Field(default_factory=list)


class MessageSchema(BaseModel):
    id: str
    role: str
    content: str
    timestamp: str
    tool_executed: Optional[str] = None
    data: Optional[Dict[str, Any]] = None


class ConversationSummary(BaseModel):
    id: str
    title: str
    user_id: int
    user_role: str
    created_at: str
    updated_at: str
    message_count: int


class ConversationDetail(BaseModel):
    id: str
    title: str
    user_id: int
    user_role: str
    created_at: str
    updated_at: str
    messages: List[MessageSchema] = Field(default_factory=list)
