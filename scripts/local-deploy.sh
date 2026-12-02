#!/usr/bin/env bash
# Local production deployment WITHOUT Docker.
#   scripts/local-deploy.sh start   build + start API (port 3000) and web (port 8080) in background
#   scripts/local-deploy.sh stop    stop both
#   scripts/local-deploy.sh status  show whether they are running
#   scripts/local-deploy.sh logs    follow the logs
# Data: apps/api/data/pglite (database) and apps/api/media (audio), shared with `pnpm dev`.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
RUN_DIR="${ROOT}/.local-deploy"
API_PORT="${API_PORT:-3000}"
WEB_PORT="${WEB_PORT:-8080}"
mkdir -p "${RUN_DIR}"

# Start a command fully detached (own session, no inherited terminal), logging to RUN_DIR.
spawn() { # spawn <name> <dir> <command...>
  local name=$1 dir=$2
  shift 2
  (cd "$dir" && exec perl -MPOSIX -e 'POSIX::setsid(); exec @ARGV or die "exec: $!"' "$@" \
    </dev/null >"${RUN_DIR}/${name}.log" 2>&1) &
  echo $! >"${RUN_DIR}/${name}.pid"
}

is_running() { [[ -f "${RUN_DIR}/$1.pid" ]] && kill -0 "$(cat "${RUN_DIR}/$1.pid")" 2>/dev/null; }

wait_for() {
  local url=$1 name=$2
  for _ in $(seq 1 60); do
    if curl -fsS "${url}" >/dev/null 2>&1; then echo "  ✓ ${name}: ${url}"; return 0; fi
    sleep 1
  done
  echo "  ✗ ${name} did not start — see ${RUN_DIR}/${name}.log" >&2
  return 1
}

start() {
  if is_running api || is_running web; then echo "Already running (use: $0 stop)"; status; return; fi
  if [[ ! -f "${ROOT}/apps/api/.env" ]]; then
    echo "Missing apps/api/.env — copy apps/api/.env.example and set ADMIN_MASTER_KEY" >&2
    exit 1
  fi
  echo "Building…"
  (cd "${ROOT}" && pnpm install --frozen-lockfile >/dev/null && pnpm --filter @beatmatcher/api build >/dev/null && pnpm --filter @beatmatcher/web build >/dev/null)

  echo "Starting API on :${API_PORT}…"
  spawn api "${ROOT}/apps/api" env NODE_ENV=production PORT="${API_PORT}" \
    node --env-file=.env dist/server.mjs
  wait_for "http://localhost:${API_PORT}/api/health" api

  echo "Starting web on :${WEB_PORT}…"
  spawn web "${ROOT}/apps/web" env API_URL="http://127.0.0.1:${API_PORT}" \
    pnpm exec vite preview --port "${WEB_PORT}" --strictPort --host 0.0.0.0
  wait_for "http://localhost:${WEB_PORT}/" web

  echo
  echo "Game:  http://localhost:${WEB_PORT}"
  echo "Admin: http://localhost:${WEB_PORT}/admin  (ADMIN_MASTER_KEY in apps/api/.env)"
}

stop_one() {
  local name=$1
  if is_running "${name}"; then
    local pid
    pid=$(cat "${RUN_DIR}/${name}.pid")
    # the process leads its own session/group: stop the whole group (pnpm + vite, etc.)
    kill -TERM -- "-${pid}" 2>/dev/null || kill -TERM "${pid}" 2>/dev/null || true
    for _ in $(seq 1 20); do kill -0 "${pid}" 2>/dev/null || break; sleep 0.5; done
    echo "  stopped ${name}"
  fi
  rm -f "${RUN_DIR}/${name}.pid"
}

stop() { stop_one web; stop_one api; }

status() {
  for name in api web; do
    if is_running "${name}"; then echo "  ${name}: running (pid $(cat "${RUN_DIR}/${name}.pid"))"; else echo "  ${name}: stopped"; fi
  done
}

case "${1:-}" in
  start) start ;;
  stop) stop ;;
  restart) stop; start ;;
  status) status ;;
  logs) tail -f "${RUN_DIR}/api.log" "${RUN_DIR}/web.log" ;;
  *) echo "usage: $0 {start|stop|restart|status|logs}"; exit 1 ;;
esac
