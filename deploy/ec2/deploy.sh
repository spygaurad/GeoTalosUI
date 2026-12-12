#!/usr/bin/env bash
# Build the UI image here (the EC2 server is too small to build Next.js), copy it over
# SSH and restart the stack there. Run from the UI repo root or anywhere:
#   deploy/ec2/deploy.sh
# Needs deploy/ec2/build.env and deploy/ec2/runtime.env (see the .example files).
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
repo=$(cd "$here/../.." && pwd)
EC2=${EC2:-prasais@52.91.111.214}
KEY=${KEY:-$HOME/.ssh/id_ed25519_ec2}
REMOTE_DIR=${REMOTE_DIR:-geotalos-web}
TAG=${TAG:-$(git -C "$repo" rev-parse --short HEAD)}
ssh_() { ssh -i "$KEY" -o BatchMode=yes "$EC2" "$@"; }

for f in build.env runtime.env; do
  [ -f "$here/$f" ] || { echo "missing $here/$f (copy $f.example)"; exit 1; }
done

echo "== build geotalos-ui:$TAG"
DOCKER_BUILDKIT=1 docker build --secret id=buildenv,src="$here/build.env" -t "geotalos-ui:$TAG" "$repo"

echo "== copy image ($(docker image inspect "geotalos-ui:$TAG" --format '{{.Size}}' | numfmt --to=iec))"
docker save "geotalos-ui:$TAG" | gzip -1 | ssh_ "gunzip | docker load"

echo "== copy config"
ssh_ "mkdir -p $REMOTE_DIR/snippets $REMOTE_DIR/logs"
scp -i "$KEY" -q "$here/docker-compose.yml" "$here/nginx.conf.template" "$here/runtime.env" "$EC2:$REMOTE_DIR/"
scp -i "$KEY" -q "$here"/snippets/*.conf "$EC2:$REMOTE_DIR/snippets/"

echo "== start"
# geotalos-ui:current is what compose runs; the previous one stays tagged for a rollback:
#   ssh ... 'docker tag geotalos-ui:<old-tag> geotalos-ui:current && cd geotalos-web && docker compose --env-file runtime.env up -d'
ssh_ "cd $REMOTE_DIR && chmod 600 runtime.env && docker tag geotalos-ui:$TAG geotalos-ui:current && \
      docker compose --env-file runtime.env up -d --remove-orphans && echo $TAG >> deployed.log && \
      sleep 8 && docker compose --env-file runtime.env ps"
echo "== check"
curl -s -o /dev/null -w "public / -> %{http_code}\n" "http://${EC2#*@}:4170/"
