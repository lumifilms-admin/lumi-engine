// Turns a Telegram update into rows to store. Pure functions: no network, no bot token.

const MEDIA_KEYS = ["photo", "video", "document", "voice", "audio", "animation", "sticker", "video_note"];

/** Comma-separated chat IDs -> Set of strings. Empty means "all groups". */
export function parseAllowed(value) {
  return new Set(String(value || "").split(",").map((s) => s.trim()).filter(Boolean));
}

/** Only group chats are recorded; private chats with the bot are ignored. */
export function isRecordableChat(chat, allowed) {
  if (!chat || !["group", "supergroup"].includes(chat.type)) return false;
  return allowed.size === 0 || allowed.has(String(chat.id));
}

function links(msg) {
  const text = msg.text ?? msg.caption ?? "";
  const ents = msg.entities ?? msg.caption_entities ?? [];
  const out = [];
  for (const e of ents) {
    if (e.type === "text_link" && e.url) out.push(e.url);
    else if (e.type === "url") out.push(text.slice(e.offset, e.offset + e.length));
  }
  return [...new Set(out)];
}

function media(msg) {
  for (const k of MEDIA_KEYS) if (msg[k]) return { type: k, file: msg[k].file_name ?? null };
  return { type: null, file: null };
}

/** Returns {kind, row} for a message to store, {kind:"chat", row} for a membership change, or null. */
export function fromUpdate(update, allowed, now = Math.floor(Date.now() / 1000)) {
  if (update?.my_chat_member) {
    const m = update.my_chat_member;
    if (!m.chat || !["group", "supergroup"].includes(m.chat.type)) return null;
    return {
      kind: "chat",
      row: { chat_id: m.chat.id, title: m.chat.title ?? null, type: m.chat.type,
             bot_status: m.new_chat_member?.status ?? null, updated_at: now },
    };
  }
  const msg = update?.message ?? update?.edited_message;
  if (!msg || !isRecordableChat(msg.chat, allowed)) return null;
  const from = msg.from ?? {};
  const md = media(msg);
  const l = links(msg);
  return {
    kind: update.edited_message ? "edit" : "message",
    row: {
      chat_id: msg.chat.id,
      message_id: msg.message_id,
      chat_title: msg.chat.title ?? null,
      chat_type: msg.chat.type,
      message_thread_id: msg.message_thread_id ?? null,
      is_topic_message: msg.is_topic_message ? 1 : 0,
      from_id: from.id ?? null,
      from_name: [from.first_name, from.last_name].filter(Boolean).join(" ") || null,
      from_username: from.username ?? null,
      date: msg.date,
      edit_date: msg.edit_date ?? null,
      text: msg.text ?? msg.caption ?? null,
      reply_to_message_id: msg.reply_to_message?.message_id ?? null,
      media_type: md.type,
      file_name: md.file,
      links: l.length ? JSON.stringify(l) : null,
      recorded_at: now,
    },
  };
}

/** Constant-time string comparison for the webhook secret. */
export function safeEqual(a, b) {
  a = String(a ?? ""); b = String(b ?? "");
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}
