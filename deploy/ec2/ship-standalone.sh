#!/usr/bin/env bash
# Production build of the UI for the EC2 test server, without Docker on the server.
# Builds the committed HEAD here in a Node 18 / glibc container (the server runs Node 18
# on glibc and is too small to build Next.js), copies the standalone server to
# ~/geotalos/releases/<sha> on the server, points ~/geotalos/current at it and restarts.
#   deploy/ec2/ship-standalone.sh
# Needs deploy/ec2/build.env (public NEXT_PUBLIC_* values only; compiled into the bundle).
# Roll back: ssh ... 'ln -sfn releases/<old-sha> ~/geotalos/current && ~/geotalos/start.sh'
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
repo=$(cd "$here/../.." && pwd)
EC2=${EC2:-prasais@52.91.111.214}
KEY=${KEY:-$HOME/.ssh/id_ed25519_ec2}
sha=$(git -C "$repo" rev-parse --short HEAD)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
[ -f "$here/build.env" ] || { echo "missing $here/build.env (copy build.env.example)"; exit 1; }
git -C "$repo" diff --quiet HEAD -- . ':!deploy/ec2' || echo "note: uncommitted changes are not shipped (building $sha)"

echo "== build $sha"
git -C "$repo" archive HEAD | tar -x -C "$work"
cp "$here/build.env" "$work/.env.production"
docker run --rm -u "$(id -u):$(id -g)" -e HOME=/tmp -e npm_config_cache=/tmp/.npm -e NEXT_TELEMETRY_DISABLED=1 \
  -v "$work":/app -w /app node:18-bookworm-slim \
  sh -c 'npm ci --no-audit --no-fund --loglevel=error && npm run build >/tmp/build.log 2>&1 || { tail -40 /tmp/build.log; exit 1; }'
rel="$work/release"
mkdir -p "$rel/.next"
cp -a "$work/.next/standalone/." "$rel/"
cp -a "$work/.next/static" "$rel/.next/static"
cp -a "$work/public" "$rel/public"
rm -f "$rel"/.env*   # public values are compiled in; secrets come from ~/geotalos/ui.env
ln -s .next "$rel/_next"   # Caddy serves /_next/static/* from disk through this
echo "$sha" > "$rel/RELEASE"
echo "== ship ($(du -sh "$rel" | cut -f1))"
tar -C "$rel" -czf - . | ssh -i "$KEY" -o BatchMode=yes "$EC2" \
  "set -e; d=~/geotalos/releases/$sha; rm -rf \$d; mkdir -p \$d; tar -xzf - -C \$d; ln -sfn releases/$sha ~/geotalos/current; \
   ls -1dt ~/geotalos/releases/* | tail -n +4 | xargs -r rm -rf; MODE=prod ~/geotalos/start.sh"
