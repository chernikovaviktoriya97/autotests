import { POLL_OPTIONS, POLL_QUESTION, currentEvent } from "./event.js";
import {
  eventDatetimeFromParts,
  isEventSetupCommand,
  isOrganizerChat,
  nextSetupStep,
  parseEventDate,
  parseEventTime,
  rememberOrganizerChat,
} from "./event-setup.js";
import {
  confirmAttendanceText,
  confirmKeyboard,
  declineFollowUpText,
  declinedAfterConfirmText,
  eventDetailsText,
  eventSetupAskText,
  eventSetupEmptyText,
  eventSetupForbiddenText,
  eventSetupInvalidDateText,
  eventSetupInvalidTimeText,
  eventSetupSavedText,
  groupWelcomeText,
  maybeComeText,
  maybeKeyboard,
  pollUnavailableText,
  privateChatReadyText,
  recordedVoteText,
  retractedVoteText,
  staleFollowUpText,
  unknownPrivateText,
  vividDescriptionText,
  voteKeyboard,
  welcomeText,
} from "./messages.js";
import { VOTE, voteFromOptionIds, voteLabel } from "./poll.js";
import { resolvePollTarget } from "./config.js";

function sendMessage(chatId, text, replyMarkup) {
  const action = { type: "sendMessage", chatId, text };
  if (replyMarkup) {
    action.replyMarkup = replyMarkup;
  }
  return action;
}

export function planStart({
  store,
  userId,
  chatId,
  chatType,
  pollChatId,
  botUsername,
  organizerChatId = "",
}) {
  const actions = [];
  store.upsertUser(userId, {
    privateChatId: chatType === "private" ? chatId : store.getUser(userId)?.privateChatId,
  });

  if (chatType !== "private") {
    return actions;
  }

  rememberOrganizerChat({ store, chatId, organizerChatId });

  const target = resolvePollTarget({ pollChatId, privateChatId: chatId });
  const user = store.getUser(userId);

  if (target.mode === "private") {
    actions.push(sendMessage(chatId, welcomeText()));
    actions.push({
      type: "sendPoll",
      chatId,
      question: POLL_QUESTION,
      options: POLL_OPTIONS,
      replyMarkup: voteKeyboard(),
    });
    return actions;
  }

  actions.push(
    sendMessage(
      chatId,
      privateChatReadyText(),
    ),
  );

  if (user?.latestVote && user.latestVote !== VOTE.RETRACTED) {
    actions.push(...planVoteFollowUp({ store, userId, vote: user.latestVote }));
  }

  if (botUsername) {
    actions.push(sendMessage(chatId, groupWelcomeText(botUsername)));
  }

  return actions;
}

export function planSendPoll({ store, chatId, chatType, pollChatId, botUsername }) {
  const target = resolvePollTarget({
    pollChatId,
    privateChatId: chatType === "private" ? chatId : "",
  });

  if (!target.chatId) {
    return [
      sendMessage(
        chatId,
        pollUnavailableText(),
      ),
    ];
  }

  const actions = [
    {
      type: "sendPoll",
      chatId: target.chatId,
      question: POLL_QUESTION,
      options: POLL_OPTIONS,
      replyMarkup: target.mode === "private" ? voteKeyboard() : undefined,
    },
  ];

  if (target.mode === "group") {
    actions.push(sendMessage(target.chatId, groupWelcomeText(botUsername)));
  }

  return actions;
}

export function planVoteFollowUp({ store, userId, vote }) {
  const user = store.getUser(userId);
  const chatId = user?.privateChatId;
  const event = currentEvent(store);

  if (!chatId) {
    return [];
  }

  if (vote === VOTE.RETRACTED) {
    store.upsertUser(userId, { latestVote: vote, confirmed: false });
    return [
      sendMessage(chatId, retractedVoteText()),
      { type: "cancelReminders", userId },
    ];
  }

  store.upsertUser(userId, { latestVote: vote, confirmed: false });

  const actions = [
    sendMessage(chatId, recordedVoteText(voteLabel(vote))),
    { type: "cancelReminders", userId },
  ];

  if (vote === VOTE.YES) {
    actions.push(sendMessage(chatId, confirmAttendanceText(), confirmKeyboard()));
    return actions;
  }

  if (vote === VOTE.NO) {
    actions.push(sendMessage(chatId, declineFollowUpText(event)));
    return actions;
  }

  actions.push(sendMessage(chatId, vividDescriptionText(event)));
  actions.push(sendMessage(chatId, maybeComeText(), maybeKeyboard()));
  return actions;
}

