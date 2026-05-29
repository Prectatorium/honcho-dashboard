# Honcho Dashboard — Deployment Guide

> **For architecture details, see `ARCHITECTURE.md`**
> **For UI/UX plan, see `UX_PLAN.md`**

---

## Quick Start

### Option 1: Standalone (no Docker)

```bash
cd ~/honcho-dashboard
pnpm build
pnpx serve build -p 3000
```

**Requires:** nginx or reverse proxy for `/api/*` → `http://localhost:8000`

### Option 2: Docker alongside Honcho (recommended)

```bash
cd ~/honcho-dashboard
pnpm build

# Deploy to running container
tar cf - build/ | docker exec -i honcho-dashboard sh -c '
  rm -rf /usr/share/nginx/html/_app /usr/share/nginx/html/index.html
  cd / && tar xf -
  mv /build/* /usr/share/nginx/html/
  rm -rf /build
'
docker exec honcho-dashboard nginx -s reload
```

Or use the update script:

```bash
./scripts/update-dashboard.sh
```

Access at: `http://localhost:3000` or `http://192.168.88.102:3000`

---

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `VITE_DEFAULT_WORKSPACE_ID` | `hermes` | Pre-selected workspace on first load |

---

## nginx Configuration

The nginx container serves the static SPA and proxies API requests. Current config:

```nginx
server {
    listen 3000;
    server_name _;
    root /usr/share/nginx/html;
    index index.html;

    # SPA routing
    location / {
        try_files $uri $uri/ /index.html;
        add_header Cache-Control "no-cache, must-revalidate";
    }

    # SvelteKit static assets
    location /_app/ {
        try_files $uri =404;
        add_header Cache-Control "public, max-age=31536000, immutable";
    }

    # Log sidecar — SSE streams (via host gateway, different Docker network)
    location /api/logs/ {
        proxy_pass http://172.20.0.1:9999/logs/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_buffering off;
        proxy_cache off;
        chunked_transfer_encoding on;
        proxy_read_timeout 86400s;
        add_header Cache-Control "no-cache";
    }

    # Health check
    location = /api/health {
        proxy_pass http://api:8000/health;
        proxy_set_header Host $host;
    }

    # All Honcho API endpoints
    location /api/ {
        if ($request_method = 'OPTIONS') {
            add_header Access-Control-Allow-Origin "*";
            add_header Access-Control-Allow-Methods "GET, POST, PUT, DELETE, OPTIONS";
            add_header Access-Control-Allow-Headers "Content-Type, Authorization";
            add_header Access-Control-Max-Age 600;
            return 204;
        }

        rewrite ^/api(/.*)$ $1 break;
        proxy_pass http://api:8000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_buffering off;
        proxy_cache off;
        chunked_transfer_encoding on;
        add_header Access-Control-Allow-Origin "*";
    }
}
```

**Key points:**
- `/api/v3/...` → `/v3/...` → `http://api:8000` (Honcho API container)
- `/api/logs/...` → `/logs/...` → `http://172.20.0.1:9999` (log-sidecar, different Docker network)
- `/api/health` → `/health` → `http://api:8000/health`
- Rewrite is `rewrite ^/api(/.*)$ $1 break` (strips `/api` prefix, client already sends `/v3/...`)

### Known Gotchas

1. **Double `/v3` bug** — If rewrite is `rewrite ^/api(/.*)$ /v3$1`, requests to `/api/v3/...` become `/v3/v3/...`. Correct: `rewrite ^/api(/.*)$ $1 break`
2. **Log-sidecar network isolation** — `honcho-log-sidecar` is on `bridge` network, `honcho-dashboard` is on `honcho-deploy_default`. Use host gateway IP (`172.20.0.1`) to reach log-sidecar.
3. **`{@render children()}`** — In Svelte 5, use `<slot />` in `+layout.svelte` instead of `{@render children()}`. The latter compiles to an undefined `children` reference with adapter-static.
4. **`document.currentScript` null** — In headless environments, `document.currentScript` can be `null`. The `scripts/fix-build.js` post-build script adds a `getElementById('app')` fallback.

---

## Security

### Current State

Self-hosted Honcho on `localhost:8000` requires no auth. The dashboard is LAN-only by default.

### When Adding Auth

1. Store the API key in Docker Compose environment or `.env` file (never in the browser)
2. Inject at the nginx proxy level:
   ```nginx
   proxy_set_header Authorization "Bearer ${HONCHO_API_KEY}";
   ```
3. The browser never sees the key — all requests go through nginx

### CORS

Not an issue. nginx serves both dashboard and API from the same origin (`localhost:3000`).

---

## Update Procedure

```bash
#!/bin/bash
# scripts/update-dashboard.sh
set -e

cd ~/honcho-dashboard
pnpm build

# Deploy to container
tar cf - build/ | docker exec -i honcho-dashboard sh -c '
  rm -rf /usr/share/nginx/html/_app /usr/share/nginx/html/index.html
  cd / && tar xf -
  mv /build/* /usr/share/nginx/html/
  rm -rf /build
'

docker exec honcho-dashboard nginx -s reload
echo "Dashboard updated at http://localhost:3000"
```

---

## Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| Blank white page | `{@render children()}` in layout | Use `<slot />` instead |
| Blank white page | `document.currentScript` null | Post-build `fix-build.js` adds `getElementById('app')` fallback |
| All API calls 404 | Nginx rewrite double `/v3` | Use `rewrite ^/api(/.*)$ $1 break` (not `/v3$1`) |
| Log tail 404 | Log-sidecar on different network | Proxy via host gateway: `http://172.20.0.1:9999` |
| Health shows "Down" | Misconfigured health endpoint | Needs separate `location = /api/health` block |
| Stale data after update | Browser cache | Hard refresh (Ctrl+Shift+R) |
| Page renders 0 peers/sessions | API returns 404 | Check nginx rewrite and Honcho API container name |

---

## Development

```bash
cd ~/honcho-dashboard
pnpm install
pnpm dev        # Dev server at localhost:5173 with API proxy
pnpm build      # Production build → ./build/
pnpm preview    # Preview production build locally
```
