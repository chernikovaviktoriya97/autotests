import { EVENT } from "./event.js";

export function welcomeText() {
  return [
    "Здравствуйте! Это тестовый бот для встречи.",
    "Сейчас пришлю открытую голосовалку: Да / Нет / Не знаю.",
    "Если голосовалка не даёт сменить ответ, нажмите Да / Нет / Не знаю под ней.",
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
  return `Записала ваш ответ: ${label}.`;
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

export function maybeComeText() {
  return [
    "Получится ли прийти?",
    "",
    EVENT.vividDescription,
  ].join("\n");
}

export function declineFollowUpText() {
  return [
    EVENT.vividDescription,
    "",
    `Если планы изменятся, напишите Кристине: ${EVENT.kristinaContact}.`,
  ].join("\n");
}

export function declinedAfterConfirmText() {
  return [
    "Поняла, что вас не будет.",
    `Если планы изменятся, напишите Кристине: ${EVENT.kristinaContact}.`,
  ].join("\n");
}

export function eventDetailsText() {
  return [
    `Детали встречи «${EVENT.title}»:`,
    `Дата: ${EVENT.date}`,
    `Время: ${EVENT.time} (${EVENT.timezone})`,
    `Место: ${EVENT.place}`,
    `Детали: ${EVENT.details}`,
    "",
    "Напоминания придут в этот чат. Бот должен быть запущен в нужное время.",
  ].join("\n");
}

export function reminderText(kind, whenLabel) {
  if (kind === "test") {
    return [
      `Тестовое напоминание (${whenLabel}).`,
      `Встреча «${EVENT.title}»: ${EVENT.date}, ${EVENT.time}, ${EVENT.place}.`,
    ].join("\n");
  }

  return [
    `Напоминание о встрече «${EVENT.title}».`,
    `Когда: ${EVENT.date}, ${EVENT.time} (${EVENT.timezone}).`,
    `Место: ${EVENT.place}.`,
    whenLabel,
  ].join("\n");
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
        { text: "Да, приду", callback_data: "maybe_yes" },
        { text: "Нет, не получится", callback_data: "maybe_no" },
      ],
    ],
  };
}
