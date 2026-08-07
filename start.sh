#!/bin/bash
# start.sh - One-click launcher for Docter AI Document Suite

echo "🚀 Starting Docter AI Backend & Frontend..."

# Kill any existing uvicorn processes on port 8000
pkill -9 -f uvicorn 2>/dev/null || true

# Start FastAPI backend
echo "⚡ Starting FastAPI Backend on http://localhost:8000..."
./venv/bin/python3 -m uvicorn backend.main:app --host 0.0.0.0 --port 8000 &
BACKEND_PID=$!

sleep 2

# Start Frontend dev server
echo "🎨 Starting Vite Frontend on http://localhost:5173..."
cd frontend && npm run dev &
FRONTEND_PID=$!

echo "✨ Docter AI Application is running!"
echo "   ➜ Backend API:  http://localhost:8000"
echo "   ➜ Frontend UI:   http://localhost:5173"

wait $BACKEND_PID $FRONTEND_PID
