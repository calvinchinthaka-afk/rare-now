#!/bin/zsh
# Double-click to open the stock desk in your browser. Close this window to stop it.
cd "$(dirname "$0")" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
command -v node >/dev/null || { echo "Node isn't installed on this computer. Ask Claude to set it up."; read -k1; exit 1; }
[ -d node_modules/yaml ] || npm install
(sleep 1.5; open "http://localhost:4777") &
node desk/server.mjs