export function planPollAnswer({ store, pollId, userId, optionIds }) {
  const poll = store.getPoll(pollId);
  if (!poll) {
    return [];
  }

  const vote = voteFromOptionIds(optionIds);
  store.upsertUser(userId, { latestVote: vote });
  return planVoteFollowUp({ store, userId, vote });
}

function isCurrentFollowUp(latestVote, data) {
  if (data === "confirm_yes" || data === "confirm_no") {
    return latestVote === VOTE.YES;
  }
  if (data === "maybe_yes" || data === "maybe_no") {
    return latestVote === VOTE.UNKNOWN;
  }
  return false;
}

const VOTE_CALLBACKS = {
  vote_yes: VOTE.YES,
  vote_no: VOTE.NO,
  vote_unknown: VOTE.UNKNOWN,
};

export function planCallback({ store, userId, chatId, data }) {
  store.upsertUser(userId, { privateChatId: chatId });

  if (VOTE_CALLBACKS[data]) {
    return planVoteFollowUp({ store, userId, vote: VOTE_CALLBACKS[data] });
  }

  const latestVote = store.getUser(userId)?.latestVote;

  if (!isCurrentFollowUp(latestVote, data)) {
    return [sendMessage(chatId, staleFollowUpText())];
  }

  if (data === "maybe_yes") {
    store.upsertUser(userId, { confirmed: true, latestVote: VOTE.YES });
    return [
      sendMessage(chatId, eventDetailsText(currentEvent(store))),
      { type: "scheduleReminders", userId, chatId },
    ];
  }

  if (data === "maybe_no") {
    return planVoteFollowUp({ store, userId, vote: VOTE.NO });
  }

  if (data === "confirm_yes") {
    store.upsertUser(userId, { confirmed: true, latestVote: VOTE.YES });
    return [
      sendMessage(chatId, eventDetailsText(currentEvent(store))),
      { type: "scheduleReminders", userId, chatId },
    ];
  }

  if (data === "confirm_no") {
    store.upsertUser(userId, { confirmed: false });
    return [
      sendMessage(chatId, declinedAfterConfirmText(currentEvent(store))),
      { type: "cancelReminders", userId },
    ];
  }

  return [];
}

function startEventSetup(store, chatId) {
  store.saveEventSetup({
    chatId: String(chatId),
    step: "date",
    draft: {},
  });
  return [sendMessage(chatId, eventSetupAskText("date"))];
}

function applySetupAnswer(store, chatId, text) {
  const setup = store.getEventSetup();
  const step = setup.step;
  const draft = { ...(setup.draft || {}) };
  const value = text.trim();

  if (!value) {
    return [sendMessage(chatId, eventSetupEmptyText(step))];
  }

  if (step === "date") {
    const date = parseEventDate(value);
    if (!date) {
      return [sendMessage(chatId, eventSetupInvalidDateText())];
    }
    draft.date = date;
  } else if (step === "time") {
    const time = parseEventTime(value);
    if (!time) {
      return [sendMessage(chatId, eventSetupInvalidTimeText())];
    }
    draft.time = time;
  } else {
    draft[step] = value;
  }

  const following = nextSetupStep(step);
  if (following) {
    store.saveEventSetup({
      chatId: String(chatId),
      step: following,
      draft,
    });
    return [sendMessage(chatId, eventSetupAskText(following))];
  }

  const previous = currentEvent(store);
  const saved = {
    ...previous,
    date: draft.date,
    time: draft.time,
    place: draft.place,
    details: draft.details,
    vividDescription: draft.vividDescription,
    eventDatetime: eventDatetimeFromParts(draft.date, draft.time),
  };
  store.saveEvent(saved);
  store.saveEventSetup(null);
  return [sendMessage(chatId, eventSetupSavedText(saved))];
}

export function planPrivateText({
  store,
  chatId,
  chatType,
  text,
  userId,
  organizerChatId = "",
}) {
  if (chatType !== "private") {
    return [];
  }

  const setup = store.getEventSetup();
  const setupActive = setup && String(setup.chatId) === String(chatId);

  if (isEventSetupCommand(text)) {
    if (!isOrganizerChat({ chatId, userId, organizerChatId, store })) {
      return [sendMessage(chatId, eventSetupForbiddenText())];
    }
    rememberOrganizerChat({ store, chatId, organizerChatId });
    return startEventSetup(store, chatId);
  }

  if (!setupActive) {
    return [sendMessage(chatId, unknownPrivateText())];
  }

  if (!isOrganizerChat({ chatId, userId, organizerChatId, store })) {
    return [sendMessage(chatId, unknownPrivateText())];
  }

  return applySetupAnswer(store, chatId, text);
}

export function rememberPoll({ store, pollId, chatId, messageId }) {
  store.savePoll({ pollId, chatId, messageId });
}
