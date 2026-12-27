import { currentEvent } from "./event.js";
import { reminderText } from "./messages.js";
import { zonedLocalToDate } from "./timezone.js";

function whenLabelFromReminder(reminder) {
  if (reminder.whenLabel) {
    return reminder.whenLabel;
  }
  if (typeof reminder.text === "string" && reminder.text.includes("До встречи около")) {
    const match = reminder.text.match(/До встречи около \d+ мин\./);
    if (match) {
      return match[0];
    }
  }
  return "Скоро встреча.";
}

export function buildReminderPlan({
  reminderMode,
  eventDatetime,
  timezone,
  testDelaysSeconds,
  scheduleOffsetsMinutes,
  event,
  now = new Date(),
}) {
  if (reminderMode === "test") {
    return testDelaysSeconds.map((delaySeconds) => ({
      sendAt: new Date(now.getTime() + delaySeconds * 1000),
      whenLabel: "Скоро встреча.",
      text: reminderText("Скоро встреча.", event),
    }));
  }

  const eventAt = zonedLocalToDate(eventDatetime, timezone);

  return scheduleOffsetsMinutes
    .map((offsetMinutes) => {
      const sendAt = new Date(eventAt.getTime() - offsetMinutes * 60 * 1000);
      return {
        sendAt,
        whenLabel: `До встречи около ${offsetMinutes} мин.`,
        text: reminderText(`До встречи около ${offsetMinutes} мин.`, event),
      };
    })
    .filter((item) => item.sendAt.getTime() > now.getTime());
}

export function createReminderScheduler({ store, sendMessage, now = () => new Date() }) {
  const timers = new Map();

  function clearTimer(id) {
    const timer = timers.get(id);
    if (timer) {
      clearTimeout(timer);
      timers.delete(id);
    }
  }

  function persistWithout(predicate) {
    store.setReminders(store.getReminders().filter((item) => !predicate(item)));
  }

  async function fire(reminder) {
    clearTimer(reminder.id);
    persistWithout((item) => item.id === reminder.id);
    const text = reminderText(whenLabelFromReminder(reminder), currentEvent(store));
    await sendMessage(reminder.chatId, text);
  }

  function arm(reminder) {
    clearTimer(reminder.id);
    const delay = Math.max(0, new Date(reminder.sendAt).getTime() - now().getTime());
    const timer = setTimeout(() => {
      fire(reminder).catch((error) => {
        console.error("Reminder send failed:", error.message);
      });
    }, delay);
    timers.set(reminder.id, timer);
  }

  return {
    restore() {
      for (const reminder of store.getReminders()) {
        arm(reminder);
      }
    },
    scheduleForUser({ userId, chatId, plan }) {
      this.cancelForUser(userId);
      const reminders = plan.map((item, index) => ({
        id: `${userId}-${index}-${item.sendAt.toISOString()}`,
        userId: Number(userId),
        chatId,
        sendAt: item.sendAt.toISOString(),
        whenLabel: item.whenLabel,
        text: item.text,
      }));
      store.setReminders([...store.getReminders(), ...reminders]);
      for (const reminder of reminders) {
        arm(reminder);
      }
      return reminders;
    },
    cancelForUser(userId) {
      const remaining = [];
      for (const reminder of store.getReminders()) {
        if (Number(reminder.userId) === Number(userId)) {
          clearTimer(reminder.id);
        } else {
          remaining.push(reminder);
        }
      }
      store.setReminders(remaining);
    },
    stop() {
      for (const id of timers.keys()) {
        clearTimer(id);
      }
    },
  };
}
