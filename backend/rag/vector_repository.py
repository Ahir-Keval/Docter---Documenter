import os
from pinecone import Pinecone
from backend.rag.config import rag_settings

class VectorRepository:
    def __init__(self):
        self.pc = None
        self.index = None
        if rag_settings.PINECONE_API_KEY:
            try:
                self.pc = Pinecone(api_key=rag_settings.PINECONE_API_KEY)
                self.index = self.pc.Index(rag_settings.PINECONE_INDEX_NAME)
            except Exception as e:
                print(f"[VectorRepository] Pinecone init warning: {e}")

    def save_chunks(self, document_id: str, chunks: list, embeddings: list):
        if not self.index:
            print("[VectorRepository] Pinecone index not initialized, skipping cloud vector save.")
            return

        vectors = []
        for i in range(len(chunks)):
            vectors.append({
                "id": f"{document_id}_chunk_{i}",
                "values": embeddings[i],
                "metadata": {"document_id": document_id, "text": chunks[i]}
            })
        
        batch_size = 100
        for i in range(0, len(vectors), batch_size):
            self.index.upsert(vectors=vectors[i:i + batch_size])
            
        print(f"Successfully saved {len(chunks)} chunks to Pinecone Cloud")

    def search(self, question: str, question_embedding: list, document_id: str, limit: int = 15):
        if not self.index:
            return []

        try:
            response = self.index.query(
                vector=question_embedding,
                filter={"document_id": document_id},
                top_k=limit,
                include_metadata=True
            )
            return [match["metadata"]["text"] for match in response.get("matches", []) if match.get("metadata") and "text" in match["metadata"]]
        except Exception as e:
            print(f"[VectorRepository] Pinecone search error: {e}")
            return []
