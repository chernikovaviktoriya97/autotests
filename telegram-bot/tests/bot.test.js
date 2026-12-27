import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { createBot } from "../src/bot.js";
import { createFileStore, createMemoryStore } from "../src/store.js";

function createFakeApi() {
  const sent = [];
  return {
    sent,
    async getMe() {
      return { username: "demo_bot" };
    },
    async sendMessage(chatId, text) {
      sent.push({ chatId, text });
      return { message_id: sent.length };
    },
    async sendPoll() {
      return { poll: { id: "p1" }, message_id: 10 };
    },
    async editMessageReplyMarkup() {},
    async answerCallbackQuery() {},
    async getUpdates() {
      return [];
    },
  };
}

function createTestBot(store = createMemoryStore()) {
  const api = createFakeApi();
  const bot = createBot({
    api,
    store,
    config: {
      pollChatId: "",
      organizerChatId: "",
      reminderMode: "test",
      eventDatetime: "2027-01-15T18:00:00",
      timezone: "Europe/Minsk",
      testDelaysSeconds: [20, 40],
      scheduleOffsetsMinutes: [1440, 120],
    },
  });
  return { api, bot, store };
}

describe("bot updates", () => {
  it("starts the event wizard when the organizer writes новая встреча", async () => {
    const { api, bot, store } = createTestBot();

    await bot.handleUpdate({
      message: {
        text: "/start",
        chat: { id: 7, type: "private" },
        from: { id: 7 },
      },
    });
    api.sent.length = 0;

    await bot.handleUpdate({
      message: {
        text: "новая встреча",
        chat: { id: 7, type: "private" },
        from: { id: 7 },
      },
    });

    assert.equal(api.sent.length, 1);
    assert.equal(api.sent[0].text, "Напишите дату встречи, например 15.01.2027.");
    assert.equal(store.getEventSetup().step, "date");
    assert.equal(
      api.sent.some((item) => /НАЗВАНИЕ_СОБЫТИЯ|ДАТА_ВСТРЕЧИ|Скоро встреча/.test(item.text)),
      false,
    );
    bot.scheduler.stop();
  });

  it("replies to unrecognized private text and logs that the setup command did not match", async () => {
    const { api, bot, store } = createTestBot();
    const logs = [];
    const originalError = console.error;
    console.error = (...args) => {
      logs.push(args.map(String).join(" "));
    };

    try {
      await bot.handleUpdate({
        message: {
          text: "/start",
          chat: { id: 7, type: "private" },
          from: { id: 7 },
        },
      });
      api.sent.length = 0;
      logs.length = 0;

      await bot.handleUpdate({
        message: {
          text: "просто текст",
          chat: { id: 7, type: "private" },
          from: { id: 7 },
        },
      });
    } finally {
      console.error = originalError;
    }

    assert.equal(api.sent.length, 1);
    assert.equal(
      api.sent[0].text,
      "Я не поняла это сообщение. Чтобы задать встречу, напишите новая встреча.",
    );
    assert.equal(store.getEventSetup(), null);
    assert.equal(
      logs.some((line) => line.includes("Private text received. setupCommandMatched=false")),
      true,
    );
    assert.equal(
      logs.some((line) => line.includes("просто текст")),
      false,
    );
    bot.scheduler.stop();
  });

  it("logs that the two-word Russian setup command matched", async () => {
    const { api, bot, store } = createTestBot();
    const logs = [];
    const originalError = console.error;
    console.error = (...args) => {
      logs.push(args.map(String).join(" "));
    };

    try {
      await bot.handleUpdate({
        message: {
          text: "/start",
          chat: { id: 7, type: "private" },
          from: { id: 7 },
        },
      });
      api.sent.length = 0;
      logs.length = 0;

      await bot.handleUpdate({
        message: {
          text: "новая встреча",
          chat: { id: 7, type: "private" },
          from: { id: 7 },
        },
      });
    } finally {
      console.error = originalError;
    }

    assert.equal(api.sent[0].text, "Напишите дату встречи, например 15.01.2027.");
    assert.equal(store.getEventSetup().step, "date");
    assert.equal(
      logs.some((line) =>
        line.includes("Private text received. setupCommandMatched=true") &&
        line.includes("wordCount=2"),
      ),
      true,
    );
    assert.equal(
      logs.some((line) => line.includes("новая встреча")),
      false,
    );
    bot.scheduler.stop();
  });

  it("starts the event wizard when private text is новая встреча with a hidden character", async () => {
    const { api, bot, store } = createTestBot();

    await bot.handleUpdate({
      message: {
        text: "/start",
        chat: { id: 7, type: "private" },
        from: { id: 7 },
      },
    });
    api.sent.length = 0;

    await bot.handleUpdate({
      message: {
        text: "новая встреча\u200b",
        chat: { id: 7, type: "private" },
        from: { id: 7 },
      },
    });

    assert.equal(api.sent.length, 1);
    assert.equal(api.sent[0].text, "Напишите дату встречи, например 15.01.2027.");
    assert.equal(store.getEventSetup().step, "date");
    bot.scheduler.stop();
  });

  it("starts the event wizard for the exact phrase «новая встреча»", async () => {
    const { api, bot, store } = createTestBot();

    await bot.handleUpdate({
      message: {
        text: "/start",
        chat: { id: 7, type: "private" },
        from: { id: 7 },
      },
    });
    api.sent.length = 0;

    await bot.handleUpdate({
      message: {
        text: "«новая встреча»",
        chat: { id: 7, type: "private" },
        from: { id: 7 },
      },
    });

    assert.equal(api.sent.length, 1);
    assert.equal(api.sent[0].text, "Напишите дату встречи, например 15.01.2027.");
    assert.equal(store.getEventSetup().step, "date");
    bot.scheduler.stop();
  });

  it("persists setup on disk when pollOnce consumes unquoted новая встреча", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bot-setup-"));
    const file = path.join(dir, "state.json");
    const store = createFileStore(file);
    store.setUpdateOffset(260187731);
    store.saveOrganizerChatId("111");

    const sent = [];
    let updates = [
      {
        update_id: 260187731,
        message: {
          message_id: 9,
          text: "новая встреча",
          chat: { id: 111, type: "private" },
          from: { id: 111 },
        },
      },
    ];
    const bot = createBot({
      api: {
        async getMe() {
          return { username: "demo_bot" };
        },
        async sendMessage(chatId, text) {
          sent.push({ chatId, text });
          return { message_id: sent.length };
        },
        async sendPoll() {
          return { poll: { id: "p1" }, message_id: 10 };
        },
        async editMessageReplyMarkup() {},
        async answerCallbackQuery() {},
        async getUpdates() {
          const batch = updates;
          updates = [];
          return batch;
        },
      },
      store,
      config: {
        pollChatId: "",
        organizerChatId: "",
        reminderMode: "test",
        eventDatetime: "2027-01-15T18:00:00",
        timezone: "Europe/Minsk",
        testDelaysSeconds: [20, 40],
        scheduleOffsetsMinutes: [1440, 120],
      },
    });

    await bot.pollOnce();
    const disk = JSON.parse(fs.readFileSync(file, "utf8"));
    assert.equal(disk.updateOffset, 260187732);
    assert.equal(disk.eventSetup.step, "date");
    assert.equal(disk.event, null);
    assert.equal(sent[0].text, "Напишите дату встречи, например 15.01.2027.");
    bot.scheduler.stop();
  });

  it("starts setup when pollOnce consumes private новая встреча with a hidden character", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bot-setup-zwsp-"));
    const file = path.join(dir, "state.json");
    const store = createFileStore(file);
    store.setUpdateOffset(260187731);
    store.saveOrganizerChatId("111");

    const sent = [];
    let updates = [
      {
        update_id: 260187731,
        message: {
          message_id: 9,
          text: "новая встреча\u200b",
          chat: { id: 111, type: "private" },
          from: { id: 111 },
        },
      },
    ];
    const bot = createBot({
      api: {
        async getMe() {
          return { username: "demo_bot" };
        },
        async sendMessage(chatId, text) {
          sent.push({ chatId, text });
          return { message_id: sent.length };
        },
        async sendPoll() {
          return { poll: { id: "p1" }, message_id: 10 };
        },
        async editMessageReplyMarkup() {},
        async answerCallbackQuery() {},
        async getUpdates() {
          const batch = updates;
          updates = [];
          return batch;
        },
      },
      store,
      config: {
        pollChatId: "",
        organizerChatId: "",
        reminderMode: "test",
        eventDatetime: "2027-01-15T18:00:00",
        timezone: "Europe/Minsk",
        testDelaysSeconds: [20, 40],
        scheduleOffsetsMinutes: [1440, 120],
      },
    });

    await bot.pollOnce();
    const disk = JSON.parse(fs.readFileSync(file, "utf8"));
    assert.equal(disk.updateOffset, 260187732);
    assert.equal(disk.eventSetup.step, "date");
    assert.equal(disk.event, null);
    assert.equal(sent[0].text, "Напишите дату встречи, например 15.01.2027.");
    bot.scheduler.stop();
  });

  it("keeps setup saved and does not advance offset when the date prompt send fails", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bot-setup-fail-"));
    const file = path.join(dir, "state.json");
    const store = createFileStore(file);
    store.setUpdateOffset(260187731);
    store.saveOrganizerChatId("111");

    let updates = [
      {
        update_id: 260187731,
        message: {
          message_id: 9,
          text: "новая встреча",
          chat: { id: 111, type: "private" },
          from: { id: 111 },
        },
      },
    ];
    const bot = createBot({
      api: {
        async getMe() {
          return { username: "demo_bot" };
        },
        async sendMessage() {
          throw new Error("send failed");
        },
        async sendPoll() {
          return { poll: { id: "p1" }, message_id: 10 };
        },
        async editMessageReplyMarkup() {},
        async answerCallbackQuery() {},
        async getUpdates() {
          const batch = updates;
          updates = [];
          return batch;
        },
      },
      store,
      config: {
        pollChatId: "",
        organizerChatId: "",
        reminderMode: "test",
        eventDatetime: "2027-01-15T18:00:00",
        timezone: "Europe/Minsk",
        testDelaysSeconds: [20, 40],
        scheduleOffsetsMinutes: [1440, 120],
      },
    });

    await assert.rejects(() => bot.pollOnce(), /send failed/);
    const disk = JSON.parse(fs.readFileSync(file, "utf8"));
    assert.equal(disk.updateOffset, 260187731);
    assert.equal(disk.eventSetup.step, "date");
    assert.equal(disk.event, null);
    bot.scheduler.stop();
  });
});
