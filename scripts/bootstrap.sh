#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$repo_root"

expected_node_major="$(cat .nvmrc)"
actual_node_major="$(node -p 'process.versions.node.split(".")[0]')"
if [[ "$actual_node_major" != "$expected_node_major" ]]; then
  printf 'Node.js %s is required by .nvmrc; found %s. Install/use the pinned version and retry.\n' "$expected_node_major" "$(node --version)" >&2
  exit 1
fi

npm ci
npm run format:check
npm run lint
npm run typecheck
npm test
