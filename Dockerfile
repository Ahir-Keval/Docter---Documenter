# Production Dockerfile for AI Document Formatter
# Includes full native LibreOffice C++ engine for pixel-perfect PDF & PNG document rendering

FROM python:3.11-slim

# Install LibreOffice, Poppler utilities (pdftoppm), and build tools
RUN apt-get update && apt-get install -y --no-install-recommends \
    libreoffice \
    poppler-utils \
    gcc \
    python3-dev \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Copy requirements and install Python dependencies
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy application backend & frontend build
COPY . .

# Expose port (Railway / Render sets PORT env variable dynamically)
ENV PORT=8000
ENV PYTHONUNBUFFERED=1
EXPOSE 8000

# Start Uvicorn backend server
RUN pip install --no-cache-dir gunicorn
CMD ["sh", "-c", "gunicorn backend.main:app -w 1 -k uvicorn.workers.UvicornWorker --timeout 120 --bind 0.0.0.0:${PORT:-8000}"]
