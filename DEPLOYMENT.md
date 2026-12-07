# Deployment Guide — English to Tamil Translator

This guide covers environment configuration, production deployment for both backend and frontend, single-container/Docker deployment, and Android PWA installation.

---

## 1. Environment Variable Configuration

### Backend (`backend/.env`)

Copy `backend/.env.example` to `backend/.env` and configure as needed:

| Variable | Default | Description |
| --- | --- | --- |
| `TRANSLATION_PROVIDER` | `google_gtx` | Active provider: `google_gtx`, `google_clients5`, `google_cloud`, `mymemory`, or `openai_compat` |
| `TRANSLATION_FALLBACK_PROVIDERS` | `google_clients5,mymemory` | Comma-separated fallback providers if primary fails (blank to disable) |
| `REQUEST_TIMEOUT_SECONDS` | `30.0` | Upstream HTTP timeout per request |
| `MAX_INPUT_CHARS` | `50000` | Maximum allowed characters per translation request |
| `DAILY_REQUEST_LIMIT` | `10000` | Soft daily request reference used for usage progress percentage |
| `DAILY_CHAR_LIMIT` | `5000000` | Soft daily character reference used for usage progress percentage |
| `GOOGLE_TRANSLATE_API_KEY` | `""` | Server-side key for `google_cloud` (never exposed to frontend) |
| `MYMEMORY_EMAIL` / `MYMEMORY_API_KEY` | `""` | Optional MyMemory credentials for higher daily quota |
| `TRANSLATION_API_KEY` | `""` | API key for `openai_compat` (OpenAI or Gemini OpenAI-compatible endpoint) |
| `TRANSLATION_API_BASE` | `https://api.openai.com/v1` | Base URL for `openai_compat` |
| `TRANSLATION_MODEL` | `gpt-4o-mini` | Model name for `openai_compat` |
| `ALLOWED_ORIGINS` | `http://localhost:5173,...` | Comma-separated allowed frontend origins for CORS |
| `SERVE_FRONTEND` | `false` | Set `true` to serve `frontend/dist` directly from FastAPI |
| `FRONTEND_DIST_DIR` | `../frontend/dist` | Path to built frontend assets when `SERVE_FRONTEND=true` |

### Frontend (`frontend/.env`)

Copy `frontend/.env.example` to `frontend/.env` when deploying the frontend on a separate domain:

| Variable | Default | Description |
| --- | --- | --- |
| `VITE_API_BASE_URL` | `""` | Leave empty for same-origin / Vite proxy / Nginx proxy; set to backend URL (e.g. `https://api.example.com`) for split hosting |

> **Security Note:** Secret API keys (`GOOGLE_TRANSLATE_API_KEY`, `TRANSLATION_API_KEY`, `MYMEMORY_API_KEY`) must only live in backend environment variables and never in `VITE_*` frontend variables.

---

## 2. Option A: Docker Compose (Recommended Full-Stack)

Run both the FastAPI backend and Nginx-served React PWA with one command:

```bash
# Ensure backend/.env exists
cp backend/.env.example backend/.env

docker compose up --build -d
```

- Web app & PWA: `http://localhost:8080`
- Backend health check: `http://localhost:8000/api/v1/health`

Nginx (`frontend/nginx.conf`) automatically serves `sw.js` with `Cache-Control: no-cache`, serves `manifest.json` with `application/manifest+json`, and proxies `/api/*` to the `backend` service.

---

## 3. Option B: Split Cloud Deployment (Render/Railway + Vercel/Netlify)

### Backend Deployment (Render / Railway / Fly.io)

1. Point the service root directory to `backend/` (or use `backend/Dockerfile`).
2. Start command:
   ```bash
   uvicorn app.main:app --host 0.0.0.0 --port $PORT
   ```
3. Set environment variables in your host dashboard:
   - `TRANSLATION_PROVIDER=google_gtx` (or `google_cloud` + `GOOGLE_TRANSLATE_API_KEY=...`)
   - `TRANSLATION_FALLBACK_PROVIDERS=mymemory`
   - `ALLOWED_ORIGINS=https://your-frontend-domain.vercel.app`
4. Verify `/api/v1/health` returns `{"status":"ok", ...}`.

### Frontend Deployment (Vercel or Netlify)

1. Point the project root directory to `frontend/`.
2. Build command: `npm run build` | Output directory: `dist`.
3. Set environment variable:
   - `VITE_API_BASE_URL=https://your-backend-domain.onrender.com` (no trailing slash).
4. Both `frontend/vercel.json` and `frontend/netlify.toml` are preconfigured with SPA rewrites and `no-cache` headers for `/sw.js`.

---

## 4. Option C: Single-Service FastAPI Deployment

If you want one Python server serving both the React PWA and API:

```bash
cd frontend
npm ci
npm run build

cd ../backend
export SERVE_FRONTEND=true
export ALLOWED_ORIGINS="https://your-domain.com"
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

---

## 5. Android PWA Installation Instructions

PWAs require **HTTPS** (or `http://localhost` during local testing) for Chrome's service worker and installation prompt.

1. Deploy the app to HTTPS (Vercel, Netlify, Render, or behind a TLS reverse proxy like Cloudflare/Caddy/Nginx).
2. Open the deployed URL in **Google Chrome on Android**.
3. Wait a moment for the page and service worker (`sw.js`) to register.
4. Either:
   - Tap the **Install** button shown in the app header or **Settings → Install App to Home Screen**, **OR**
   - Tap Chrome's **⋮ (three-dot menu)** → **Add to Home screen** / **Install app** → Confirm **Install**.
5. Launch **EN-TA Translator** from your Android home screen or app drawer. It opens in standalone full-screen app mode (`"display": "standalone"`), supports native Android sharing via the **Share** button, and keeps your saved translation history offline.
