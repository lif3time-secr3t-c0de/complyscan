# Phoxsee AI Engine

This folder contains the local Python AI engine used by the backend (`ai_client.ts`) to analyze unknown cookies.

Prerequisites
- Python 3.9+ (Windows: use Python installer)
- Optional: Ollama (for local LLMs). If you don't use Ollama, the engine falls back to sentence-transformers + scikit-learn.

Quick setup (Windows, minimal runtime)

```powershell
cd SOURCE_CODE\ai
python -m venv .venv
.\.venv\Scripts\Activate
pip install fastapi uvicorn
```

Optional: full ML stack

```powershell
pip install -r requirements.txt
```

If `pip install -r requirements.txt` fails on Windows due native build tools, the API still works in fallback mode (no heavy ML) with just `fastapi` + `uvicorn`.

Ollama (optional)
- Install Ollama following https://ollama.com/docs
- Pull a base model, e.g.: `ollama pull llama3`
- Build the custom `phoxsee-ai` model using the included `Modelfile`:

```powershell
ollama build -f Modelfile phoxsee-ai
```

Run the API server

```powershell
# from SOURCE_CODE/ai with venv active
uvicorn api_server:app --host 0.0.0.0 --port 8000 --reload
# or
python api_server.py
```

Run the auto-trainer (background or scheduled)

```powershell
python auto_trainer.py
```

Test the API

```powershell
curl -X POST http://localhost:8000/analyze -H "Content-Type: application/json" -d '{"url":"https://example.com","cookies":["_ga","_fbp"]}'
```

Notes
- `real_ai_engine.py` will try to use Ollama if available; otherwise it will use ML models if installed, or a lightweight fallback heuristic mode.
- The Node backend expects the Python API at `http://localhost:8000` by default. Override with `AI_SERVICE_URL` in backend `.env`.
- For production, run the API behind a process manager (systemd, NSSM on Windows, or a container) and secure access.

If you want, I can add a PowerShell service wrapper or Dockerfile for the AI engine next.
