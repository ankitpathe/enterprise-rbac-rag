from typing import Literal
from pydantic import BaseModel, Field

Role = Literal["employee", "hr", "admin"]


class LoginRequest(BaseModel):
    role: Role


class UserProfile(BaseModel):
    user_id: str
    name: str
    role: Role


class LoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserProfile


class DocumentInfo(BaseModel):
    filename: str
    access_level: Role
    page_count: int
    chunk_count: int


class UploadResponse(BaseModel):
    filename: str
    access_level: Role
    pages_processed: int
    chunks_indexed: int


class DeleteDocumentResponse(BaseModel):
    filename: str
    access_level: Role
    chunks_deleted: int


class ChatQueryRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=2000)


class Citation(BaseModel):
    filename: str
    page: int
    snippet: str
    score: float


class ChatQueryResponse(BaseModel):
    answer: str
    citations: list[Citation]
    access_denied: bool


class SuggestedQuestion(BaseModel):
    question: str
    chunk_id: str
    filename: str
    access_level: Role


class ChatSuggestionsResponse(BaseModel):
    questions: list[SuggestedQuestion]
    index_version: str
