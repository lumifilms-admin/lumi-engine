#!/usr/bin/env bash
# Counts only (no message text): messages recorded per group, and the newest one.
set -euo pipefail
cd "$(dirname "$0")/.."
npx wrangler d1 execute lumi-engine --remote --command \
 "SELECT chat_title, COUNT(*) AS messages, datetime(MAX(date),'unixepoch') AS newest FROM messages GROUP BY chat_id ORDER BY messages DESC;"
npx wrangler d1 execute lumi-engine --remote --command \
 "SELECT title, bot_status, datetime(updated_at,'unixepoch') AS since FROM chats;"
