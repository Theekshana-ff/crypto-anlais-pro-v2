#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "Installing Node.js..."
  pkg update -y && pkg install nodejs -y
fi
if ! node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 18 ? 0 : 1)"; then
  echo "Node.js 18 or newer is required. In Termux run: pkg upgrade nodejs"
  exit 1
fi
echo "Starting CryptoAnlais Pro on http://localhost:${PORT:-3000} ..."
node server.js
