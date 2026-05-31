# Honcho Dashboard — Deployment Guide

> **For architecture details, see `ARCHITECTURE.md`**
> **For UI/UX plan, see `UX_PLAN.md`**

---

## Architecture

The dashboard runs as an `nginx:alpine` container with **bind-mounted** build artifacts and nginx config from the host:

```
~/honcho-dashboard/build/          → /usr/share/nginx/html (read-only)
~/honcho-dashboard/nginx/default.conf → /etc/nginx/conf.d/default.conf (read-only)
```

This means:
- **No image rebuild** needed for dashboard code changes
- **No `tar` deploy** step — files are live on the host
- `docker-compose down/up` **preserves** the dashboard automatically
- Only `nginx -s reload` needed after nginx config changes

---

## Common Operations

### Update dashboard code (HTML/CSS/JS)

```bash
cd ~/honcho-dashboard
make deploy
# Equivalent to: npx vite build && docker exec ... nginx -s reload
```

### Update nginx config

```bash
vim ~/honcho-dashboard/nginx/default.conf
make deploy
```

### Full container restart (rare — dependency change, etc.)

```bash
cd ~/honcho-dashboard
make rebuild
# Equivalent to: npx vite build && cd ~/honcho-deploy && docker-compose restart honcho-dashboard
```

### Full stack restart (preserves data volumes)

```bash
cd ~/honcho-deploy
docker-compose down && docker-compose up -d
# Dashboard comes back automatically with current build + config
```

---

## Docker Compose Configuration

The dashboard and log-sidecar are defined in `docker-compose.override.yml` (auto-loaded alongside `docker-compose.yml`):

```yaml
# ~/honcho-deploy/docker-compose.override.yml
services:
  honcho-dashboard:
    image: nginx:alpine
    volumes:
      - /home/mint/honcho-dashboard/build:/usr/share/nginx/html:ro
      - /home/mint/honcho-dashboard/nginx/default.conf:/etc/nginx/conf.d/default.conf:ro
    ports:
      - "3000:3000"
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
      - CONTAINER_API=honcho-deploy_api_1
      - CONTAINER_DERIVER=honcho-deploy_deriver_1
      - CONTAINER_DATABASE=honcho-deploy_database_1
      - CONTAINER_REDIS=honcho-deploy_redis_1
      - CONTAINER_DASHBOARD=honcho-deploy_honcho-dashboard_1
    restart: unless-stopped
```

---

## nginx Configuration

The nginx config at `~/honcho-dashboard/nginx/default.conf` handles:

- **SPA routing** — all non-asset paths serve `index.html`
- **Static assets** — `/_app/` served with 1-year cache (hashed filenames)
- **API proxy** — `/api/*` → `http://api:8000` (Honcho API container)
- **Log sidecar** — `/api/logs/*` → `http://honcho-log-sidecar:9999` (SSE streams)
- **Health check** — `/api/health` → `http://api:8000/health`
- **CORS** — dynamic origin reflection for LAN origins, preflight handled without `if`
- **Security headers** — X-Frame-Options, X-Content-Type-Options, X-XSS-Protection

Key differences from the old config:
- Log-sidecar reached via Docker DNS (`honcho-log-sidecar:9999`), not host gateway IP
- CORS uses `$cors_origin` variable (set via `map`-like `if` blocks) instead of wildcard `*`
- No `Access-Control-Allow-Credentials` with wildcard origin (invalid per spec)

---

## Data Persistence

| Volume | Container | Path | Survives `down/up`? |
|--------|-----------|------|---------------------|
| `pgdata` | database | `/var/lib/postgresql/data/pgdata` | ✅ Yes |
| `redis-data` | redis | `/data` | ✅ Yes |
| bind-mount | dashboard | `/usr/share/nginx/html` | ✅ Yes (host filesystem) |
| bind-mount | dashboard | `/etc/nginx/conf.d/default.conf` | ✅ Yes (host filesystem) |

**Do NOT use `docker-compose down -v`** unless you want to wipe Honcho data.

---

## Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| Blank white page | SvelteKit hydration failure | Check browser console; verify `build/` is current (`make build`) |
| Stats show 0 peers/sessions | API unreachable | Check `docker ps` — is `api` healthy? |
| Health shows "Down" | API container not ready | Wait for `condition: service_healthy`; check `docker logs honcho-deploy_api_1` |
| Log Tail "Disconnected" | Log-sidecar unreachable | Check `docker ps` — is `honcho-log-sidecar` running? |
| Log Tail 404 | nginx config not loaded | Run `make deploy` to reload nginx config |
| Stale data after update | Browser cache | Hard refresh (Ctrl+Shift+R) |
| nginx config syntax error | Bad config | `docker exec honcho-deploy_honcho-dashboard_1 nginx -t` |

---

## Development

```bash
cd ~/honcho-dashboard
pnpm install
pnpm dev        # Dev server at localhost:5173 with API proxy
pnpm build      # Production build → ./build/
pnpm preview    # Preview production build locally
```
