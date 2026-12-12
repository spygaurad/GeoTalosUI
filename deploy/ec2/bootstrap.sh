#!/usr/bin/env bash
# One-time setup of the EC2 test server (Amazon Linux 2023). Needs root once:
#   sudo bash bootstrap.sh
# Installs Docker with the compose and buildx plugins, lets the deploy user run it,
# and adds 2 GB of swap (the t3.medium has 3.7 GB and none).
set -euo pipefail
DEPLOY_USER=${DEPLOY_USER:-${SUDO_USER:-prasais}}
COMPOSE_VERSION=${COMPOSE_VERSION:-v2.29.7}

dnf install -y docker
systemctl enable --now docker
usermod -aG docker "$DEPLOY_USER"

plugins=/usr/local/lib/docker/cli-plugins
mkdir -p "$plugins"
if ! docker compose version >/dev/null 2>&1; then
  curl -fsSL "https://github.com/docker/compose/releases/download/${COMPOSE_VERSION}/docker-compose-linux-$(uname -m)" \
    -o "$plugins/docker-compose"
  chmod +x "$plugins/docker-compose"
fi

if ! swapon --show | grep -q /swapfile; then
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap defaults 0 0' >> /etc/fstab
fi

# Keep container logs from filling the 16 GB disk.
if [ ! -f /etc/docker/daemon.json ]; then
  echo '{"log-driver":"json-file","log-opts":{"max-size":"10m","max-file":"3"}}' > /etc/docker/daemon.json
  systemctl restart docker
fi

docker --version
docker compose version
echo "Done. $DEPLOY_USER must log out and back in once to use docker without sudo."
