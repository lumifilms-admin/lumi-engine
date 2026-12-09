// Fake D1 backed by Node's built-in SQLite, running the real migration.
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";

export function fakeD1() {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync(new URL("../migrations/0001_init.sql", import.meta.url), "utf8"));
  return {
    raw: db,
    prepare(sql) {
      const conv = sql.replace(/\?(\d+)/g, "?");   // D1 ?1-style -> positional
      return {
        bind(...args) {
          return { run: async () => db.prepare(conv).run(...args.map((a) => (a === undefined ? null : a))) };
        },
      };
    },
  };
}

export function msgUpdate(over = {}) {
  return {
    update_id: 1,
    message: {
      message_id: 10, date: 1765260000,
      chat: { id: -100123, type: "supergroup", title: "Test editor group" },
      from: { id: 42, first_name: "Test", last_name: "Editor", username: "test_editor" },
      text: "First cut for Project A is up https://f.io/abc",
      entities: [{ type: "url", offset: 30, length: 17 }],
      ...over,
    },
  };
}

export function req(body, secret = "s3cret", path = "/telegram") {
  return new Request(`https://example.workers.dev${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Telegram-Bot-Api-Secret-Token": secret },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}
