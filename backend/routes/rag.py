from fastapi import APIRouter, BackgroundTasks, Header, Depends
from pydantic import BaseModel
from typing import List, Dict, Optional
from backend.auth.dependencies import get_current_user
from backend.database import get_chat_history, clear_chat_history

router = APIRouter(tags=["RAG"])


class QuestionRequest(BaseModel):
    question: str
    history: Optional[List[Dict[str, str]]] = []


@router.post("/documents/{session_id}/ask")
def ask_question_endpoint(session_id: str, req: QuestionRequest, x_api_key: Optional[str] = Header(None), current_user: dict = Depends(get_current_user)):
    """Stream AI Q&A answer using Groq API + Pinecone vector search."""
    from backend.rag.service import RAGService
    return RAGService.ask_question(session_id, req.question, req.history or [], api_key=x_api_key)


@router.post("/documents/{session_id}/index")
async def index_document_endpoint(session_id: str, background_tasks: BackgroundTasks, current_user: dict = Depends(get_current_user)):
    """Index document text into Pinecone vector store in background."""
    from backend.rag.service import RAGService
    background_tasks.add_task(RAGService.process_and_index_document, session_id)
    return {"status": "processing", "message": "Indexing started in background"}


@router.get("/documents/{session_id}/index-status")
async def get_index_status_endpoint(session_id: str, current_user: dict = Depends(get_current_user)):
    """Poll this endpoint to check if document indexing is complete before enabling chat."""
    from backend.rag.service import RAGService
    return RAGService.get_index_status(session_id)


@router.get("/documents/{session_id}/chats")
async def get_chats_endpoint(session_id: str, current_user: dict = Depends(get_current_user)):
    """Retrieve saved Q&A chat history for a session."""
    return get_chat_history(session_id)


@router.delete("/documents/{session_id}/chats")
async def clear_chats_endpoint(session_id: str, current_user: dict = Depends(get_current_user)):
    """Clear saved Q&A chat history for a session."""
    clear_chat_history(session_id)
    return {"status": "success", "message": "Chat history cleared"}
