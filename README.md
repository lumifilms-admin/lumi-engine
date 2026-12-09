# Lumi Engine

Private code for the Lumi Engine, Lumi Films' scheduling helper. The plan and all decisions live in
the knowledge base (`lumifilms-admin/lumi-production-system`, see D-031 and D-045).

## Stage 1: silent Telegram recorder

A Cloudflare Worker that receives the Telegram bot's group messages and saves them to a private
Cloudflare D1 database. It **only records**:

* It holds **no bot token** and makes **no outgoing requests**, so it cannot post, reply or react.
  `test/silent.test.js` checks this on every change.
* Only group messages are kept; private chats with the bot are ignored.
* Messages are deleted after `RETENTION_DAYS` (365) by a daily clean-up.
* `ALLOWED_CHAT_IDS` can limit recording to listed groups (empty = every group the bot is in).

Before it ever speaks in a group, it goes through a silent learning phase with a pass bar agreed by
the owner (knowledge base, D-045).

### Set up (owner, once, about 15 minutes)
1. BotFather: `/setprivacy` → the bot → **Disable** (before adding it to groups).
2. Tell each group that the bot records messages to help plan work.
3. On your Mac: `git clone` this repo, then `bash scripts/setup.sh`. It opens the Cloudflare sign-in
   in your browser and asks for the bot token at a hidden prompt. Never paste the token anywhere else.
4. Add the bot to the groups (a normal member is enough).
5. `bash scripts/stats.sh` shows counts per group (no message text).

### Develop
`npm install`, then `npm test` (Node 22+). No secrets are needed for the tests.

## Rules
* Recorded messages are personal data. Never commit exports, dumps or chat histories.
* No secrets in Git. The webhook secret lives in Cloudflare; the bot token stays with the owner.
