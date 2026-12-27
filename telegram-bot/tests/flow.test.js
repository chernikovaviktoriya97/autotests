import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { EVENT, currentEvent } from "../src/event.js";
import {
  planCallback,
  planPollAnswer,
  planPrivateText,
  planSendPoll,
  planStart,
  rememberPoll,
} from "../src/flow.js";
import { buildReminderPlan } from "../src/reminders.js";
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
    assert.match(actions[0].text, /Детали встречи/);
    assert.doesNotMatch(actions[0].text, new RegExp(EVENT.date));
    assert.doesNotMatch(actions[0].text, /НАЗВАНИЕ_СОБЫТИЯ|ДАТА_ВСТРЕЧИ|МЕСТО_ВСТРЕЧИ/);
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

  it("sends meeting details and schedules reminders after Не знаю and Да", () => {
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
    assert.equal(store.getUser(7).confirmed, true);
    assert.equal(actions.length, 2);
    assert.match(actions[0].text, /Детали встречи/);
    assert.doesNotMatch(actions[0].text, /НАЗВАНИЕ_СОБЫТИЯ|ДАТА_ВСТРЕЧИ|МЕСТО_ВСТРЕЧИ/);
    assert.doesNotMatch(actions[0].text, /Вы точно придёте/);
    assert.equal(
      actions.some((action) => action.text === "Вы точно придёте?"),
      false,
    );
    assert.deepEqual(actions[1], {
      type: "scheduleReminders",
      userId: 7,
      chatId: 7,
    });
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

function privateText(store, text, chatId = 7, organizerChatId = "") {
  return planPrivateText({
    store,
    chatId,
    chatType: "private",
    text,
    organizerChatId,
  });
}

function saveMeeting(store, answers) {
  privateText(store, "новая встреча");
  for (const answer of answers) {
    privateText(store, answer);
  }
}

describe("event setup", () => {
  it("asks for date, time, place, details, and the vivid description one by one", () => {
    const store = createMemoryStore();
    startPrivate(store);

    const started = privateText(store, "новая встреча");
    assert.equal(started[0].text, "Напишите дату встречи, например 15.01.2027.");
    assert.doesNotMatch(started[0].text, /тестов|токен|сервер|перезапуск/i);

    assert.equal(
      privateText(store, "20.02.2027")[0].text,
      "Напишите время встречи по Минску, например 18:00.",
    );
    assert.equal(privateText(store, "19:30")[0].text, "Напишите место встречи.");
    assert.equal(privateText(store, "Кафе у парка")[0].text, "Напишите детали встречи.");
    assert.equal(
      privateText(store, "Возьмите удобную обувь")[0].text,
      "Напишите яркое описание встречи.",
    );

    const saved = privateText(store, "Вечер с тёплым светом и музыкой");
    assert.match(saved[0].text, /Встреча сохранена/);
    assert.match(saved[0].text, /20\.02\.2027/);
    assert.match(saved[0].text, /19:30/);
    assert.match(saved[0].text, /Кафе у парка/);
    assert.match(saved[0].text, /Возьмите удобную обувь/);
    assert.equal(store.getEvent().vividDescription, "Вечер с тёплым светом и музыкой");
    assert.equal(store.getEvent().eventDatetime, "2027-02-20T19:30:00");
    assert.equal(store.getEventSetup(), null);
  });

  it("starts the wizard from «Новая встреча.» with punctuation", () => {
    const store = createMemoryStore();
    startPrivate(store);

    const actions = privateText(store, "Новая встреча.");
    assert.equal(actions[0].text, "Напишите дату встречи, например 15.01.2027.");
    assert.equal(store.getEventSetup().step, "date");
  });

  it("starts the wizard from the exact phrase «новая встреча»", () => {
    const store = createMemoryStore();
    startPrivate(store);

    const actions = privateText(store, "«новая встреча»");
    assert.equal(actions[0].text, "Напишите дату встречи, например 15.01.2027.");
    assert.equal(store.getEventSetup().step, "date");
  });

  it("starts the wizard from unquoted новая встреча with a hidden trailing character", () => {
    const store = createMemoryStore();
    startPrivate(store);

    const actions = privateText(store, "новая встреча\u200b");
    assert.equal(actions[0].text, "Напишите дату встречи, например 15.01.2027.");
    assert.equal(store.getEventSetup().step, "date");
  });

  it("replies when private organizer text is not the two-word setup command", () => {
    const store = createMemoryStore();
    startPrivate(store);

    const actions = privateText(store, "привет");
    assert.equal(
      actions[0].text,
      "Я не поняла это сообщение. Чтобы задать встречу, напишите новая встреча.",
    );
    assert.equal(store.getEventSetup(), null);
  });

  it("starts the same setup from /event", () => {
    const store = createMemoryStore();
    startPrivate(store);

    const actions = privateText(store, "/event");
    assert.equal(actions[0].text, "Напишите дату встречи, например 15.01.2027.");
    assert.equal(store.getEventSetup().step, "date");
  });

  it("asks again when the date or time cannot be read", () => {
    const store = createMemoryStore();
    startPrivate(store);
    privateText(store, "новая встреча");

    assert.equal(
      privateText(store, "завтра")[0].text,
      "Не получилось прочитать дату. Напишите её так: 15.01.2027.",
    );
    privateText(store, "20.02.2027");
    assert.equal(
      privateText(store, "вечером")[0].text,
      "Не получилось прочитать время. Напишите его так: 18:00.",
    );
    assert.equal(store.getEventSetup().step, "time");
  });

  it("uses the saved meeting in later follow-ups and reminders", () => {
    const store = createMemoryStore();
    startPrivate(store);
    rememberPoll({ store, pollId: "p1", chatId: 7, messageId: 10 });
    saveMeeting(store, [
      "20.02.2027",
      "19:30",
      "Кафе у парка",
      "Возьмите удобную обувь",
      "Вечер с тёплым светом и музыкой",
    ]);

    const declined = planPollAnswer({
      store,
      pollId: "p1",
      userId: 7,
      optionIds: [1],
    });
    assert.match(declined.at(-1).text, /Вечер с тёплым светом и музыкой/);
    assert.match(declined.at(-1).text, /напишите @kris_d_moll/);

    planPollAnswer({ store, pollId: "p1", userId: 7, optionIds: [2] });
    const unknown = planPollAnswer({
      store,
      pollId: "p1",
      userId: 7,
      optionIds: [2],
    });
    assert.equal(unknown.at(-2).text, "Вечер с тёплым светом и музыкой");
    assert.equal(unknown.at(-1).text, "Вы придете на встречу?");

    planPollAnswer({ store, pollId: "p1", userId: 7, optionIds: [0] });
    const confirmed = planCallback({
      store,
      userId: 7,
      chatId: 7,
      data: "confirm_yes",
    });
    assert.match(confirmed[0].text, /20\.02\.2027/);
    assert.match(confirmed[0].text, /Кафе у парка/);
    assert.match(confirmed[0].text, /Возьмите удобную обувь/);

    const event = currentEvent(store);
    const plan = buildReminderPlan({
      reminderMode: "schedule",
      eventDatetime: event.eventDatetime,
      timezone: "Europe/Minsk",
      testDelaysSeconds: [20, 40],
      scheduleOffsetsMinutes: [120],
      event,
      now: new Date("2027-02-20T10:00:00.000Z"),
    });
    assert.match(plan[0].text, /20\.02\.2027/);
    assert.match(plan[0].text, /19:30/);
    assert.match(plan[0].text, /Кафе у парка/);
  });

  it("lets only the organizer chat set the meeting", () => {
    const store = createMemoryStore();
    startPrivate(store, 7, 7);

    const refused = privateText(store, "новая встреча", 8);
    assert.equal(refused[0].text, "Задать встречу может только организатор.");
    assert.equal(store.getEventSetup(), null);

    const allowed = privateText(store, "/event", 7);
    assert.equal(allowed[0].text, "Напишите дату встречи, например 15.01.2027.");
  });

  it("keeps vote-change buttons after event setup", () => {
    const store = createMemoryStore();
    const started = startPrivate(store);
    saveMeeting(store, [
      "20.02.2027",
      "19:30",
      "Кафе у парка",
      "Возьмите удобную обувь",
      "Вечер с тёплым светом и музыкой",
    ]);

    assert.deepEqual(
      started[1].replyMarkup.inline_keyboard[0].map((button) => button.callback_data),
      ["vote_yes", "vote_no", "vote_unknown"],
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
