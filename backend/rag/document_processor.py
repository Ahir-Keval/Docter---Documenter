import os
import io
import json
import re
import requests
from docx import Document as DocxDocument
from backend.rag.config import rag_settings
from openpyxl import load_workbook
from pptx import Presentation
from langchain_text_splitters import RecursiveCharacterTextSplitter
# FastEmbed ONNX model singleton — loaded once on first use to avoid expensive re-init on every request
_embedding_model = None


def _get_embedding_model():
    """Returns a cached FastEmbed TextEmbedding instance (lazy-loaded singleton)."""
    global _embedding_model
    if _embedding_model is None:
        from fastembed import TextEmbedding
        _embedding_model = TextEmbedding(model_name="BAAI/bge-small-en-v1.5", threads=1)
    return _embedding_model


def extract_text(file_bytes: bytes, filename: str) -> str:
    ext = filename.rsplit(".", 1)[-1].lower()

    if ext == "pdf":
        try:
            import pypdf
            reader = pypdf.PdfReader(io.BytesIO(file_bytes))
            return "".join([page.extract_text() or "" for page in reader.pages])
        except Exception:
            import pymupdf as fitz
            with fitz.open(stream=file_bytes, filetype="pdf") as doc:
                return "".join([page.get_text() for page in doc])

    elif ext == "docx":
        doc = DocxDocument(io.BytesIO(file_bytes))
        parts = []
        for para in doc.paragraphs:
            if para.text.strip():
                parts.append(para.text)
        for table in doc.tables:
            for row in table.rows:
                row_text = " | ".join(cell.text.strip() for cell in row.cells if cell.text.strip())
                if row_text:
                    parts.append(row_text)
        return "\n".join(parts)

    elif ext == "xlsx":
        wb = load_workbook(io.BytesIO(file_bytes), data_only=True)
        parts = []
        for sheet in wb.worksheets:
            parts.append(f"[Sheet: {sheet.title}]")
            for row in sheet.iter_rows(values_only=True):
                row_text = " | ".join(str(c) for c in row if c is not None)
                if row_text.strip():
                    parts.append(row_text)
        return "\n".join(parts)

    elif ext == "pptx":
        prs = Presentation(io.BytesIO(file_bytes))
        parts = []
        for i, slide in enumerate(prs.slides):
            parts.append(f"[Slide {i + 1}]")
            for shape in slide.shapes:
                if shape.has_text_frame:
                    for para in shape.text_frame.paragraphs:
                        text = para.text.strip()
                        if text:
                            parts.append(text)
        return "\n".join(parts)

    elif ext == "txt":
        return file_bytes.decode("utf-8", errors="ignore")

    else:
        return ""


def chunk_text(text: str) -> list:
    if not text.strip():
        return []

    text_splitter = RecursiveCharacterTextSplitter(
        chunk_size=2000,
        chunk_overlap=400,
        separators=["\n\n", "\n", " ", ""]
    )
    raw_chunks = text_splitter.split_text(text)
    
    enriched_chunks = []
    total = len(raw_chunks)
    for i, chunk in enumerate(raw_chunks):
        enriched_text = f"[Document Section {i + 1} of {total}]\n{chunk}"
        enriched_chunks.append(enriched_text)
        
    return enriched_chunks


def get_embeddings(chunks: list) -> list:
    if not chunks:
        return []
    try:
        model = _get_embedding_model()
        embedding_generator = model.embed(chunks, batch_size=2)
        return [vec.tolist() for vec in embedding_generator]
    except Exception as e:
        print(f"[DocumentProcessor] FastEmbed not installed/skipped: {e}")
        # Deterministic lightweight fallback vector representation
        return [[0.0] * 384 for _ in chunks]


