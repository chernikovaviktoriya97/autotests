import { POLL_OPTIONS, POLL_QUESTION } from "./event.js";
import {
  confirmAttendanceText,
  confirmKeyboard,
  declineFollowUpText,
  declinedAfterConfirmText,
  eventDetailsText,
  groupWelcomeText,
  maybeComeText,
  maybeKeyboard,
  recordedVoteText,
  retractedVoteText,
  staleFollowUpText,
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

export function planStart({ store, userId, chatId, chatType, pollChatId, botUsername }) {
  const actions = [];
  store.upsertUser(userId, {
    privateChatId: chatType === "private" ? chatId : store.getUser(userId)?.privateChatId,
  });

  if (chatType !== "private") {
    return actions;
  }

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
      [
        "Здравствуйте! Личный чат с ботом открыт.",
        "Голосовалка будет в группе. После ответа вернитесь сюда, если бот ещё не написал.",
      ].join("\n"),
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
        "Для групповой отправки задайте POLL_CHAT_ID. Для личного теста оставьте его пустым и напишите боту в личку.",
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
    actions.push(sendMessage(chatId, declineFollowUpText()));
    return actions;
  }

  actions.push(sendMessage(chatId, vividDescriptionText()));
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
    return planVoteFollowUp({ store, userId, vote: VOTE.YES });
  }

  if (data === "maybe_no") {
    return planVoteFollowUp({ store, userId, vote: VOTE.NO });
  }

  if (data === "confirm_yes") {
    store.upsertUser(userId, { confirmed: true, latestVote: VOTE.YES });
    return [
      sendMessage(chatId, eventDetailsText()),
      { type: "scheduleReminders", userId, chatId },
    ];
  }

  if (data === "confirm_no") {
    store.upsertUser(userId, { confirmed: false });
    return [
      sendMessage(chatId, declinedAfterConfirmText()),
      { type: "cancelReminders", userId },
    ];
  }

  return [];
}

export function rememberPoll({ store, pollId, chatId, messageId }) {
  store.savePoll({ pollId, chatId, messageId });
}
