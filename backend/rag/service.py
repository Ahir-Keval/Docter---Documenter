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

        # Mark indexing as in-progress
        status_path = os.path.join(session_dir, "index_status.json")
        try:
            with open(status_path, "w") as f:
                json.dump({"status": "indexing"}, f)
        except Exception:
            pass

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

                # Mark indexing as complete so the frontend knows it's safe to ask questions
                with open(status_path, "w") as f:
                    json.dump({"status": "ready", "chunk_count": len(chunks)}, f)

                print(f"[RAGService] Successfully indexed {len(chunks)} chunks for session {session_id}")
            else:
                print(f"[RAGService] No text chunks extracted for session {session_id}")
                with open(status_path, "w") as f:
                    json.dump({"status": "empty"}, f)
        except Exception as e:
            print(f"[RAGService] Error processing RAG document {session_id}: {e}")
            try:
                with open(status_path, "w") as f:
                    json.dump({"status": "error", "detail": str(e)}, f)
            except Exception:
                pass

    @staticmethod
    def get_index_status(session_id: str) -> dict:
        """Returns current indexing status for a session: 'not_started', 'indexing', 'ready', 'empty', or 'error'."""
        session_dir = SessionManager.get_session_dir(session_id)
        status_path = os.path.join(session_dir, "index_status.json")
        if not os.path.exists(status_path):
            # Check if raw_chunks already exist from a previous run
            chunks_path = os.path.join(session_dir, "raw_chunks.json")
            if os.path.exists(chunks_path):
                return {"status": "ready"}
            return {"status": "not_started"}
        try:
            with open(status_path, "r") as f:
                return json.load(f)
        except Exception:
            return {"status": "unknown"}

    @staticmethod
    def ask_question(session_id: str, question: str, history: list = [], api_key: str = None):
        session_dir = SessionManager.get_session_dir(session_id)

        raw_chunks = []
        raw_chunks_path = os.path.join(session_dir, "raw_chunks.json")
        if os.path.exists(raw_chunks_path):
            try:
                with open(raw_chunks_path, "r") as f:
                    raw_chunks = json.load(f)
            except Exception:
                pass

        # Fast fallback: if not indexed yet, extract directly from the DOCX on disk
        if not raw_chunks:
            doc_path = os.path.join(session_dir, "formatted.docx")
            if not os.path.exists(doc_path):
                doc_path = os.path.join(session_dir, "original.docx")
            if os.path.exists(doc_path):
                try:
                    with open(doc_path, "rb") as f:
                        extracted = extract_text(f.read(), os.path.basename(doc_path))
                    raw_chunks = chunk_text(extracted)
                except Exception:
                    pass

        # For small documents (<= 15 chunks), skip slow embedding/Pinecone round-trip
        if raw_chunks and len(raw_chunks) <= 15:
            vector_chunks = []
        else:
            question_embedding = get_embeddings([question])
            q_emb = question_embedding[0] if question_embedding else []
            vector_repo = VectorRepository()
            vector_chunks = vector_repo.search(question, q_emb, session_id, limit=8)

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

        def answer_stream():
            full_answer = ""
            for chunk in generate_answer(question, relevant_chunks, history, api_key=api_key):
                full_answer += chunk
                yield chunk
            if full_answer.strip():
                save_chat_message(session_id, "assistant", full_answer)

        return StreamingResponse(answer_stream(), media_type="text/plain")
