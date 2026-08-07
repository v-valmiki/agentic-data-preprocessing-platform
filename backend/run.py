# backend/run.py

import uvicorn
from app.main import app

if __name__ == "__main__":
    print("🚀 Starting Agentic Data Assistant Backend...")
    print("📍 API Documentation: http://localhost:8000/docs")
    print("🔍 Interactive API: http://localhost:8000/redoc")
    
    uvicorn.run(
        "app.main:app",
        host="0.0.0.0",
        port=8000,
        reload=True,  # Auto-restart on code changes
        log_level="info"
    )