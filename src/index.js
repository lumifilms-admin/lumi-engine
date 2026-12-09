// Lumi Engine, stage 1: silent Telegram recorder.
// It ONLY receives Telegram's webhook and writes to the D1 database.
// It holds no bot token and makes no outgoing requests, so it cannot post or reply.
import { fromUpdate, parseAllowed, safeEqual } from "./record.js";

const MSG_COLS = ["chat_id", "message_id", "chat_title", "chat_type", "message_thread_id", "is_topic_message",
  "from_id", "from_name", "from_username", "date", "edit_date", "text", "reply_to_message_id",
  "media_type", "file_name", "links", "recorded_at"];

export async function store(db, item) {
  if (item.kind === "chat") {
    const r = item.row;
    await db.prepare(
      "INSERT INTO chats (chat_id, title, type, bot_status, updated_at) VALUES (?1, ?2, ?3, ?4, ?5) " +
      "ON CONFLICT(chat_id) DO UPDATE SET title=excluded.title, type=excluded.type, " +
      "bot_status=excluded.bot_status, updated_at=excluded.updated_at"
    ).bind(r.chat_id, r.title, r.type, r.bot_status, r.updated_at).run();
    return;
  }
  const r = item.row;
  const ph = MSG_COLS.map((_, i) => `?${i + 1}`).join(", ");
  // An edit replaces the text and keeps the original recorded_at.
  await db.prepare(
    `INSERT INTO messages (${MSG_COLS.join(", ")}) VALUES (${ph}) ` +
    "ON CONFLICT(chat_id, message_id) DO UPDATE SET text=excluded.text, edit_date=excluded.edit_date, " +
    "links=excluded.links, chat_title=excluded.chat_title"
  ).bind(...MSG_COLS.map((c) => r[c])).run();
}

export async function cleanup(db, retentionDays, now = Math.floor(Date.now() / 1000)) {
  const days = Number(retentionDays);
  if (!Number.isFinite(days) || days < 1) return;   // never delete on a bad setting
  await db.prepare("DELETE FROM messages WHERE date < ?1").bind(now - days * 86400).run();
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/health") return new Response("ok");
    if (url.pathname !== "/telegram" || request.method !== "POST") return new Response("not found", { status: 404 });
    if (!env.WEBHOOK_SECRET || !safeEqual(request.headers.get("X-Telegram-Bot-Api-Secret-Token"), env.WEBHOOK_SECRET)) {
      return new Response("forbidden", { status: 403 });
    }
    let update;
    try { update = await request.json(); } catch { return new Response("ok"); }   // bad body: acknowledge, ignore
    const item = fromUpdate(update, parseAllowed(env.ALLOWED_CHAT_IDS));
    if (item) await store(env.DB, item);   // a DB error returns 500, so Telegram retries later
    // Empty 200: Telegram allows a method call in the webhook reply; we never send one.
    return new Response("ok");
  },
  async scheduled(_event, env) {
    await cleanup(env.DB, env.RETENTION_DAYS);
  },
};
