import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  confirmAttendanceText,
  declineFollowUpText,
  declinedAfterConfirmText,
  eventDetailsText,
  eventSetupAskText,
  eventSetupForbiddenText,
  eventSetupInvalidDateText,
  eventSetupInvalidTimeText,
  eventSetupSavedText,
  groupWelcomeText,
  maybeComeText,
  pollUnavailableText,
  privateChatReadyText,
  recordedVoteText,
  reminderText,
  retractedVoteText,
  staleFollowUpText,
  unknownPrivateText,
  vividDescriptionText,
  welcomeText,
} from "../src/messages.js";
import { EVENT } from "../src/event.js";

const OPERATOR_NOTES =
  /тестов|токен|TELEGRAM|POLL_CHAT_ID|сервер|перезапуск|запущен|замените этот текст|после подтверждения/i;

function userFacingTexts() {
  return [
    welcomeText(),
    privateChatReadyText(),
    pollUnavailableText(),
    groupWelcomeText("demo_bot"),
    groupWelcomeText(""),
    recordedVoteText("Да"),
    retractedVoteText(),
    staleFollowUpText(),
    confirmAttendanceText(),
    vividDescriptionText(),
    maybeComeText(),
    declineFollowUpText(),
    declinedAfterConfirmText(),
    eventDetailsText(),
    reminderText("Скоро встреча."),
    reminderText("До встречи около 120 мин."),
    eventSetupAskText("date"),
    eventSetupAskText("time"),
    eventSetupAskText("place"),
    eventSetupAskText("details"),
    eventSetupAskText("vividDescription"),
    eventSetupInvalidDateText(),
    eventSetupInvalidTimeText(),
    eventSetupSavedText(EVENT),
    eventSetupForbiddenText(),
    unknownPrivateText(),
  ];
}

describe("user-facing messages", () => {
  it("are written for the person and keep the meeting flows", () => {
    for (const text of userFacingTexts()) {
      assert.doesNotMatch(text, OPERATOR_NOTES);
    }

    assert.match(welcomeText(), /Да \/ Нет \/ Не знаю/);
    assert.equal(maybeComeText(), "Вы придете на встречу?");
    assert.match(declineFollowUpText(), /напишите @kris_d_moll/);
    assert.match(declinedAfterConfirmText(), /напишите @kris_d_moll/);
    assert.match(eventDetailsText(), /Напоминания придут в этот чат/);
    assert.doesNotMatch(reminderText("Скоро встреча."), /НАЗВАНИЕ_СОБЫТИЯ|ДАТА_ВСТРЕЧИ|МЕСТО_ВСТРЕЧИ/);
    assert.doesNotMatch(eventDetailsText(), /НАЗВАНИЕ_СОБЫТИЯ|ДАТА_ВСТРЕЧИ|МЕСТО_ВСТРЕЧИ/);
  });
});
