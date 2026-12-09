#!/usr/bin/env python3
"""Point the Telegram bot at the recorder. Run by the owner on their Mac (scripts/setup.sh calls it).

Asks for the bot token at a hidden prompt. The token is sent only to api.telegram.org, once,
and is never saved. The recorder itself never sees the token.

  python3 -I scripts/set_webhook.py https://lumi-engine-recorder.<you>.workers.dev
  (the webhook secret is read from the WEBHOOK_SECRET environment variable)
"""
import getpass, json, os, sys, urllib.parse, urllib.request

API = "https://api.telegram.org"

def call(token, method, params=None):
    url = f"{API}/bot{token}/{method}"
    assert urllib.parse.urlparse(url).hostname == "api.telegram.org"
    data = urllib.parse.urlencode(params or {}).encode() if params else None
    with urllib.request.urlopen(urllib.request.Request(url, data=data), timeout=30) as r:
        return json.load(r)

def main():
    if len(sys.argv) != 2 or not sys.argv[1].startswith("https://"):
        sys.exit("Usage: set_webhook.py https://<worker-url>")
    secret = os.environ.get("WEBHOOK_SECRET", "")
    if len(secret) < 32:
        sys.exit("WEBHOOK_SECRET is missing (run this through scripts/setup.sh).")
    token = getpass.getpass("Telegram bot token (hidden): ").strip()
    me = call(token, "getMe")
    if not me.get("ok"):
        sys.exit("Telegram didn't accept that token.")
    print(f"Bot: @{me['result']['username']}")
    if me["result"].get("can_read_all_group_messages") is not True:
        print("WARNING: privacy mode is still ON, so the bot only sees commands. "
              "In BotFather: /setprivacy -> choose the bot -> Disable. Then remove and re-add it to each group.")
    res = call(token, "setWebhook", {
        "url": sys.argv[1].rstrip("/") + "/telegram",
        "secret_token": secret,
        "allowed_updates": json.dumps(["message", "edited_message", "my_chat_member"]),
        "drop_pending_updates": "false",   # keep the last ~24 h of messages Telegram is holding
    })
    if not res.get("ok"):
        sys.exit(f"setWebhook failed: {res.get('description')}")
    info = call(token, "getWebhookInfo")["result"]
    print(f"Webhook set. Messages waiting to be delivered: {info.get('pending_update_count', 0)}")
    if info.get("last_error_message"):
        print(f"Last delivery error: {info['last_error_message']}")

if __name__ == "__main__":
    main()
