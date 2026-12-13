#!/usr/bin/env bash
# Start (or restart) the GeoTalos UI on the EC2 test server without Docker or root:
# the UI on 127.0.0.1:3000 and Caddy on the public port, each in its own tmux session.
#   ~/geotalos/start.sh            production build in ~/geotalos/current (ship-standalone.sh),
#                                  or next dev in ~/geotalos/ui when there is no build yet
#   MODE=dev ~/geotalos/start.sh   force next dev
#   ~/geotalos/start.sh stop       stop both
# Logs: tmux attach -t geotalos-ui / geotalos-proxy, and ~/geotalos/logs/
set -euo pipefail
ROOT=${ROOT:-$HOME/geotalos}
for s in geotalos-ui geotalos-proxy; do tmux kill-session -t "$s" 2>/dev/null || true; done
# Closing a session does not always stop the process inside it, and Caddy shares its port
# (SO_REUSEPORT), so a leftover one would keep serving the old config next to the new one.
pkill -u "$USER" -x caddy 2>/dev/null || true
pkill -u "$USER" -f '^next-server' 2>/dev/null || true
[ "${1:-}" = stop ] && { echo stopped; exit 0; }
sleep 1  # let the tmux server exit if those were its last sessions, and the ports free up
mkdir -p "$ROOT/logs"
MODE=${MODE:-$([ -f "$ROOT/current/server.js" ] && echo prod || echo dev)}

if [ "$MODE" = prod ]; then
  # Secrets and server-side settings (CLERK_SECRET_KEY, INTERNAL_API_KEY, BACKEND_INTERNAL_URL).
  # HOSTNAME=localhost (resolves to 127.0.0.1 here, so still private): Clerk's middleware
  # rewrites each request to its own URL, and Next proxies that to itself unless the host
  # matches the one it was started with, which hangs and resets.
  ui_cmd="set -a; . $ROOT/ui.env; set +a; NODE_ENV=production PORT=3000 HOSTNAME=localhost exec node server.js"
  ui_dir="$ROOT/current"
else
  # -H localhost for the same reason as HOSTNAME above.
  ui_cmd="exec npm run dev -- -H localhost"
  ui_dir="$ROOT/ui"
fi
tmux new-session -d -s geotalos-ui -c "$ui_dir" "($ui_cmd) 2>&1 | tee -a $ROOT/logs/ui.log"
tmux new-session -d -s geotalos-proxy -c "$ROOT" "$HOME/bin/caddy run --config $ROOT/Caddyfile 2>&1 | tee -a $ROOT/logs/caddy.log"
sleep 3
echo "mode: $MODE ($ui_dir)"
tmux ls
