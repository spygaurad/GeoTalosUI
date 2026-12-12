#!/usr/bin/env bash
# Start (or restart) the GeoTalos UI on the EC2 test server without Docker or root:
# Next.js dev server on 127.0.0.1:3000 and Caddy on the public port, each in tmux.
#   ~/geotalos/start.sh            start or restart both
#   ~/geotalos/start.sh stop       stop both
# Logs: tmux attach -t geotalos-ui / geotalos-proxy, and ~/geotalos/logs/access.log
set -euo pipefail
ROOT=${ROOT:-$HOME/geotalos}
for s in geotalos-ui geotalos-proxy; do tmux kill-session -t "$s" 2>/dev/null || true; done
[ "${1:-}" = stop ] && { echo stopped; exit 0; }
sleep 1  # let the tmux server exit if those were its last sessions
mkdir -p "$ROOT/logs"
# -H localhost, not 127.0.0.1: next dev makes internal requests to localhost and resets
# them when bound to the bare IP. localhost resolves to 127.0.0.1 here, so it stays private.
tmux new-session -d -s geotalos-ui -c "$ROOT/ui" "npm run dev -- -H localhost 2>&1 | tee -a $ROOT/logs/ui.log"
tmux new-session -d -s geotalos-proxy -c "$ROOT" "$HOME/bin/caddy run --config $ROOT/Caddyfile 2>&1 | tee -a $ROOT/logs/caddy.log"
sleep 3
tmux ls
