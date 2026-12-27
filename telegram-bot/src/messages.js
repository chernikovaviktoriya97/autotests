import { EVENT, hasSavedMeeting } from "./event.js";

function meeting(event = EVENT) {
  return event || EVENT;
}

export function welcomeText() {
  return [
    "Здравствуйте!",
    "Сейчас пришлю голосовалку: Да / Нет / Не знаю.",
    "Если захотите сменить ответ, нажмите Да / Нет / Не знаю под ней.",
    "Учитывается последний выбор.",
  ].join("\n");
}

export function voteKeyboard() {
  return {
    inline_keyboard: [
      [
        { text: "Да", callback_data: "vote_yes" },
        { text: "Нет", callback_data: "vote_no" },
        { text: "Не знаю", callback_data: "vote_unknown" },
      ],
    ],
  };
}

export function privateChatReadyText() {
  return [
    "Здравствуйте!",
    "Голосовалка будет в группе. После ответа я напишу вам сюда.",
  ].join("\n");
}

export function pollUnavailableText() {
  return "Сейчас не получилось отправить голосовалку. Напишите организатору, пожалуйста.";
}

export function groupWelcomeText(botUsername) {
  const link = botUsername
    ? `https://t.me/${botUsername}?start=from_group`
    : "откройте бота и нажмите Start";

  return [
    "Голосовалка открытая: будет видно, кто как ответил.",
    `Чтобы получить детали и напоминания, ${link}.`,
  ].join("\n");
}

export function recordedVoteText(label) {
  return `Ваш ответ: ${label}.`;
}

export function retractedVoteText() {
  return "Голос снят. Если захотите, проголосуйте ещё раз.";
}

export function staleFollowUpText() {
  return "Этот ответ уже неактуален: учитывается последний выбор в голосовалке.";
}

export function confirmAttendanceText() {
  return "Вы точно придёте?";
}

export function vividDescriptionText(event = EVENT) {
  return meeting(event).vividDescription;
}

export function maybeComeText() {
  return "Вы придете на встречу?";
}

export function declineFollowUpText(event = EVENT) {
  const current = meeting(event);
  return [
    current.vividDescription,
    "",
    `Если планы изменятся, напишите ${current.kristinaContact}.`,
  ].join("\n");
}

export function declinedAfterConfirmText(event = EVENT) {
  return [
    "Поняла, что вас не будет.",
    `Если планы изменятся, напишите ${meeting(event).kristinaContact}.`,
  ].join("\n");
}

export function eventDetailsText(event = EVENT) {
  const current = meeting(event);
  const heading =
    current.title && current.title !== EVENT.title
      ? `Детали встречи «${current.title}»:`
      : "Детали встречи:";
  const lines = [heading];

  if (hasSavedMeeting(current)) {
    lines.push(
      `Дата: ${current.date}`,
      `Время: ${current.time} (по Минску)`,
      `Место: ${current.place}`,
    );
    if (current.details && current.details !== EVENT.details) {
      lines.push(`Детали: ${current.details}`);
    }
  }

  lines.push("", "Напоминания придут в этот чат.");
  return lines.join("\n");
}

export function reminderText(whenLabel, event = EVENT) {
  const current = meeting(event);
  if (!hasSavedMeeting(current)) {
    return ["Напоминание о встрече.", whenLabel].join("\n");
  }

  const heading =
    current.title && current.title !== EVENT.title
      ? `Напоминание о встрече «${current.title}».`
      : "Напоминание о встрече.";

  return [
    heading,
    `Когда: ${current.date}, ${current.time} (по Минску).`,
    `Место: ${current.place}.`,
    whenLabel,
  ].join("\n");
}

export function eventSetupAskText(step) {
  const prompts = {
    date: "Напишите дату встречи, например 15.01.2027.",
    time: "Напишите время встречи по Минску, например 18:00.",
    place: "Напишите место встречи.",
    details: "Напишите детали встречи.",
    vividDescription: "Напишите яркое описание встречи.",
  };
  return prompts[step];
}

export function eventSetupInvalidDateText() {
  return "Не получилось прочитать дату. Напишите её так: 15.01.2027.";
}

export function eventSetupInvalidTimeText() {
  return "Не получилось прочитать время. Напишите его так: 18:00.";
}

export function eventSetupEmptyText(step) {
  return eventSetupAskText(step);
}

export function eventSetupSavedText(event) {
  return ["Встреча сохранена.", "", eventDetailsText(event)].join("\n");
}

export function eventSetupForbiddenText() {
  return "Задать встречу может только организатор.";
}

export function unknownPrivateText() {
  return "Я не поняла это сообщение. Чтобы задать встречу, напишите новая встреча.";
}

export function confirmKeyboard() {
  return {
    inline_keyboard: [
      [
        { text: "Да, точно приду", callback_data: "confirm_yes" },
        { text: "Нет, не смогу", callback_data: "confirm_no" },
      ],
    ],
  };
}

export function maybeKeyboard() {
  return {
    inline_keyboard: [
      [
        { text: "Да", callback_data: "maybe_yes" },
        { text: "Нет", callback_data: "maybe_no" },
      ],
    ],
  };
}
