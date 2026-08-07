# Agentic Data Preprocessor

An AI-assisted workspace for uploading tabular datasets, running natural-language preprocessing commands, reviewing version history, and creating quick visualizations.

This repository is intentionally kept as a working Phase 1 product. The current goal is a functional, deployable app with a clear path for later public modernization.

## What It Does

- Upload CSV, XLS, or XLSX datasets.
- Create workflows from uploaded datasets.
- Run natural-language data-cleaning commands.
- Save each successful operation as a new dataset version.
- Review operation history and jump between versions.
- Download processed datasets as CSV or Excel.
- Generate simple charts from selected columns.
- Prompt deployed users for their own OpenAI API key without saving it.

## Architecture

```text
agentic-data-preprocessor/
  backend/   FastAPI API, SQLite persistence, pandas transformations
  frontend/  React + Vite client deployed to Vercel
```

The frontend sends a user-entered OpenAI API key in the `X-OpenAI-API-Key` header for AI command requests. The key is stored only in browser memory and is cleared on refresh or tab close. For local development, the backend can also use `OPENAI_API_KEY` from `backend/.env`.

## Local Setup

### Backend

```powershell
cd .\backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
python .\run.py
```

Backend URLs:

- API: `http://localhost:8000`
- Swagger: `http://localhost:8000/docs`

### Frontend

```powershell
cd .\frontend
npm install
Copy-Item .env.example .env
npm run dev
```

Frontend URL:

- App: `http://localhost:3000`

## Environment Variables

Backend `.env`:

```env
DATABASE_URL=sqlite:///./data.db
ENVIRONMENT=development
OPENAI_MODEL=gpt-4o-mini
CORS_ORIGINS=http://localhost:3000,http://127.0.0.1:3000
OPENAI_API_KEY=
```

Frontend `.env`:

```env
VITE_API_URL=http://localhost:8000
```

## Deployment

### Phase 1 Recommended Deployment

Deploy the frontend to Vercel from the `frontend/` directory.

Set this Vercel environment variable:

```env
VITE_API_URL=https://your-backend-url.example.com
```

Deploy the backend separately on a Python web host such as Render, Railway, or Fly.io:

```bash
uvicorn app.main:app --host 0.0.0.0 --port $PORT
```

For a public demo, keep `OPENAI_API_KEY` empty on the backend so visitors use their own key through the app.

Set `CORS_ORIGINS` on the backend to your Vercel frontend URL, for example:

```env
CORS_ORIGINS=https://your-vercel-app.vercel.app
```

### Phase 2 Upgrade Ideas

- Move persistence from SQLite to Postgres.
- Add real authentication and per-user workflow isolation.
- Replace generated-code execution with a safer operation planner.
- Add structured tests for API workflows and frontend interactions.
- Consider serverless-compatible backend deployment if Vercel-only hosting is required.

## Verification

Current checks:

```powershell
cd .\backend
.\.venv\Scripts\python.exe -m compileall app

cd ..\frontend
npm run build
```

## Notes

Generated files, local databases, virtual environments, dependency folders, and secrets are ignored by `.gitignore` and should not be committed.
