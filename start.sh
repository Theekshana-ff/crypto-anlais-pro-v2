#!/usr/bin/env bash
set -e
if ! command -v node >/dev/null 2>&1; then
  echo "Installing Node.js..."
  pkg update -y && pkg install nodejs -y
fi
echo "Starting CryptoAnlais Pro on http://localhost:${PORT:-3000} ..."
node server.js
