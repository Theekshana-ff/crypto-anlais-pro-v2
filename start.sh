#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "Installing Node.js..."
  pkg update -y && pkg install nodejs -y
fi
if ! node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 20 ? 0 : 1)"; then
  echo "Node.js 20 or newer is required (LangChain). In Termux run: pkg upgrade nodejs"
  exit 1
fi
if [ ! -d node_modules/@langchain/core ]; then
  echo "Installing LangChain (one time)..."
  npm install --no-audit --no-fund || echo "LangChain install failed: the AI Analyst will use the plain engine."
fi
echo "Starting CryptoAnlais Pro on http://localhost:${PORT:-3000} ..."
node server.js
