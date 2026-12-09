// Proof that the recorder cannot post to Telegram.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import worker from "../src/index.js";
import { fakeD1, msgUpdate, req } from "./helpers.js";

test("source code never makes an outgoing request or names the Telegram API", () => {
  for (const f of readdirSync(new URL("../src/", import.meta.url))) {
    const src = readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8")
      .replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");   // ignore comments
    // The only "fetch" allowed is the worker's own incoming-request handler, `async fetch(request, env)`.
    assert.doesNotMatch(src, /(?<!async\s+)\bfetch\s*\(/, `${f} calls fetch()`);
    assert.doesNotMatch(src, /api\.telegram\.org/i, `${f} names the Telegram API`);
    assert.doesNotMatch(src, /sendMessage|BOT_TOKEN|XMLHttpRequest|WebSocket|connect\(/, `${f} could reach out`);
  }
});

test("wrangler config gives the worker no bot token", () => {
  const toml = readFileSync(new URL("../wrangler.toml", import.meta.url), "utf8").replace(/#.*$/gm, "");
  assert.doesNotMatch(toml, /TOKEN/i);
});

test("handling messages makes no network call, and the reply holds no Telegram method", async () => {
  const real = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls++; throw new Error("network call attempted"); };
  try {
    const e = { DB: fakeD1(), WEBHOOK_SECRET: "s3cret", ALLOWED_CHAT_IDS: "", RETENTION_DAYS: "365" };
    for (let i = 0; i < 20; i++) {
      const res = await worker.fetch(req(msgUpdate({ message_id: i, text: `/start @bot please reply ${i}` })), e);
      const body = await res.text();
      assert.equal(body, "ok");
      assert.doesNotMatch(body, /method/);
    }
    await worker.scheduled({}, e);
    assert.equal(calls, 0);
  } finally {
    globalThis.fetch = real;
  }
});
