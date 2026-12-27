import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
  assertTokenPresent,
  loadRuntimeConfig,
  resolvePollTarget,
} from "../src/config.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

describe("config", () => {
  it("loads defaults without a token", () => {
    const config = loadRuntimeConfig({});
    assert.equal(config.token, "");
    assert.equal(config.pollChatId, "");
    assert.equal(config.organizerChatId, "");
    assert.equal(config.reminderMode, "test");
    assert.equal(config.timezone, "Europe/Minsk");
    assert.deepEqual(config.testDelaysSeconds, [20, 40]);
  });

  it("refuses to start without TELEGRAM_BOT_TOKEN", () => {
    const config = loadRuntimeConfig({});
    assert.throws(() => assertTokenPresent(config), /TELEGRAM_BOT_TOKEN is missing/);
  });

  it("keeps poll delivery in private chat when POLL_CHAT_ID is empty", () => {
    const target = resolvePollTarget({ pollChatId: "", privateChatId: 111 });
    assert.deepEqual(target, { chatId: 111, mode: "private" });
  });

  it("points poll delivery at a group chat id when configured", () => {
    const target = resolvePollTarget({ pollChatId: "-100123", privateChatId: 111 });
    assert.deepEqual(target, { chatId: "-100123", mode: "group" });
  });

  it("process exits when started without a token and does not call Telegram", () => {
    const env = { ...process.env, TELEGRAM_BOT_TOKEN: "" };
    const result = spawnSync(process.execPath, ["src/index.js"], {
      cwd: root,
      env,
      encoding: "utf8",
    });

    assert.equal(result.status, 1);
    assert.match(result.stderr, /TELEGRAM_BOT_TOKEN is missing/);
    assert.match(result.stderr, /provided privately/);
    assert.doesNotMatch(result.stderr, /api\.telegram\.org/);
  });
});
