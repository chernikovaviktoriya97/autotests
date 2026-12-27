/**
 * Placeholder event texts. Replace these values before a real meeting.
 * Keep the same keys so the bot messages stay in place.
 */
export const EVENT = {
  title: "НАЗВАНИЕ_СОБЫТИЯ",
  date: "ДАТА_ВСТРЕЧИ",
  time: "ВРЕМЯ_ВСТРЕЧИ",
  place: "МЕСТО_ВСТРЕЧИ",
  details: "ДЕТАЛИ_ВСТРЕЧИ",
  vividDescription: "ЯРКОЕ_ОПИСАНИЕ_СОБЫТИЯ",
  kristinaContact: "@kris_d_moll",
  timezone: "Europe/Minsk",
};

export const POLL_QUESTION = "Вы придёте?";
export const POLL_OPTIONS = ["Да", "Нет", "Не знаю"];

export function currentEvent(store) {
  return {
    ...EVENT,
    ...(store.getEvent() || {}),
    kristinaContact: EVENT.kristinaContact,
    timezone: EVENT.timezone,
  };
}

export function hasSavedMeeting(event) {
  return Boolean(
    event?.date &&
      event?.time &&
      event?.place &&
      event.date !== EVENT.date &&
      event.time !== EVENT.time &&
      event.place !== EVENT.place,
  );
}
