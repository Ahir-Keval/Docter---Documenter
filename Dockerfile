# ── Production Dockerfile for FastAPI Backend on Koyeb / Render ──
FROM python:3.11-slim

# Install Linux system packages (poppler for PDF page rendering)
RUN apt-get update && apt-get install -y --no-install-recommends \
    poppler-utils \
    gcc \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Copy requirements and install python packages
COPY backend/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt

# Copy backend application source code
COPY backend ./backend

EXPOSE 8000

CMD ["uvicorn", "backend.main:app", "--host", "0.0.0.0", "--port", "8000"]
