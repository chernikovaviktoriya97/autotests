const SETUP_STEPS = ["date", "time", "place", "details", "vividDescription"];

export function isEventSetupCommand(text) {
  const normalized = String(text ?? "")
    .normalize("NFKC")
    .replace(/[\p{Cf}\p{Cc}]/gu, "")
    .replace(/[«»"'“”„‟]/gu, "")
    .trim()
    .toLowerCase()
    .replace(/[.!?…]+$/u, "")
    .replace(/\s+/g, " ")
    .trim();
  return (
    normalized === "новая встреча" ||
    normalized === "/event" ||
    normalized.startsWith("/event@") ||
    normalized.startsWith("/event ")
  );
}

export function nextSetupStep(step) {
  const index = SETUP_STEPS.indexOf(step);
  return SETUP_STEPS[index + 1] || null;
}

export function parseEventDate(raw) {
  const value = raw.trim();
  const dotted = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(value);
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  const match = dotted || iso;
  if (!match) {
    return null;
  }

  const year = Number(dotted ? match[3] : match[1]);
  const month = Number(match[2]);
  const day = Number(dotted ? match[1] : match[3]);
  const probe = new Date(Date.UTC(year, month - 1, day));

  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    return null;
  }

  return `${String(day).padStart(2, "0")}.${String(month).padStart(2, "0")}.${year}`;
}

export function parseEventTime(raw) {
  const match = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(raw.trim());
  if (!match) {
    return null;
  }

  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) {
    return null;
  }

  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

export function eventDatetimeFromParts(date, time) {
  const parsedDate = parseEventDate(date);
  const parsedTime = parseEventTime(time);
  if (!parsedDate || !parsedTime) {
    return null;
  }

  const [day, month, year] = parsedDate.split(".");
  return `${year}-${month}-${day}T${parsedTime}:00`;
}

function normalizeChatId(value) {
  return value === undefined || value === null || value === "" ? "" : String(value).trim();
}

export function isOrganizerChat({ chatId, userId, organizerChatId, store }) {
  const configured = normalizeChatId(organizerChatId);
  const saved = normalizeChatId(store.getOrganizerChatId());
  const allowed = configured || saved;
  if (!allowed) {
    return true;
  }
  return normalizeChatId(chatId) === allowed || normalizeChatId(userId) === allowed;
}

export function rememberOrganizerChat({ store, chatId, organizerChatId }) {
  if (organizerChatId) {
    store.saveOrganizerChatId(String(organizerChatId));
    return;
  }
  if (!store.getOrganizerChatId()) {
    store.saveOrganizerChatId(String(chatId));
  }
}
