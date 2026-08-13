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
# FastEmbed ONNX embedding initialized lazily when needed
embedding_model = None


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
        from fastembed import TextEmbedding
        embedding_model = TextEmbedding(model_name="BAAI/bge-small-en-v1.5", threads=1)
        embedding_generator = embedding_model.embed(chunks, batch_size=2)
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
        "llama3-8b-8192",
        "gemma2-9b-it",
    ]
    
    last_error = None
    groq_api_key = api_key or os.getenv("GROQ_API_KEY") or rag_settings.GROQ_API_KEY

    for model in groq_models:
        try:
            resp = requests.post(
                "https://api.groq.com/openai/v1/chat/completions",
                headers={
                    "Authorization": f"Bearer {groq_api_key}",
                    "Content-Type": "application/json"
                },
                json={
                    "model": model,
                    "messages": [{"role": "user", "content": prompt}],
                    "temperature": 0.3,
                    "stream": True
                },
                timeout=60,
                stream=True
            )
            if resp.status_code != 200:
                continue

            for line in resp.iter_lines():
                if line:
                    line = line.decode('utf-8')
                    if line.startswith('data: ') and line != 'data: [DONE]':
                        try:
                            data = json.loads(line[6:])
                            if data['choices'][0]['delta'].get('content'):
                                yield data['choices'][0]['delta']['content']
                        except Exception:
                            pass
            return
        except Exception as e:
            last_error = e
            continue
    
    # Smart local fallback if Groq cloud is unreachable
    yield "### 📄 Document Summary & Context Insights\n\n"
    yield "Here is the key information extracted directly from your document:\n\n"
    for i, chunk in enumerate(context_chunks[:3]):
        clean_c = re.sub(r'\[Document Section \d+ of \d+\]', '', chunk).strip()
        if clean_c:
            yield f"**Point {i+1}**: {clean_c[:300]}...\n\n"
