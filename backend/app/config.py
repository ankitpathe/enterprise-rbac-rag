from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    llm_provider: str = "gemini"

    openai_api_key: str = ""
    openai_embedding_model: str = "text-embedding-3-small"
    openai_chat_model: str = "gpt-4o-mini"

    gemini_api_key: str = ""
    gemini_embedding_model: str = "gemini-embedding-001"
    gemini_chat_model: str = "gemini-3.5-flash-lite"

    jwt_secret: str = "dev-secret-change-in-production-nexatech-2026"
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 480

    qdrant_path: str = "./qdrant_data"
    qdrant_collection: str = "nexatech_docs"
    similarity_threshold: float = 0.60
    top_k: int = 4
    chunk_size: int = 600
    chunk_overlap: int = 100

    frontend_origin: str = "http://localhost:5173"


@lru_cache
def get_settings() -> Settings:
    return Settings()
