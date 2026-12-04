# English to Tamil Translator

A modern, mobile-first **English to Tamil Translator** web application and Progressive Web App (PWA) built with **React**, **Tailwind CSS**, and **Python FastAPI**.

## Key Features

- **Natural Tamil Translation**: Translates English sentences and long multi-paragraph texts into natural, grammatically accurate Tamil while preserving paragraph breaks, punctuation, quotes, numbers, and emojis.
- **Bidirectional Language Swap**: Defaults to `English → Tamil` with a one-tap swap toggle for `Tamil → English`.
- **Pluggable Backend Translation Engine**: Server-side FastAPI translation service with swap-ready providers (`google_gtx`, `google_clients5`, `google_cloud`, `mymemory`, `openai_compat`), in-memory caching, and automatic fallback support. All API keys stay strictly in backend environment variables.
- **Mobile & Desktop Actions**:
  - One-tap **Paste** into the input box
  - **Character & Word Counter** with limit validation (`50,000` chars default)
  - **Copy** Tamil output to clipboard (with fallback for older webviews)
  - **Text-to-Speech (TTS)** for both English and Tamil (uses device voice if installed, with automatic cloud audio playback via `/api/v1/tts` when the browser lacks a Tamil voice)
  - **Android Native Share** (`navigator.share` Web Share API) with desktop clipboard fallback
  - **Clear All** button and loading shimmer animation
- **Persistent History & Preferences**: LocalStorage-backed translation history (search, tap-to-restore, copy, delete individual items, or clear history) and Settings modal (Dark/Light mode, Tamil script size, speech speed, auto-copy toggle, backend status).
- **Installable Android PWA**: Includes `manifest.json`, `sw.js` service worker, and custom PNG icons (`192x192`, `512x512`, `maskable`, and `apple-touch-icon`).

## Project Structure

```text
├── backend/
│   ├── app/
│   │   ├── config.py                     # Environment variable settings
│   │   ├── main.py                       # FastAPI app, CORS, optional static SPA serving
│   │   ├── schemas.py                    # Pydantic validation & response models
│   │   ├── routes/translate.py           # /api/v1/translate, /tts, /health, /languages
│   │   └── services/
│   │       ├── tts.py                    # Server-side Tamil & English MP3 speech synthesis
│   │       └── translation/
│   │       ├── base.py                   # Abstract provider & error classes
│   │       ├── chunker.py                # Paragraph/sentence-aware text chunker
│   │       ├── factory.py                # Provider registry & fallback orchestration
│   │       ├── google_gtx.py             # Default zero-config neural MT provider
│   │       ├── google_clients5.py        # Secondary Google Chrome MT fallback provider
│   │       ├── google_cloud.py           # Official Google Cloud Translation v2
│   │       ├── mymemory.py               # MyMemory API provider
│   │       └── openai_compat.py          # OpenAI / Gemini compatible LLM provider
│   ├── tests/                            # Pytest suite
│   ├── .env.example
│   ├── Dockerfile
│   └── requirements.txt
├── frontend/
│   ├── public/
│   │   ├── manifest.json                 # PWA manifest (standalone display mode)
│   │   ├── sw.js                         # Service worker for offline shell caching
│   │   ├── favicon.svg
│   │   └── icons/                        # PNG icons (192, 512, maskable-512, apple-touch)
│   ├── src/
│   │   ├── components/                   # Header, LanguageBar, Input/Output panels, History, Settings, Toast
│   │   ├── services/                     # translatorApi.js, storage.js, speech.js
│   │   ├── App.jsx
│   │   ├── index.css
│   │   └── main.jsx
│   ├── tests/                            # Node built-in test suite
│   ├── .env.example
│   ├── Dockerfile
│   ├── nginx.conf
│   ├── vercel.json
│   └── netlify.toml
├── docker-compose.yml
└── DEPLOYMENT.md
```

## Quick Local Setup

### 1. Backend Setup

```bash
cd backend
python -m venv .venv
# Windows:
.venv\Scripts\activate
# macOS/Linux:
# source .venv/bin/activate

pip install -r requirements.txt
cp .env.example .env   # On Windows PowerShell: Copy-Item .env.example .env
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

### 2. Frontend Setup

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` in your browser. Vite automatically proxies `/api/*` requests to `http://127.0.0.1:8000`.

### 3. Running Tests

```bash
# Backend unit & integration tests
cd backend
pytest -v

# Frontend service tests & production build
cd frontend
npm test
npm run build
```

See [DEPLOYMENT.md](./DEPLOYMENT.md) for environment variable configuration, cloud deployment, Docker deployment, and Android PWA installation instructions.
