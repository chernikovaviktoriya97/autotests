import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createBot } from "../src/bot.js";
import { createMemoryStore } from "../src/store.js";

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
});
