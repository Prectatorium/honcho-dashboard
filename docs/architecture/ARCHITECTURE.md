# Honcho Dashboard — Architecture & Implementation Guide

> **Status:** ✅ Deployed and running (2026-06-02)
> **Stack:** SvelteKit 2.61 (Svelte 5 runes) + TypeScript + Tailwind CSS v4 + Vite 8 + nginx + Docker

---

## Table of Contents

1. [System Architecture](#1-system-architecture)
2. [Data Flow & Reactive Layer](#2-data-flow--reactive-layer)
3. [Type Safety](#3-type-safety)
4. [Pages & Features](#4-pages--features)
5. [Error Handling](#5-error-handling)
6. [Accessibility](#6-accessibility)
7. [Performance](#7-performance)
8. [Deployment](#8-deployment)
   - 8.1 [Architecture Diagram](#81-architecture)
   - 8.2 [Docker Compose Configuration](#82-docker-compose-configuration)
   - 8.3 [nginx Configuration](#83-nginx-configuration)
   - 8.4 [CORS Configuration](#84-cors-configuration)
   - 8.5 [Common Operations](#85-common-operations)
   - 8.6 [Data Persistence](#86-data-persistence)
   - 8.7 [Troubleshooting](#87-troubleshooting)
9. [Development](#9-development)

---

## 1. System Architecture

### 1.1 High-Level Diagram

```
┌──────────────────────────────────────────────────────┐
│                  Browser (LAN)                       │
│  ┌────────────────────────────────────────────────┐  │
│  │           SvelteKit Dashboard (SPA)            │  │
│  │                                                │  │
│  │  ┌──────────┐  ┌──────────┐  ┌─────────────┐   │  │
│  │  │ Overview │  │  Peers   │  │  Sessions   │   │  │
│  │  │ Page     │  │  Pages   │  │  Pages      │   │  │
│  │  └────┬─────┘  └────┬─────┘  └──────┬──────┘   │  │
│  │       │             │               │          │  │
│  │  ┌────▼─────────────▼───────────────▼────────┐ │  │
│  │  │         Reactive Data Layer               │ │  │
│  │  │  (stores.ts + autoRefresh + HonchoClient) │ │  │
│  │  └────────────────┬──────────────────────────┘ │  │
│  │                   │ fetch('/api/v3/...')       │  │
│  └───────────────────┼────────────────────────────┘  │
└──────────────────────┼───────────────────────────────┘
                       │
┌──────────────────────┼───────────────────────────────┐
│                      ▼                               │
│  ┌────────────────────────────────────────────────┐  │
│  │         nginx (port 3000)                      │  │
│  │  /             → static SPA files              │  │
│  │  /_app/        → immutable hashed assets       │  │
│  │  /api/v3/*     → /v3/* → honcho-api:8000       │  │
│  │  /api/logs/*   → /logs/* → honcho-log-sidecar:9999 │  │
│  │  /api/health   → /health → honcho-api:8000     │  │
│  └────────────────────────────────────────────────┘  │
│                                                      │
│  ┌────────────────────┐  ┌────────────────────────┐  │
│  │  Honcho API :8000  │  │  Log Sidecar :9999     │  │
│  │  PostgreSQL :5432  │  │  (Docker socket)       │  │
│  │  Redis :6379       │  │                        │  │
│  │  Deriver           │  │                        │  │
│  └────────────────────┘  └────────────────────────┘  │
│                  Docker Network                      │
└──────────────────────────────────────────────────────┘
```

### 1.2 Technology Choices

| Layer | Choice | Rationale |
|-------|--------|-----------|
| **Frontend** | SvelteKit (Svelte 5 runes) | Zero virtual DOM, small bundle (~10-15KB), built-in routing, TypeScript-first |
| **UI Components** | Custom (Tailwind CSS v4) | No external UI lib dependency; full control over design tokens |
| **State Management** | Svelte 5 runes + stores | `$state`/`$derived`/`$effect` + module-level stores |
| **API Client** | `HonchoClient` class | Thin wrapper over `fetch`; typed via OpenAPI-generated types |
| **Reverse Proxy** | nginx (Alpine) | Serves static SPA + proxies `/api/*`; eliminates CORS |
| **Build Output** | Static (`adapter-static`) | No Node.js server in production; nginx serves pre-built files |
| **Container** | `nginx:alpine` with bind-mounted build output | No image rebuild for code changes; build on host, serve from container |

### 1.3 Bind-Mount Pattern

The dashboard container is `nginx:alpine` — no custom Dockerfile. Everything is bind-mounted from the host:

| Mount | Host Path | Container Path | Purpose |
|-------|-----------|---------------|---------|
| SPA assets | `~/honcho-dashboard/build/` | `/usr/share/nginx/html` | SvelteKit static output |
| nginx template | `~/honcho-dashboard/nginx/default.conf.template` | `/etc/nginx/templates/default.conf.template` | Config template (envsubst at start) |
| Entrypoint | `~/honcho-dashboard/nginx/docker-entrypoint.sh` | `/docker-entrypoint.sh` | envsubst → nginx |

**Why bind-mounts:**
- Dashboard updates (`make deploy`) don't need container rebuild
- `docker-compose down/up` preserves the dashboard automatically
- nginx config changes take effect with container restart (entrypoint re-runs)
- No custom Dockerfile to maintain

---

## 2. Data Flow & Reactive Layer

### 2.1 Store Architecture

```
┌────────────────────────────────────────────────────────────┐
│                     Svelte Components                      │
│  (subscribe to stores via $store syntax)                   │
└──────────────────────────┬─────────────────────────────────┘
                           │ read / write
┌──────────────────────────▼─────────────────────────────────┐
│                    Module-Level Stores                     │
│  workspaceId, workspaces, peers, sessions, loading, error  │
│  theme, reducedMotion                                      │
└──────────────────────────┬─────────────────────────────────┘
                           │ load*() functions
┌──────────────────────────▼─────────────────────────────────┐
│                   autoRefresh (realtime.ts)                │
│  Wraps any async fn with polling + Svelte 5 reactivity     │
│  Used by: Monitoring page, Dashboard overview              │
└──────────────────────────┬─────────────────────────────────┘
                           │ fetch()
┌──────────────────────────▼─────────────────────────────────┐
│                   HonchoClient (honcho.ts)                 │
│  Typed API client; all methods return Promises             │
│  Base URL: /api/v3 (proxied through nginx)                 │
└──────────────────────────┬─────────────────────────────────┘
                           │ HTTP
                    ┌──────▼────────┐
                    │  nginx :3000  │
                    │  /api/* →     │
                    │  honcho:8000  │
                    └───────────────┘
```

### 2.2 Data Loading Patterns

**One-shot load** (pages that don't need live updates):
```typescript
$effect(() => { loadPeers(get(workspaceId)); });
```

**Auto-refresh** (monitoring/overview pages):
```typescript
const queue = autoRefresh(
  () => new HonchoClient(get(workspaceId)).getQueueStatus(),
  15_000 // 15 seconds
);
onMount(() => queue.start());
onDestroy(() => queue.stop());
```

### 2.3 Polling Intervals

| Data | Interval | Rationale |
|------|----------|-----------|
| Deriver queue status | 15s | Fast feedback on queue drain; low API cost |
| API health | 30s | Health changes rarely; avoid noise |
| Dashboard stats | 30s | Peers/sessions counts don't change rapidly |
| Peer/session lists | Manual only | User-triggered navigation; no auto-refresh |
| Dialectic chat | N/A | Request/response; no polling |
| Search | N/A | Request/response; no polling |
| Log tail | SSE | Server-sent events; no polling |

---

## 3. Type Safety

Types are generated from the running Honcho API instance:

```bash
curl -s http://localhost:8000/openapi.json > honcho-openapi.json
npx openapi-typescript honcho-openapi.json -o src/lib/api/types.ts
```

**Rules:**
- `src/lib/api/types.ts` is **auto-generated** — never edit manually
- All component props and store types must reference generated types, not `any`
- The `HonchoClient` class re-exports commonly used types for convenience

---

## 4. Pages & Features

| Route | Title | Key Features |
|-------|-------|--------------|
| `/` | Dashboard | 4 stat cards, recent sessions, auto-refresh 30s |
| `/peers` | Peers | Search, copy ID, delete with confirmation modal |
| `/peers/[peerId]` | Peer Detail | Info/Card/Representation tabs, save card |
| `/sessions` | Sessions | Search, sort by date, status badges |
| `/sessions/[sessionId]` | Session Detail | Message timeline, add message form |
| `/chat` | Dialectic Chat | Peer selector, reasoning levels, markdown response |
| `/search` | Search | Semantic search with term highlighting |
| `/monitoring` | Monitoring | Queue progress bar, auto-refresh 15s/30s |
| `/logs` | Log Tail | SSE streams, service selector, search/filter |

---

## 5. Error Handling

| Scenario | Behavior |
|----------|----------|
| API unreachable on load | Error banner + "Retry" button |
| API fails during auto-refresh | Stale data retained; error indicator; backoff |
| API returns 404 | "Not found" message; navigate back |
| API returns 500 | Error message from response; suggest checking logs |
| Network offline | "Failed to fetch" in error banner |

---

## 6. Accessibility

- `aria-label` on all icon-only buttons
- `aria-live="polite"` on auto-updating content (queue, health)
- `role="alert"` on error banners
- `:focus-visible` ring (amber, 2px offset) on all interactive elements
- Skip-to-content link at page top
- Touch targets ≥ 44×44px
- Respects `prefers-reduced-motion`
- WCAG AA color contrast (4.5:1 minimum)

---

## 7. Performance

- **Bundle size:** < 50KB gzipped initial load
- **Code splitting:** Automatic per-route via SvelteKit
- **Static assets:** Hashed filenames, 1-year cache
- **API calls:** Parallel where possible, auto-refresh only on active pages

---

## 8. Deployment

### 8.1 Architecture

```text
Browser → host:3000 → nginx container (:3000)
                          ├─ /            → /usr/share/nginx/html (SPA)
                          ├─ /_app/*      → immutable hashed assets (long-term cache)
                          ├─ /api/health  → proxy_pass http://api:8000/health
                          ├─ /api/v3/*    → proxy_pass http://api:8000/v3/*
                          └─ /api/logs/*  → proxy_pass http://honcho-log-sidecar:9999/logs/*
```

All API calls go through nginx proxy — no CORS needed for same-origin browser requests.

### 8.2 Docker Compose Configuration

The dashboard and log-sidecar are defined in `docker-compose.override.yml` (auto-loaded alongside `docker-compose.yml` in the `~/honcho-deploy/` directory):

```yaml
# ~/honcho-deploy/docker-compose.override.yml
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

  log-sidecar:
    image: honcho-deploy_log-sidecar:latest
    container_name: honcho-log-sidecar
    ports:
      - "9999:9999"
    volumes:
      - /var/run/docker.sock:/var/run/docker.sock:ro
    environment:
      - PORT=9999
      - HOST=0.0.0.0
      - TAIL_LINES=200
      - COMPOSE_PROJECT=honcho-deploy
    restart: unless-stopped
```

> [!NOTE]
> The `docker-compose.override.yml` lives in a separate `~/honcho-deploy/` directory (not in this repo). It is deployment-specific. Adjust paths and `CORS_ORIGINS` to match your setup.

Auto-loaded by `docker-compose up` — no `-f` flags needed.

### 8.3 nginx Configuration

The nginx config is generated from `nginx/default.conf.template` via the `nginx/docker-entrypoint.sh` entrypoint script:

1. Container starts → entrypoint runs
2. `envsubst '${CORS_ORIGINS}'` substitutes only the `CORS_ORIGINS` variable into the template
3. Result is written to `/etc/nginx/conf.d/default.conf`
4. nginx starts in foreground

This preserves nginx's own variable references (`$http_origin`, `$request_method`, etc.) while injecting your custom CORS pattern.

**Key responsibilities of the nginx config:**
- **SPA routing** — all non-asset paths serve `index.html`
- **Static assets** — `/_app/` served with 1-year cache (hashed filenames)
- **API proxy** — `/api/*` → `http://api:8000` (Honcho API container)
- **Log sidecar** — `/api/logs/*` → `http://honcho-log-sidecar:9999` (SSE streams)
- **Health check** — `/api/health` → `http://api:8000/health`
- **CORS** — dynamic origin reflection via `$cors_origin` variable
- **Security headers** — X-Frame-Options, X-Content-Type-Options, X-XSS-Protection

### 8.4 CORS Configuration

nginx reflects the browser's `Origin` header only for origins matching the `CORS_ORIGINS` environment variable — a regex pattern set at container start.

**Default** (localhost only):
```text
CORS_ORIGINS="^https?://localhost(:\d+)?$"
```

**Example — LAN + Dynu:**
```text
CORS_ORIGINS="^https?://localhost(:\d+)?$|^https?://192\.168\.\d+\.\d+(:\d+)?$|^https?://.+\.dynu\.net(:\d+)?$"
```

> [!IMPORTANT]
> The template uses `${CORS_ORIGINS}` as a placeholder. Only this variable is substituted by `envsubst` — nginx's own `$variable` references are preserved.

### 8.5 Common Operations

#### Update dashboard code (HTML/CSS/JS)

```bash
cd ~/honcho-dashboard
make deploy
# Equivalent to: npx vite build && cd ~/honcho-deploy && docker-compose restart honcho-dashboard
```

> [!TIP]
> `make deploy` restarts the container, which re-runs the entrypoint and regenerates the nginx config from the template. If you only changed SPA code (not nginx config), a reload would suffice, but restart is fast enough for nginx:alpine.

#### Update nginx config or CORS origins

```bash
vim ~/honcho-dashboard/nginx/default.conf.template  # or update CORS_ORIGINS in docker-compose.override.yml
cd ~/honcho-deploy && docker-compose up -d           # recreate container with new env/template
```

> [!WARNING]
> Changing `CORS_ORIGINS` in `docker-compose.override.yml` requires `docker-compose up -d` (recreate container with new env vars). Restart alone does not pick up environment changes.

#### Full stack restart (preserves data volumes)

```bash
cd ~/honcho-deploy
docker-compose down && docker-compose up -d
# Dashboard comes back automatically with current build + config
```

### 8.6 Data Persistence

| Volume | Container | Path | Survives `down/up`? |
|--------|-----------|------|---------------------|
| `pgdata` | database | `/var/lib/postgresql/data/pgdata` | ✅ Yes |
| `redis-data` | redis | `/data` | ✅ Yes |
| bind-mount | dashboard | `/usr/share/nginx/html` | ✅ Yes (host filesystem) |
| bind-mount | dashboard | nginx template + entrypoint | ✅ Yes (host filesystem) |

> [!CAUTION]
> Do **NOT** use `docker-compose down -v` unless you want to wipe Honcho data.

### 8.7 Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| Blank white page | SvelteKit hydration failure | Check browser console; verify `build/` is current (`make build`) |
| Stats show 0 peers/sessions | API unreachable | Check `docker ps` — is `api` healthy? |
| Health shows "Down" | API container not ready | Wait for `condition: service_healthy`; check `docker logs honcho-deploy_api_1` |
| Log Tail "Disconnected" | Log-sidecar unreachable | Check `docker ps` — is `honcho-log-sidecar` running? |
| Log Tail 404 | nginx config not generated | Run `make deploy` to restart container with fresh template |
| Stale data after update | Browser cache | Hard refresh (Ctrl+Shift+R) |
| nginx config syntax error | Bad template | Check template syntax, then `docker exec honcho-deploy_honcho-dashboard_1 nginx -t` |
| CORS not working for my domain | Wrong CORS_ORIGINS pattern | Update `CORS_ORIGINS` in `docker-compose.override.yml` and run `docker-compose up -d` |

---

## 9. Development

```bash
cd ~/honcho-dashboard
pnpm install
pnpm dev        # Dev server at localhost:5173 with API proxy
pnpm build      # Production build → ./build/
pnpm preview    # Preview production build locally
```

---

## Related Documentation

- **README.md** — Project overview, quick start, configuration
- **CONTRIBUTING.md** — How to contribute, coding standards
- **Makefile** — `make build`, `make deploy`, `make rebuild` targets
