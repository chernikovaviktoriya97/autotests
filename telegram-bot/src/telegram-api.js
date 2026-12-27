export function createTelegramApi({ token, fetchImpl = fetch }) {
  if (!token) {
    throw new Error("Telegram API client requires a token.");
  }

  async function call(method, body) {
    const response = await fetchImpl(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body ?? {}),
    });

    const payload = await response.json();
    if (!payload.ok) {
      throw new Error(`Telegram ${method} failed: ${payload.description || response.status}`);
    }
    return payload.result;
  }

  return {
    getMe() {
      return call("getMe");
    },
    getUpdates({ offset, timeout = 25 }) {
      return call("getUpdates", {
        offset,
        timeout,
        allowed_updates: ["message", "poll_answer", "callback_query"],
      });
    },
    sendMessage(chatId, text, replyMarkup) {
      const body = { chat_id: chatId, text };
      if (replyMarkup) {
        body.reply_markup = replyMarkup;
      }
      return call("sendMessage", body);
    },
    sendPoll(chatId, question, options, replyMarkup) {
      const body = {
        chat_id: chatId,
        question,
        options,
        is_anonymous: false,
        allows_multiple_answers: false,
        allows_revoting: true,
      };
      if (replyMarkup) {
        body.reply_markup = replyMarkup;
      }
      return call("sendPoll", body);
    },
    editMessageReplyMarkup(chatId, messageId, replyMarkup) {
      return call("editMessageReplyMarkup", {
        chat_id: chatId,
        message_id: messageId,
        reply_markup: replyMarkup,
      });
    },
    answerCallbackQuery(callbackQueryId) {
      return call("answerCallbackQuery", { callback_query_id: callbackQueryId });
    },
  };
}
