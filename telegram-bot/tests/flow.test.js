import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { EVENT } from "../src/event.js";
import {
  planCallback,
  planPollAnswer,
  planSendPoll,
  planStart,
  rememberPoll,
} from "../src/flow.js";
import { VOTE } from "../src/poll.js";
import { createMemoryStore } from "../src/store.js";

function startPrivate(store, userId = 7, chatId = 7) {
  return planStart({
    store,
    userId,
    chatId,
    chatType: "private",
    pollChatId: "",
    botUsername: "demo_bot",
  });
}

describe("private chat flow", () => {
  it("after /start sends a welcome and a poll to the private chat", () => {
    const store = createMemoryStore();
    const actions = startPrivate(store);

    assert.equal(actions[0].type, "sendMessage");
    assert.equal(actions[0].chatId, 7);
    assert.doesNotMatch(actions[0].text, /тестовый|токен|сервер|перезапуск/i);
    assert.equal(actions[1].type, "sendPoll");
    assert.equal(actions[1].chatId, 7);
    assert.deepEqual(actions[1].options, ["Да", "Нет", "Не знаю"]);
    assert.deepEqual(
      actions[1].replyMarkup.inline_keyboard[0].map((button) => button.callback_data),
      ["vote_yes", "vote_no", "vote_unknown"],
    );
    assert.equal(store.getUser(7).privateChatId, 7);
  });

  it("records the latest vote and asks Да voters to confirm attendance", () => {
    const store = createMemoryStore();
    startPrivate(store);
    rememberPoll({ store, pollId: "p1", chatId: 7, messageId: 10 });

    planPollAnswer({ store, pollId: "p1", userId: 7, optionIds: [2] });
    const actions = planPollAnswer({
      store,
      pollId: "p1",
      userId: 7,
      optionIds: [0],
    });

    assert.equal(store.getUser(7).latestVote, VOTE.YES);
    assert.equal(store.getUser(7).confirmed, false);
    assert.match(actions[0].text, /Ваш ответ: Да/);
    assert.equal(actions.at(-1).text, "Вы точно придёте?");
    assert.equal(actions.at(-1).replyMarkup.inline_keyboard[0][0].callback_data, "confirm_yes");
  });

  it("sends event details and schedules reminders after Да confirmation", () => {
    const store = createMemoryStore();
    startPrivate(store);
    rememberPoll({ store, pollId: "p1", chatId: 7, messageId: 10 });
    planPollAnswer({ store, pollId: "p1", userId: 7, optionIds: [0] });

    const actions = planCallback({
      store,
      userId: 7,
      chatId: 7,
      data: "confirm_yes",
    });

    assert.equal(store.getUser(7).confirmed, true);
    assert.match(actions[0].text, new RegExp(EVENT.date));
    assert.match(actions[0].text, new RegExp(EVENT.place));
    assert.match(actions[0].text, /по Минску/);
    assert.doesNotMatch(actions[0].text, /запущен/);
    assert.deepEqual(actions[1], {
      type: "scheduleReminders",
      userId: 7,
      chatId: 7,
    });
  });

  it("sends the vivid description and Kristina contact after Нет", () => {
    const store = createMemoryStore();
    startPrivate(store);
    rememberPoll({ store, pollId: "p1", chatId: 7, messageId: 10 });

    const actions = planPollAnswer({
      store,
      pollId: "p1",
      userId: 7,
      optionIds: [1],
    });

    const last = actions.at(-1).text;
    assert.match(last, new RegExp(EVENT.vividDescription));
    assert.match(last, /напишите @kris_d_moll/);
    assert.match(last, new RegExp(EVENT.kristinaContact));
    assert.equal(
      actions.some((action) => action.type === "scheduleReminders"),
      false,
    );
  });

  it("sends the vivid description, then asks Не знаю voters whether they will come", () => {
    const store = createMemoryStore();
    startPrivate(store);
    rememberPoll({ store, pollId: "p1", chatId: 7, messageId: 10 });

    const actions = planPollAnswer({
      store,
      pollId: "p1",
      userId: 7,
      optionIds: [2],
    });

    assert.equal(store.getUser(7).latestVote, VOTE.UNKNOWN);
    assert.equal(actions.at(-2).text, EVENT.vividDescription);
    assert.equal(actions.at(-1).text, "Вы придете на встречу?");
    assert.deepEqual(
      actions.at(-1).replyMarkup.inline_keyboard[0].map((button) => button.text),
      ["Да", "Нет"],
    );
    assert.equal(actions.at(-1).replyMarkup.inline_keyboard[0][0].callback_data, "maybe_yes");
    assert.equal(actions.at(-1).replyMarkup.inline_keyboard[0][1].callback_data, "maybe_no");
  });

  it("continues the existing Да path after Не знаю and Да", () => {
    const store = createMemoryStore();
    startPrivate(store);
    rememberPoll({ store, pollId: "p1", chatId: 7, messageId: 10 });
    planPollAnswer({ store, pollId: "p1", userId: 7, optionIds: [2] });

    const actions = planCallback({
      store,
      userId: 7,
      chatId: 7,
      data: "maybe_yes",
    });

    assert.equal(store.getUser(7).latestVote, VOTE.YES);
    assert.equal(store.getUser(7).confirmed, false);
    assert.match(actions[0].text, /Ваш ответ: Да/);
    assert.equal(actions.at(-1).text, "Вы точно придёте?");
    assert.equal(actions.at(-1).replyMarkup.inline_keyboard[0][0].callback_data, "confirm_yes");
  });

  it("continues the existing Нет path after Не знаю and Нет", () => {
    const store = createMemoryStore();
    startPrivate(store);
    rememberPoll({ store, pollId: "p1", chatId: 7, messageId: 10 });
    planPollAnswer({ store, pollId: "p1", userId: 7, optionIds: [2] });

    const actions = planCallback({
      store,
      userId: 7,
      chatId: 7,
      data: "maybe_no",
    });

    assert.equal(store.getUser(7).latestVote, VOTE.NO);
    assert.equal(store.getUser(7).confirmed, false);
    const last = actions.at(-1).text;
    assert.match(last, new RegExp(EVENT.vividDescription));
    assert.match(last, /напишите @kris_d_moll/);
    assert.equal(
      actions.some((action) => action.type === "scheduleReminders"),
      false,
    );
  });
});

