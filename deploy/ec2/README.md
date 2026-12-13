# EC2 test deployment

The public site runs on the EC2 test server (52.91.111.214). Only port 4170 is open to the
internet, plain HTTP for now. The backend stays on lovelace (10.1.53.192), which browsers
cannot reach; the EC2 server can reach its ports 8010 (API) and 8011 (MinIO).

```
Browser ──HTTP :4170──> nginx (EC2) ─┬─ /                 → ui-a, ui-b (Next.js, port 3000)
                                     ├─ /_next/static/    → cached 30 days, immutable
                                     ├─ /api/v1/          → lovelace:8010 (FastAPI)
                                     └─ /org-<uuid>/...   → lovelace:8011 (MinIO, presigned URLs)
```

| What | Where |
|---|---|
| Rate limits per IP | API 20 r/s (burst 60), tiles 150 r/s, uploads 10 r/s, Next auth routes 5 r/s, 100 connections |
| Cache | Next build assets; public reference-layer tiles for signed-in requests only. Private tiles are never cached |
| Upload limits | 2 MB default, 60 MB on the API (vector uploads), 110 MB per catalog tileset part, unlimited to MinIO (presigned) |
| Headers | nosniff, SAMEORIGIN, strict-origin-when-cross-origin, Permissions-Policy; no Server version |
| Logs | `~/geotalos-web/logs/access.log` (JSON), `error.log` |

## Running now: no Docker, no root (`start-nodocker.sh`, `Caddyfile`)

The server has no Docker and no sudo, so the test site currently runs as the `prasais` user:

| Process | tmux session | Listens on |
|---|---|---|
| `npm run dev -- -H localhost` in `~/geotalos/ui` (clone of this repo) | `geotalos-ui` | 127.0.0.1:3000 only |
| Caddy 2.8.4 (`~/bin/caddy`, `~/geotalos/Caddyfile`), same routing as nginx | `geotalos-proxy` | 0.0.0.0:4170 |

```bash
ssh -i ~/.ssh/id_ed25519_ec2 prasais@52.91.111.214
~/geotalos/start.sh               # start or restart both;  ~/geotalos/start.sh stop
tmux attach -t geotalos-ui        # Next.js output (Ctrl-b d to leave)
tail -f ~/geotalos/logs/access.log
cd ~/geotalos/ui && git pull && ~/geotalos/start.sh     # update
```

`~/geotalos/ui/.env.local` holds the values of build.env and runtime.env (mode 600). Caddy has
no rate limiting or caching built in; the Docker + nginx setup below adds those once Docker
can be installed. Use `-H localhost`, not `-H 127.0.0.1`: `next dev` resets its own internal
requests when bound to the bare IP.

## One-time server setup for Docker (needs sudo once)

```bash
scp -i ~/.ssh/id_ed25519_ec2 deploy/ec2/bootstrap.sh prasais@52.91.111.214:
ssh -t -i ~/.ssh/id_ed25519_ec2 prasais@52.91.111.214 'sudo bash bootstrap.sh'
```

Installs Docker and the compose plugin, adds `prasais` to the `docker` group, 2 GB of swap and
log rotation. Then stop anything else on port 4170.

## Backend settings (lovelace, `AwakeForestProd/.env`)

```
PUBLIC_MINIO_URL=http://52.91.111.214:4170        # presigned URLs point at the proxy
BACKEND_CORS_ORIGINS='["http://52.91.111.214:4170", ...]'
```

MinIO is also published on 8011 (`MINIO_PROXY_PORT`, docker-compose.yml). nginx passes the
Host header to MinIO unchanged, so the signatures match.

## Deploy

```bash
cp deploy/ec2/build.env.example deploy/ec2/build.env       # public values, compiled into the bundle
cp deploy/ec2/runtime.env.example deploy/ec2/runtime.env   # Clerk secret, internal key, backend host
deploy/ec2/deploy.sh
```

The image is built here (the t3.medium is too small to build Next.js), copied with
`docker save | ssh docker load`, tagged `geotalos-ui:current` and started. Changing any
`NEXT_PUBLIC_*` value needs a rebuild; runtime.env changes only need `up -d`.

## Operate

```bash
ssh -i ~/.ssh/id_ed25519_ec2 prasais@52.91.111.214
cd geotalos-web
docker compose --env-file runtime.env ps
docker compose --env-file runtime.env logs -f nginx ui-a
tail -f logs/access.log
cat deployed.log                                         # tags deployed, newest last
docker tag geotalos-ui:<old-tag> geotalos-ui:current && docker compose --env-file runtime.env up -d   # roll back
```

## Later

HTTPS (needs a hostname: a real domain, or sslip.io for testing), Clerk production instance,
Content-Security-Policy, and binding lovelace's other published ports to 127.0.0.1.
