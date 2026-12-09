#!/usr/bin/env bash
# One-time setup of the silent recorder on your Cloudflare account. Run from the repo folder:
#   bash scripts/setup.sh
# It opens a browser for the Cloudflare sign-in and asks for the bot token at a hidden prompt.
# Nothing secret is printed or saved in this folder.
set -euo pipefail
cd "$(dirname "$0")/.."

echo "1/6 Installing tools…"
npm ci 2>/dev/null || npm install

echo "2/6 Cloudflare sign-in (a browser window opens)…"
npx wrangler whoami >/dev/null 2>&1 || npx wrangler login

echo "3/6 Creating the private database…"
if grep -q REPLACE_WITH_D1_ID wrangler.toml; then
  # Not hidden, so any question Cloudflare asks (such as which account to use) shows on screen.
  # Location hint: Asia Pacific. If the database already exists from an earlier run, that's fine.
  npx wrangler d1 create lumi-engine --location apac || echo "(Carrying on: looking for an existing lumi-engine database.)"
  id=$(npx wrangler d1 list --json 2>/dev/null | python3 -I -c 'import json,sys
try: print(next((d["uuid"] for d in json.load(sys.stdin) if d.get("name") == "lumi-engine"), ""))
except Exception: print("")' || true)
  [ -n "$id" ] || { echo "Couldn't create or find the lumi-engine database. Send Claude the output above."; exit 1; }
  sed -i.bak "s/REPLACE_WITH_D1_ID/$id/" wrangler.toml && rm wrangler.toml.bak
fi
npx wrangler d1 migrations apply lumi-engine --remote

echo "4/6 Deploying the recorder…"
# Shown on screen, so any question Cloudflare asks (such as choosing a workers.dev name) is visible.
log=$(mktemp)
npx wrangler deploy 2>&1 | tee "$log"
url=$(grep -oE 'https://[a-z0-9.-]+\.workers\.dev' "$log" | head -1 || true); rm -f "$log"
[ -n "$url" ] || { echo "Couldn't find the worker address in the output above."; exit 1; }

echo "5/6 Setting the webhook secret…"
WEBHOOK_SECRET=$(openssl rand -hex 32); export WEBHOOK_SECRET
printf '%s' "$WEBHOOK_SECRET" | npx wrangler secret put WEBHOOK_SECRET >/dev/null

echo "6/6 Connecting the bot to the recorder…"
python3 -I scripts/set_webhook.py "$url"
unset WEBHOOK_SECRET

echo
echo "Done. Recorder: $url  (health check: $url/health)"
echo "Check what has been recorded with: bash scripts/stats.sh"
