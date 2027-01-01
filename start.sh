#!/bin/bash
# start.sh - One-click launcher for Docter AI Document Suite

echo "🚀 Starting Docter AI Backend & Frontend..."

# Kill any existing uvicorn processes on port 8000
pkill -9 -f uvicorn 2>/dev/null || true

mkdir -p logs

PYTHON_BIN="./venv/bin/python3"
if [ ! -x "$PYTHON_BIN" ]; then
  PYTHON_BIN="/home/odoo/Home/AI Document Formatter/venv/bin/python3"
fi

# Start FastAPI backend
echo "⚡ Starting FastAPI Backend on http://localhost:8000 (logs: logs/backend.log)..."
"$PYTHON_BIN" -u -m uvicorn backend.main:app --host 0.0.0.0 --port 8000 2>&1 | tee logs/backend.log &
BACKEND_PID=$!

sleep 2

# Start Frontend dev server quietly (logs saved to logs/frontend.log)
echo "🎨 Starting Vite Frontend on http://localhost:5173..."
(cd frontend && npm run dev > ../logs/frontend.log 2>&1) &
FRONTEND_PID=$!

echo "✨ Docter AI Application is running!"
echo "   ➜ Backend API:  http://localhost:8000"
echo "   ➜ Frontend UI:   http://localhost:5173"

wait $BACKEND_PID $FRONTEND_PID
