#!/usr/bin/env bash
# Production deploy (beatmatcher.spacify.mx): pull main and rebuild the docker compose stack.
# Run it on the server, or let GitHub Actions run it over SSH (.github/workflows/deploy.yml);
# the deploy key is pinned to this script in ~/.ssh/authorized_keys.
# Wrapped in { } so bash parses it all before `git pull` can rewrite this file.
{
  set -euo pipefail
  cd "$(dirname "$0")/.."
  git pull --ff-only origin main
  docker compose up -d --build --wait --remove-orphans
  docker image prune -f
  exit
}
