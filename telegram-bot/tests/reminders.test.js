import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildReminderPlan, createReminderScheduler } from "../src/reminders.js";
import { createMemoryStore } from "../src/store.js";
import { zonedLocalToDate } from "../src/timezone.js";

describe("reminders", () => {
  it("builds short configurable test reminders from confirmation time", () => {
    const now = new Date("2026-12-27T12:00:00.000Z");
    const plan = buildReminderPlan({
      reminderMode: "test",
      eventDatetime: "2027-01-15T18:00:00",
      timezone: "Europe/Minsk",
      testDelaysSeconds: [20, 40],
      scheduleOffsetsMinutes: [1440, 120],
      now,
    });

    assert.equal(plan.length, 2);
    assert.equal(plan[0].sendAt.toISOString(), "2026-12-27T12:00:20.000Z");
    assert.equal(plan[1].sendAt.toISOString(), "2026-12-27T12:00:40.000Z");
    assert.match(plan[0].text, /Напоминание о встрече/);
    assert.match(plan[0].text, /Скоро встреча/);
    assert.doesNotMatch(plan[0].text, /Тестовое|после подтверждения/);
    assert.doesNotMatch(plan[0].text, /НАЗВАНИЕ_СОБЫТИЯ|ДАТА_ВСТРЕЧИ|ВРЕМЯ_ВСТРЕЧИ|МЕСТО_ВСТРЕЧИ/);
  });

  it("schedules meeting reminders in Europe/Minsk", () => {
    const eventAt = zonedLocalToDate("2027-01-15T18:00:00", "Europe/Minsk");
    assert.equal(eventAt.toISOString(), "2027-01-15T15:00:00.000Z");

    const now = new Date("2027-01-14T10:00:00.000Z");
    const plan = buildReminderPlan({
      reminderMode: "schedule",
      eventDatetime: "2027-01-15T18:00:00",
      timezone: "Europe/Minsk",
      testDelaysSeconds: [20, 40],
      scheduleOffsetsMinutes: [1440, 120],
      now,
    });

    assert.equal(plan.length, 2);
    assert.equal(plan[0].sendAt.toISOString(), "2027-01-14T15:00:00.000Z");
    assert.equal(plan[1].sendAt.toISOString(), "2027-01-15T13:00:00.000Z");
  });

  it("uses the saved meeting date, time, and place in reminder text", () => {
    const now = new Date("2026-12-27T12:00:00.000Z");
    const plan = buildReminderPlan({
      reminderMode: "test",
      eventDatetime: "2027-02-20T19:30:00",
      timezone: "Europe/Minsk",
      testDelaysSeconds: [20],
      scheduleOffsetsMinutes: [120],
      event: {
        title: "НАЗВАНИЕ_СОБЫТИЯ",
        date: "20.02.2027",
        time: "19:30",
        place: "Кафе у парка",
      },
      now,
    });

    assert.match(plan[0].text, /20\.02\.2027/);
    assert.match(plan[0].text, /19:30/);
    assert.match(plan[0].text, /Кафе у парка/);
    assert.doesNotMatch(plan[0].text, /НАЗВАНИЕ_СОБЫТИЯ/);
  });

  it("rebuilds a due reminder from the saved meeting instead of placeholder text", async () => {
    const store = createMemoryStore();
    store.saveEvent({
      title: "НАЗВАНИЕ_СОБЫТИЯ",
      date: "20.02.2027",
      time: "19:30",
      place: "Кафе у парка",
      details: "Возьмите удобную обувь",
      vividDescription: "Вечер с тёплым светом и музыкой",
    });
    store.setReminders([
      {
        id: "old-1",
        userId: 7,
        chatId: 7,
        sendAt: "2020-01-01T00:00:00.000Z",
        text: [
          "Напоминание о встрече «НАЗВАНИЕ_СОБЫТИЯ».",
          "Когда: ДАТА_ВСТРЕЧИ, ВРЕМЯ_ВСТРЕЧИ (по Минску).",
          "Место: МЕСТО_ВСТРЕЧИ.",
          "Скоро встреча.",
        ].join("\n"),
      },
    ]);

    const sent = [];
    const scheduler = createReminderScheduler({
      store,
      sendMessage: async (_chatId, text) => {
        sent.push(text);
      },
    });
    scheduler.restore();
    await new Promise((resolve) => setTimeout(resolve, 30));
    scheduler.stop();

    assert.equal(sent.length, 1);
    assert.match(sent[0], /20\.02\.2027/);
    assert.match(sent[0], /19:30/);
    assert.match(sent[0], /Кафе у парка/);
    assert.doesNotMatch(sent[0], /НАЗВАНИЕ_СОБЫТИЯ|ДАТА_ВСТРЕЧИ|МЕСТО_ВСТРЕЧИ/);
  });
});
