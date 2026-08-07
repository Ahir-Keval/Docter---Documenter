import os
from pydantic_settings import BaseSettings, SettingsConfigDict

class RAGSettings(BaseSettings):
    GROQ_API_KEY: str = ""
    PINECONE_API_KEY: str = ""
    PINECONE_INDEX_NAME: str = "insight-pdf"
    MONGO_URI: str = ""
    DATABASE_NAME: str = "documents"
    COLLECTION_NAME: str = "documents"

    model_config = SettingsConfigDict(
        env_file=".env",
        extra="ignore",
    )

rag_settings = RAGSettings()
