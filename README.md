# 🦉 Honcho Dashboard

> **SvelteKit SPA for the [Honcho](https://github.com/plastic-labs/honcho) v3 AI memory platform**  
> Real-time visibility into peers, sessions, message history, deriver queue, and API health.

[![SvelteKit](https://img.shields.io/badge/SvelteKit-2.61-ff3e00?logo=svelte)](https://kit.svelte.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss)](https://tailwindcss.com)
[![nginx](https://img.shields.io/badge/nginx-alpine-009639?logo=nginx)](https://nginx.org)
[![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker)](https://docs.docker.com/compose)
[![MIT License](https://img.shields.io/badge/License-MIT-yellow)](#license)

---

## ✨ Features

| Feature | Description |
|---------|-------------|
| **📊 Dashboard** | 4 stat cards (peers, sessions, queue, health) + recent sessions |
| **👤 Peer Browser** | Search, inspect cards, delete with confirmation |
| **💬 Session Viewer** | Message timeline, add messages, status badges |
| **🤖 Dialectic Chat** | Natural-language queries against any peer's representation |
| **🔍 Semantic Search** | Full-text search across all messages |
| **📈 Live Monitoring** | Deriver queue progress + API health (auto-refresh) |
| **📜 Log Tail** | Live SSE streams from all Honcho services |
| **🌓 Dark/Light Themes** | Persists to localStorage, respects `prefers-color-scheme` |

---

## 🧱 Tech Stack

| Layer | Choice |
|-------|--------|
| **Framework** | [SvelteKit](https://kit.svelte.dev) 2.61 (Svelte 5 runes) |
| **Language** | TypeScript 5 |
| **Styling** | [Tailwind CSS](https://tailwindcss.com) v4 |
| **Reverse Proxy** | [nginx](https://nginx.org):alpine (bind-mounted) |
| **Deploy** | Docker Compose v1 |
| **Build Output** | Static HTML/JS (adapter-static) |

---

## 🚀 Quick Start

> [!NOTE]
> Requires a running Honcho API stack (API + PostgreSQL + Redis + Deriver).
> See the [Honcho deployment guide](https://github.com/plastic-labs/honcho) to set up the backend.

### Development

```bash
# 1. Clone
git clone https://github.com/Prectatorium/honcho-dashboard.git
cd honcho-dashboard

# 2. Install dependencies
pnpm install

# 3. Start dev server (hot reload, API proxied to :8000)
pnpm dev
# → http://localhost:5173
```

### Production Build

```bash
pnpm build
# → ./build/ (static SPA output)
```

### Deploy to Docker

```bash
make deploy
# Equivalent to: pnpm build && docker-compose restart honcho-dashboard
```

> See [Deployment](#-deployment) below for full Docker Compose setup.

---

## 🔧 Configuration

### CORS Origins

Control allowed origins via the `CORS_ORIGINS` environment variable:

```yaml
# docker-compose.override.yml
environment:
  - CORS_ORIGINS=^https?://localhost(:\d+)?$
```

> [!IMPORTANT]
> Only `${CORS_ORIGINS}` is substituted — nginx's own `$variable` references (`$http_origin`, `$request_method`) are preserved.

| Value | Effect |
|-------|--------|
| `^https?://localhost(:\d+)?$` | Local dev only (default) |
| `^https?://localhost\|^https?://192\.168\.\d+\.\d+` | Add LAN access |
| `^https?://localhost\|^https?://.+\.dynu\.net` | Add Dynu HTTPS |

---

## 🐳 Deployment

### Full Stack Architecture

```
Browser → host:3000 → nginx:alpine container
                          ├─ /            → SPA static files
                          ├─ /_app/*      → hashed assets (1-year cache)
                          ├─ /api/health  → proxy → honcho-api:8000
                          ├─ /api/v3/*    → proxy → honcho-api:8000
                          └─ /api/logs/*  → proxy → log-sidecar:9999
```

### Docker Compose Override

Place this in `~/honcho-deploy/docker-compose.override.yml` alongside the Honcho `docker-compose.yml`:

```yaml
services:
  honcho-dashboard:
    image: nginx:alpine
    entrypoint: ["/bin/sh", "/docker-entrypoint.sh"]
    volumes:
      - /home/user/honcho-dashboard/build:/usr/share/nginx/html:ro
      - /home/user/honcho-dashboard/nginx/default.conf.template:/etc/nginx/templates/default.conf.template:ro
      - /home/user/honcho-dashboard/nginx/docker-entrypoint.sh:/docker-entrypoint.sh:ro
    ports:
      - "3000:3000"
    environment:
      - CORS_ORIGINS=^https?://localhost(:\d+)?$
    depends_on:
      api:
        condition: service_healthy
    restart: unless-stopped
```

> [!TIP]
> The nginx template (`default.conf.template`) is processed at container start by `docker-entrypoint.sh`, which runs `envsubst` to inject `CORS_ORIGINS` into the final config.

### Common Operations

| Action | Command |
|--------|---------|
| Build + deploy SPA changes | `make deploy` |
| Rebuild + full container restart | `make rebuild` |
| Full stack restart (preserves data) | `docker-compose down && docker-compose up -d` |
| Change CORS origins | Update env var in compose override, then `docker-compose up -d` |

> [!WARNING]
> Changing environment variables (like `CORS_ORIGINS`) requires `docker-compose up -d` to recreate the container. A simple restart does not pick up new env vars.

---

## 📂 Project Structure

```
honcho-dashboard/
├── README.md                   # This file
├── LICENSE                     # MIT license
├── CONTRIBUTING.md             # How to contribute
├── .github/                    # Issue + PR templates
├── docs/
│   └── architecture/
│       └── ARCHITECTURE.md     # Full system design + deployment guide
├── .archive/                   # Superseded development artifacts
├── nginx/
│   ├── default.conf.template   # nginx config template (envsubst)
│   └── docker-entrypoint.sh    # Container entrypoint
├── src/                        # SvelteKit source
│   ├── lib/
│   │   ├── api/
│   │   │   ├── honcho.ts       # Typed API client
│   │   │   ├── types.ts        # Auto-generated OpenAPI types
│   │   │   └── honcho.test.ts  # Unit tests
│   │   ├── stores.ts           # Module-level stores
│   │   ├── realtime.ts         # autoRefresh() polling helper
│   │   └── components/         # Shared UI components
│   └── routes/                 # 9 page routes
├── static/
├── Makefile                    # build / deploy / rebuild
├── package.json                # pnpm dependencies
├── svelte.config.js            # SvelteKit config (adapter-static)
└── vite.config.ts              # Vite + Tailwind + SvelteKit plugins
```

---

## 🤝 Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for:

- Prerequisites and dev setup
- Coding standards (TypeScript, Svelte 5 runes, no `any`)
- PR workflow
- Build → Deploy → Verify cycle

---

## 📄 License

[MIT](LICENSE) — feel free to use, modify, and distribute.

---

## 🔗 Related

| Resource | Link |
|----------|------|
| Honcho (backend) | [github.com/plastic-labs/honcho](https://github.com/plastic-labs/honcho) |
| Architecture & deployment guide | [docs/architecture/ARCHITECTURE.md](docs/architecture/ARCHITECTURE.md) |
| Honcho v3 API docs | [honcho.dev/docs](https://honcho.dev/docs) |
