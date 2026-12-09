import { test } from "node:test";
import assert from "node:assert/strict";
import worker, { cleanup } from "../src/index.js";
import { fakeD1, msgUpdate, req } from "./helpers.js";

const env = (over = {}) => ({ DB: fakeD1(), WEBHOOK_SECRET: "s3cret", ALLOWED_CHAT_IDS: "", RETENTION_DAYS: "365", ...over });
const rows = (e, t = "messages") => e.DB.raw.prepare(`SELECT * FROM ${t}`).all();

test("records a group message with sender, text and links", async () => {
  const e = env();
  const res = await worker.fetch(req(msgUpdate()), e);
  assert.equal(res.status, 200);
  const [r] = rows(e);
  assert.equal(r.chat_title, "Test editor group");
  assert.equal(r.from_name, "Test Editor");
  assert.match(r.text, /First cut/);
  assert.deepEqual(JSON.parse(r.links), ["https://f.io/abc"]);
});

test("rejects requests without the right secret, and stores nothing", async () => {
  const e = env();
  assert.equal((await worker.fetch(req(msgUpdate(), "wrong"), e)).status, 403);
  assert.equal((await worker.fetch(req(msgUpdate(), ""), e)).status, 403);
  assert.equal((await worker.fetch(req(msgUpdate()), env({ WEBHOOK_SECRET: "" }))).status, 403);
  assert.equal(rows(e).length, 0);
});

test("ignores private chats with the bot", async () => {
  const e = env();
  await worker.fetch(req(msgUpdate({ chat: { id: 42, type: "private" } })), e);
  assert.equal(rows(e).length, 0);
});

test("only records allowed chats when a list is set", async () => {
  const e = env({ ALLOWED_CHAT_IDS: "-100999" });
  await worker.fetch(req(msgUpdate()), e);
  assert.equal(rows(e).length, 0);
  const e2 = env({ ALLOWED_CHAT_IDS: "-100999, -100123" });
  await worker.fetch(req(msgUpdate()), e2);
  assert.equal(rows(e2).length, 1);
});

test("an edit updates the stored text instead of adding a row", async () => {
  const e = env();
  await worker.fetch(req(msgUpdate()), e);
  const edited = { update_id: 2, edited_message: { ...msgUpdate().message, text: "Edited text", entities: [], edit_date: 1765260100 } };
  await worker.fetch(req(edited), e);
  const all = rows(e);
  assert.equal(all.length, 1);
  assert.equal(all[0].text, "Edited text");
  assert.equal(all[0].edit_date, 1765260100);
});

test("records media type, caption and topic", async () => {
  const e = env();
  const m = msgUpdate({ text: undefined, entities: undefined, caption: "v2 export", message_thread_id: 7, is_topic_message: true,
    document: { file_id: "x", file_name: "cut_v2.mp4" } });
  await worker.fetch(req(m), e);
  const [r] = rows(e);
  assert.equal(r.media_type, "document");
  assert.equal(r.file_name, "cut_v2.mp4");
  assert.equal(r.text, "v2 export");
  assert.equal(r.message_thread_id, 7);
  assert.equal(r.is_topic_message, 1);
});

test("tracks when the bot is added to or removed from a group", async () => {
  const e = env();
  const u = { update_id: 3, my_chat_member: { chat: { id: -100123, type: "supergroup", title: "Test editor group" },
    new_chat_member: { status: "member" } } };
  await worker.fetch(req(u), e);
  assert.equal(rows(e, "chats")[0].bot_status, "member");
});

test("bad JSON and unknown updates are acknowledged and ignored", async () => {
  const e = env();
  assert.equal((await worker.fetch(req("{not json"), e)).status, 200);
  assert.equal((await worker.fetch(req({ update_id: 9, poll: {} }), e)).status, 200);
  assert.equal(rows(e).length, 0);
});

test("clean-up deletes only messages older than the retention period", async () => {
  const e = env();
  const now = 1765260000 + 400 * 86400;
  await worker.fetch(req(msgUpdate({ message_id: 1, date: now - 400 * 86400 })), e);
  await worker.fetch(req(msgUpdate({ message_id: 2, date: now - 10 * 86400 })), e);
  await cleanup(e.DB, "365", now);
  assert.deepEqual(rows(e).map((r) => r.message_id), [2]);
});

test("clean-up never deletes on a missing or bad setting", async () => {
  const e = env();
  await worker.fetch(req(msgUpdate({ date: 1 })), e);
  for (const bad of [undefined, "", "0", "abc", "-5"]) await cleanup(e.DB, bad, 1765260000);
  assert.equal(rows(e).length, 1);
});
