import { reminderText } from "./messages.js";
import { formatInZone, zonedLocalToDate } from "./timezone.js";

export function buildReminderPlan({
  reminderMode,
  eventDatetime,
  timezone,
  testDelaysSeconds,
  scheduleOffsetsMinutes,
  now = new Date(),
}) {
  if (reminderMode === "test") {
    return testDelaysSeconds.map((delaySeconds) => ({
      sendAt: new Date(now.getTime() + delaySeconds * 1000),
      text: reminderText("test", `через ${delaySeconds} с после подтверждения`),
    }));
  }

  const eventAt = zonedLocalToDate(eventDatetime, timezone);

  return scheduleOffsetsMinutes
    .map((offsetMinutes) => {
      const sendAt = new Date(eventAt.getTime() - offsetMinutes * 60 * 1000);
      return {
        sendAt,
        text: reminderText(
          "schedule",
          `До встречи около ${offsetMinutes} мин. Сейчас ${formatInZone(now, timezone)}.`,
        ),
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
    await sendMessage(reminder.chatId, reminder.text);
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
