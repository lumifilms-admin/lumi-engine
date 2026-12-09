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
  out=$(npx wrangler d1 create lumi-engine 2>&1 || true)
  id=$(printf '%s' "$out" | grep -oE '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}' | head -1)
  if [ -z "$id" ]; then
    id=$(npx wrangler d1 list 2>/dev/null | grep -E 'lumi-engine' | grep -oE '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}' | head -1)
  fi
  [ -n "$id" ] || { echo "Couldn't create or find the database:"; echo "$out"; exit 1; }
  sed -i.bak "s/REPLACE_WITH_D1_ID/$id/" wrangler.toml && rm wrangler.toml.bak
fi
npx wrangler d1 migrations apply lumi-engine --remote

echo "4/6 Deploying the recorder…"
deploy=$(npx wrangler deploy 2>&1); echo "$deploy" | tail -5
url=$(printf '%s' "$deploy" | grep -oE 'https://[a-z0-9.-]+\.workers\.dev' | head -1)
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
