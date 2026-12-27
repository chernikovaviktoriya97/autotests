const DEFAULT_TIMEZONE = "Europe/Minsk";

function readOptional(env, name) {
  const value = env[name];
  if (value === undefined || value === null) {
    return "";
  }
  return String(value).trim();
}

function parseNumberList(raw, fallback) {
  if (!raw) {
    return fallback;
  }

  const values = raw
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => Number(part));

  if (values.length === 0 || values.some((value) => !Number.isFinite(value) || value < 0)) {
    throw new Error(`Invalid number list: ${raw}`);
  }

  return values;
}

export function loadRuntimeConfig(env = process.env) {
  const token = readOptional(env, "TELEGRAM_BOT_TOKEN");
  const pollChatId = readOptional(env, "POLL_CHAT_ID");
  const organizerChatId = readOptional(env, "ORGANIZER_CHAT_ID");
  const reminderMode = readOptional(env, "REMINDER_MODE") || "test";
  const eventDatetime = readOptional(env, "EVENT_DATETIME") || "2027-01-15T18:00:00";

  if (reminderMode !== "test" && reminderMode !== "schedule") {
    throw new Error('REMINDER_MODE must be "test" or "schedule".');
  }

  return {
    token,
    pollChatId,
    organizerChatId,
    reminderMode,
    eventDatetime,
    timezone: DEFAULT_TIMEZONE,
    testDelaysSeconds: parseNumberList(
      readOptional(env, "REMINDER_TEST_DELAYS_SECONDS"),
      [20, 40],
    ),
    scheduleOffsetsMinutes: parseNumberList(
      readOptional(env, "REMINDER_OFFSETS_MINUTES"),
      [1440, 120],
    ),
    dataFile: readOptional(env, "BOT_DATA_FILE") || "data/state.json",
  };
}

export function assertTokenPresent(config) {
  if (!config.token) {
    const error = new Error(
      "TELEGRAM_BOT_TOKEN is missing. The bot token is provided privately as an environment variable. Never paste it into chat, docs, or git.",
    );
    error.code = "MISSING_TOKEN";
    throw error;
  }
}

export function resolvePollTarget({ pollChatId, privateChatId }) {
  if (pollChatId) {
    return {
      chatId: pollChatId,
      mode: "group",
    };
  }

  return {
    chatId: privateChatId,
    mode: "private",
  };
}
