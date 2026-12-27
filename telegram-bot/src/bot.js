import { currentEvent } from "./event.js";
import { isEventSetupCommand } from "./event-setup.js";
import {
  planCallback,
  planPollAnswer,
  planPrivateText,
  planSendPoll,
  planStart,
  rememberPoll,
} from "./flow.js";
import { voteKeyboard } from "./messages.js";
import { buildReminderPlan, createReminderScheduler } from "./reminders.js";

function isBotCommand(text, command) {
  return (
    text === command ||
    text.startsWith(`${command} `) ||
    text.startsWith(`${command}@`)
  );
}

function privateChatType(chat) {
  return chat.type || (Number(chat.id) > 0 ? "private" : chat.type);
}

function logPrivateTextArrival(text, chatType) {
  if (chatType !== "private") {
    return;
  }
  const wordCount = String(text)
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  console.error(
    `Private text received. setupCommandMatched=${isEventSetupCommand(text)} textLength=${String(text).length} wordCount=${wordCount}`,
  );
}

export function createBot({ api, store, config, now = () => new Date() }) {
  let botUsername = "";

  const scheduler = createReminderScheduler({
    store,
    sendMessage: (chatId, text) => api.sendMessage(chatId, text),
    now,
  });

  async function runActions(actions) {
    for (const action of actions) {
      if (action.type === "sendMessage") {
        await api.sendMessage(action.chatId, action.text, action.replyMarkup);
      } else if (action.type === "sendPoll") {
        const message = await api.sendPoll(
          action.chatId,
          action.question,
          action.options,
          action.replyMarkup,
        );
        rememberPoll({
          store,
          pollId: message.poll.id,
          chatId: action.chatId,
          messageId: message.message_id,
        });
      } else if (action.type === "scheduleReminders") {
        const event = currentEvent(store);
        const plan = buildReminderPlan({
          reminderMode: config.reminderMode,
          eventDatetime: event.eventDatetime || config.eventDatetime,
          timezone: config.timezone,
          testDelaysSeconds: config.testDelaysSeconds,
          scheduleOffsetsMinutes: config.scheduleOffsetsMinutes,
          event,
          now: now(),
        });
        scheduler.scheduleForUser({
          userId: action.userId,
          chatId: action.chatId,
          plan,
        });
      } else if (action.type === "cancelReminders") {
        scheduler.cancelForUser(action.userId);
      }
    }
  }

  async function attachVoteButtonsToPrivatePolls() {
    const markup = voteKeyboard();
    for (const poll of store.listPolls()) {
      if (!poll?.chatId || !poll?.messageId || Number(poll.chatId) < 0) {
        continue;
      }
      try {
        await api.editMessageReplyMarkup(poll.chatId, poll.messageId, markup);
      } catch (error) {
        console.error("Could not attach vote buttons:", error.message);
      }
    }
  }

  async function handleUpdate(update) {
    if (update.message?.text) {
      const chat = update.message.chat;
      const userId = update.message.from.id;
      const text = update.message.text.trim();
      const chatType = privateChatType(chat);
      logPrivateTextArrival(text, chatType);

      if (isBotCommand(text, "/start")) {
        await runActions(
          planStart({
            store,
            userId,
            chatId: chat.id,
            chatType,
            pollChatId: config.pollChatId,
            botUsername,
            organizerChatId: config.organizerChatId,
          }),
        );
        return;
      }

      if (isBotCommand(text, "/poll")) {
        await runActions(
          planSendPoll({
            store,
            chatId: chat.id,
            chatType,
            pollChatId: config.pollChatId,
            botUsername,
          }),
        );
        return;
      }

      await runActions(
        planPrivateText({
          store,
          chatId: chat.id,
          chatType,
          text,
          userId,
          organizerChatId: config.organizerChatId,
        }),
      );
      return;
    }

    if (update.poll_answer) {
      const userId = update.poll_answer.user?.id;
      if (!userId) {
        return;
      }
      await runActions(
        planPollAnswer({
          store,
          pollId: update.poll_answer.poll_id,
          userId,
          optionIds: update.poll_answer.option_ids,
        }),
      );
      return;
    }

    if (update.callback_query) {
      const query = update.callback_query;
      await api.answerCallbackQuery(query.id);
      await runActions(
        planCallback({
          store,
          userId: query.from.id,
          chatId: query.message.chat.id,
          data: query.data,
        }),
      );
    }
  }

  return {
    scheduler,
    async start() {
      const me = await api.getMe();
      botUsername = me.username || "";
      scheduler.restore();
      await attachVoteButtonsToPrivatePolls();
    },
    handleUpdate,
    async pollOnce() {
      const updates = await api.getUpdates({
        offset: store.getUpdateOffset() || undefined,
      });
      for (const update of updates) {
        await handleUpdate(update);
        store.setUpdateOffset(update.update_id + 1);
      }
    },
  };
}
