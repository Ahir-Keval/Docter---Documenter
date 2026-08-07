import os
import json
from fastapi.responses import StreamingResponse
from backend.rag.document_processor import extract_text, chunk_text, get_embeddings, generate_answer
from backend.rag.vector_repository import VectorRepository
from backend.storage.session import SessionManager

class RAGService:
    @staticmethod
    def process_and_index_document(session_id: str):
        session_dir = SessionManager.get_session_dir(session_id)
        doc_path = os.path.join(session_dir, "formatted.docx")
        if not os.path.exists(doc_path):
            doc_path = os.path.join(session_dir, "original.docx")

        if not os.path.exists(doc_path):
            print(f"[RAGService] Document path for session {session_id} not found.")
            return

        try:
            with open(doc_path, "rb") as f:
                file_bytes = f.read()

            extracted_text = extract_text(file_bytes, os.path.basename(doc_path))
            chunks = chunk_text(extracted_text)

            if chunks:
                embeddings = get_embeddings(chunks)
                vector_repo = VectorRepository()
                vector_repo.save_chunks(session_id, chunks, embeddings)

                with open(os.path.join(session_dir, "raw_chunks.json"), "w") as f:
                    json.dump(chunks, f)

                print(f"[RAGService] Successfully indexed {len(chunks)} chunks for session {session_id}")
            else:
                print(f"[RAGService] No text chunks extracted for session {session_id}")
        except Exception as e:
            print(f"[RAGService] Error processing RAG document {session_id}: {e}")

    @staticmethod
    def ask_question(session_id: str, question: str, history: list = [], api_key: str = None):
        session_dir = SessionManager.get_session_dir(session_id)

        question_embedding = get_embeddings([question])
        q_emb = question_embedding[0] if question_embedding else []

        vector_repo = VectorRepository()
        vector_chunks = vector_repo.search(question, q_emb, session_id, limit=8)

        raw_chunks = []
        raw_chunks_path = os.path.join(session_dir, "raw_chunks.json")
        if os.path.exists(raw_chunks_path):
            try:
                with open(raw_chunks_path, "r") as f:
                    raw_chunks = json.load(f)
            except Exception:
                pass

        keyword_chunks = []
        if raw_chunks:
            import re
            q_words = set(re.findall(r'\b\w+\b', question.lower()))
            stopwords = {"what", "are", "the", "for", "is", "a", "an", "to", "of", "in", "and", "or", "how", "why", "can", "you", "tell", "me", "this"}
            q_words = q_words - stopwords

            numbers_in_q = list(set(re.findall(r'\d+', question)))
            q_clean = re.sub(r'[^\w\s]', '', question.lower()).strip()

            if q_words or numbers_in_q:
                scores = []
                for chunk in raw_chunks:
                    chunk_lower = chunk.lower()
                    c_words_set = set(re.findall(r'\b\w+\b', chunk_lower))

                    score = sum(1 for w in q_words if w in c_words_set)
                    for num in numbers_in_q:
                        if re.search(fr'\b(question|q)\s*{num}\b', chunk_lower) or re.search(fr'\b{num}\s*[\.\)\]\-\:]', chunk_lower):
                            score += 25
                        elif num in c_words_set or f"q{num}" in c_words_set:
                            score += 5

                    if len(q_clean.split()) > 1 and q_clean in chunk_lower:
                        score += 50

                    scores.append((score, chunk))

                scores.sort(key=lambda x: x[0], reverse=True)
                keyword_chunks = [c for s, c in scores[:3] if s > 0]

        relevant_chunks = []
        seen = set()
        for chunk in keyword_chunks + vector_chunks:
            if chunk not in seen:
                relevant_chunks.append(chunk)
                seen.add(chunk)

        relevant_chunks = relevant_chunks[:8]

        if not relevant_chunks and raw_chunks:
            relevant_chunks = raw_chunks[:5]

        from backend.database import save_chat_message
        save_chat_message(session_id, "user", question)

        async def answer_stream():
            full_answer = ""
            for chunk in generate_answer(question, relevant_chunks, history, api_key=api_key):
                full_answer += chunk
                yield chunk
            if full_answer.strip():
                save_chat_message(session_id, "assistant", full_answer)

        return StreamingResponse(answer_stream(), media_type="text/plain")