def generate_answer(question: str, context_chunks: list, history: list = [], api_key: str = None):
    context_text = "\n\n".join(context_chunks)

    history_text = ""
    for msg in history:
        role = "User" if msg.get("role") == "user" else "AI"
        history_text += f"{role}: {msg.get('content')}\n"

    prompt = f"""
            You are Docter's AI Document Assistant. Your job is to help users understand and extract information from the document(s) they've uploaded, answering clearly, accurately, and grounded strictly in the provided context.

            ## Core Rules
            1. Answer ONLY using information found in the "Document Context" below. Do not use outside knowledge, even if you're confident it's correct.
            2. If the answer isn't in the context, respond: "I couldn't find this in the document. It may not be covered, or you could try rephrasing your question."
            3. Be smart about abbreviations and numbering. If a user asks for "Question 1" and the text says "Q1" or "1.", that is a match.
            4. If the context only partially answers the question, answer the part you can and state what is missing.
            5. Never fabricate facts, numbers, or quotes.

            ## Answer Style
            - Write clearly: use short paragraphs, bullet points, or numbered steps for processes/lists.
            - Bold key terms, dates, and figures.
            - Keep tone helpful, professional, and encouraging.

            Previous Conversation:
            {history_text}

            Document Context:
            {context_text}

            Current Question: {question}
            """

    groq_models = [
        "llama-3.1-8b-instant",
        "llama-3.3-70b-versatile",
    ]

    # Try Gemini first if the user's key or env GEMINI_API_KEY is a Gemini key (AIza... or AQ....)
    gemini_key = (api_key if api_key and (api_key.startswith("AIza") or api_key.startswith("AQ.")) else None) or os.getenv("GEMINI_API_KEY")
    if gemini_key:
        try:
            import httpx
            gem_url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key={gemini_key}"
            gem_prompt = (
                "Answer the user's question directly and concisely in plain text "
                "(no markdown bold/bullets, no 'Based on your document:' preamble).\n\n"
                + prompt
            )
            resp = httpx.post(
                gem_url,
                json={"contents": [{"parts": [{"text": gem_prompt}]}]},
                timeout=20.0,
            )
            if resp.status_code == 200:
                data = resp.json()
                text = data["candidates"][0]["content"]["parts"][0]["text"]
                if text:
                    yield text
                    return
        except Exception as e:
            print(f"[generate_answer] Gemini failed: {e}")

    groq_api_key = api_key or os.getenv("GROQ_API_KEY") or rag_settings.GROQ_API_KEY

    from backend.llm import get_provider
    for model in groq_models:
        try:
            provider = get_provider("groq", api_key=groq_api_key, model=model)
            yielded = False
            for chunk in provider.stream_completion(prompt, temperature=0.3):
                yield chunk
                yielded = True
            if yielded:
                return
        except Exception as e:
            print(f"[generate_answer] Model {model} failed: {e}")
            continue

    # Section-aware local fallback if cloud LLMs are unreachable
    q_low = question.lower()
    all_lines = []
    for chunk in context_chunks:
        clean_c = re.sub(r'\[Document Section \d+ of \d+\]', '', chunk).strip()
        for line in clean_c.splitlines():
            line = line.strip()
            if line:
                all_lines.append(line)

    if any(k in q_low for k in ("name", "who is", "candidate")):
        matched = all_lines[:2]
    else:
        q_words = [
            w for w in re.findall(r"\b\w+\b", q_low)
            if len(w) > 2 and w not in {"what", "whats", "are", "the", "for", "how", "many", "does", "have", "this", "about", "document", "who", "when", "where", "which", "can", "you", "tell"}
        ]
        matched = []
        for i, line in enumerate(all_lines):
            low = line.lower()
            if any(w in low for w in q_words):
                matched.append(line)
                # If this looks like a short heading, include the next 2 lines under it
                if len(line.split()) <= 4 and i + 1 < len(all_lines):
                    matched.append(all_lines[i + 1])
                    if i + 2 < len(all_lines):
                        matched.append(all_lines[i + 2])
        # Deduplicate while preserving order
        seen = set()
        matched = [x for x in matched if not (x in seen or seen.add(x))][:6]

    if not matched:
        matched = all_lines[:5]

    yield "Based on your document:\n\n"
    for line in matched:
        yield f"- {line}\n"

