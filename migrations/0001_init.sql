-- Recorded Telegram group messages. Personal data: never export into Git.
CREATE TABLE IF NOT EXISTS messages (
  chat_id            INTEGER NOT NULL,
  message_id         INTEGER NOT NULL,
  chat_title         TEXT,
  chat_type          TEXT,
  message_thread_id  INTEGER,
  is_topic_message   INTEGER NOT NULL DEFAULT 0,
  from_id            INTEGER,
  from_name          TEXT,
  from_username      TEXT,
  date               INTEGER NOT NULL,       -- unix seconds, as Telegram sends it
  edit_date          INTEGER,
  text               TEXT,                   -- text or media caption
  reply_to_message_id INTEGER,
  media_type         TEXT,                   -- photo, video, document, voice, animation, sticker...
  file_name          TEXT,
  links              TEXT,                   -- JSON array of URLs found in the message
  recorded_at        INTEGER NOT NULL,
  PRIMARY KEY (chat_id, message_id)
);
CREATE INDEX IF NOT EXISTS messages_date ON messages(date);
CREATE INDEX IF NOT EXISTS messages_chat_date ON messages(chat_id, date);

-- Groups the bot is in (from Telegram's my_chat_member updates).
CREATE TABLE IF NOT EXISTS chats (
  chat_id     INTEGER PRIMARY KEY,
  title       TEXT,
  type        TEXT,
  bot_status  TEXT,                          -- member, administrator, left, kicked
  updated_at  INTEGER NOT NULL
);
