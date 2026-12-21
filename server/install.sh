#!/usr/bin/env bash
# Gridiron Dynasty accounts: install on kilo04. Run from the folder that holds accounts.js:  bash install.sh
# Safe to run again to update. It does not touch the Raidbound accounts server.
set -e
DEST=/home/dude/gridiron-accounts
if ! command -v node >/dev/null; then echo "Installing Node.js..."; sudo apt-get update && sudo apt-get install -y nodejs; fi
echo "Node $(node -v)"
mkdir -p "$DEST/data"
cp accounts.js package.json "$DEST/"
sudo cp gridiron-accounts.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now gridiron-accounts
sudo systemctl restart gridiron-accounts
sleep 1
curl -s http://127.0.0.1:8790/api/health && echo "  <- Gridiron Dynasty accounts server is up"
echo
echo "Now publish it on its own path, next to Raidbound:"
echo "  sudo tailscale funnel --bg --set-path /gridiron http://127.0.0.1:8790"
echo "  tailscale funnel status"
echo "Check from anywhere: https://kilo04.tail14c65d.ts.net/gridiron/api/health"