describe("revote", () => {
  it("runs the Нет branch after changing the answer from Да", () => {
    const store = createMemoryStore();
    startPrivate(store);
    rememberPoll({ store, pollId: "p1", chatId: 7, messageId: 10 });

    planPollAnswer({ store, pollId: "p1", userId: 7, optionIds: [0] });
    planCallback({ store, userId: 7, chatId: 7, data: "confirm_yes" });

    const actions = planPollAnswer({
      store,
      pollId: "p1",
      userId: 7,
      optionIds: [1],
    });

    assert.equal(store.getUser(7).latestVote, VOTE.NO);
    assert.equal(store.getUser(7).confirmed, false);
    assert.equal(
      actions.some((action) => action.type === "cancelReminders"),
      true,
    );
    const last = actions.at(-1).text;
    assert.match(last, new RegExp(EVENT.vividDescription));
    assert.match(last, /напишите @kris_d_moll/);
    assert.match(last, new RegExp(EVENT.kristinaContact));
  });

  it("runs the Не знаю branch after changing the answer from Нет", () => {
    const store = createMemoryStore();
    startPrivate(store);
    rememberPoll({ store, pollId: "p1", chatId: 7, messageId: 10 });

    planPollAnswer({ store, pollId: "p1", userId: 7, optionIds: [1] });
    const actions = planPollAnswer({
      store,
      pollId: "p1",
      userId: 7,
      optionIds: [2],
    });

    assert.equal(store.getUser(7).latestVote, VOTE.UNKNOWN);
    assert.equal(actions.at(-2).text, EVENT.vividDescription);
    assert.equal(actions.at(-1).text, "Вы придете на встречу?");
    assert.deepEqual(
      actions.at(-1).replyMarkup.inline_keyboard[0].map((button) => button.text),
      ["Да", "Нет"],
    );
    assert.equal(actions.at(-1).replyMarkup.inline_keyboard[0][0].callback_data, "maybe_yes");
  });

  it("ignores a previous Не знаю Да button after the vote changed to Нет", () => {
    const store = createMemoryStore();
    startPrivate(store);
    rememberPoll({ store, pollId: "p1", chatId: 7, messageId: 10 });

    planPollAnswer({ store, pollId: "p1", userId: 7, optionIds: [2] });
    planPollAnswer({ store, pollId: "p1", userId: 7, optionIds: [1] });

    const actions = planCallback({
      store,
      userId: 7,
      chatId: 7,
      data: "maybe_yes",
    });

    assert.equal(store.getUser(7).latestVote, VOTE.NO);
    assert.equal(store.getUser(7).confirmed, false);
    assert.equal(actions.length, 1);
    assert.match(actions[0].text, /неактуален/);
    assert.equal(
      actions.some((action) => action.type === "scheduleReminders"),
      false,
    );
  });

  it("runs the existing Нет branch when the vote button changes Да to Нет", () => {
    const store = createMemoryStore();
    startPrivate(store);
    rememberPoll({ store, pollId: "p1", chatId: 7, messageId: 10 });
    planPollAnswer({ store, pollId: "p1", userId: 7, optionIds: [0] });

    const actions = planCallback({
      store,
      userId: 7,
      chatId: 7,
      data: "vote_no",
    });

    assert.equal(store.getUser(7).latestVote, VOTE.NO);
    assert.equal(store.getUser(7).confirmed, false);
    const last = actions.at(-1).text;
    assert.match(last, new RegExp(EVENT.vividDescription));
    assert.match(last, /напишите @kris_d_moll/);
  });

  it("ignores a previous Да confirmation after the vote changed to Нет", () => {
    const store = createMemoryStore();
    startPrivate(store);
    rememberPoll({ store, pollId: "p1", chatId: 7, messageId: 10 });

    planPollAnswer({ store, pollId: "p1", userId: 7, optionIds: [0] });
    planPollAnswer({ store, pollId: "p1", userId: 7, optionIds: [1] });

    const actions = planCallback({
      store,
      userId: 7,
      chatId: 7,
      data: "confirm_yes",
    });

    assert.equal(store.getUser(7).latestVote, VOTE.NO);
    assert.equal(store.getUser(7).confirmed, false);
    assert.equal(actions.length, 1);
    assert.match(actions[0].text, /неактуален/);
    assert.equal(
      actions.some((action) => action.type === "scheduleReminders"),
      false,
    );
  });
});

describe("group switch", () => {
  it("sends the poll to POLL_CHAT_ID instead of the private chat", () => {
    const store = createMemoryStore();
    const actions = planSendPoll({
      store,
      chatId: 7,
      chatType: "private",
      pollChatId: "-100555",
      botUsername: "demo_bot",
    });

    assert.equal(actions[0].type, "sendPoll");
    assert.equal(actions[0].chatId, "-100555");
    assert.equal(actions[1].type, "sendMessage");
    assert.match(actions[1].text, /откройте бота|https:\/\/t\.me\/demo_bot/);
  });

  it("does not send a private follow-up until the voter has opened the bot", () => {
    const store = createMemoryStore();
    rememberPoll({ store, pollId: "g1", chatId: -100555, messageId: 3 });

    const actions = planPollAnswer({
      store,
      pollId: "g1",
      userId: 99,
      optionIds: [0],
    });

    assert.equal(store.getUser(99).latestVote, VOTE.YES);
    assert.deepEqual(actions, []);
  });
});
