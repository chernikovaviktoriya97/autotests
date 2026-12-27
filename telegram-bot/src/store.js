import fs from "node:fs";
import path from "node:path";

function emptyState() {
  return {
    users: {},
    polls: {},
    reminders: [],
    updateOffset: 0,
  };
}

export function createMemoryStore(initial = emptyState()) {
  let state = structuredClone(initial);

  return {
    getState() {
      return state;
    },
    save() {},
    getUser(userId) {
      return state.users[String(userId)] || null;
    },
    upsertUser(userId, patch) {
      const key = String(userId);
      state.users[key] = {
        userId: Number(userId),
        privateChatId: null,
        latestVote: null,
        confirmed: false,
        ...(state.users[key] || {}),
        ...patch,
      };
      return state.users[key];
    },
    savePoll(poll) {
      state.polls[poll.pollId] = poll;
    },
    getPoll(pollId) {
      return state.polls[pollId] || null;
    },
    listPolls() {
      return Object.values(state.polls);
    },
    setReminders(reminders) {
      state.reminders = reminders;
    },
    getReminders() {
      return state.reminders;
    },
    setUpdateOffset(offset) {
      state.updateOffset = offset;
    },
    getUpdateOffset() {
      return state.updateOffset;
    },
  };
}

export function createFileStore(filePath) {
  const absolute = path.resolve(filePath);
  let initial = emptyState();

  if (fs.existsSync(absolute)) {
    initial = { ...emptyState(), ...JSON.parse(fs.readFileSync(absolute, "utf8")) };
  }

  const memory = createMemoryStore(initial);

  function persist() {
    fs.mkdirSync(path.dirname(absolute), { recursive: true });
    fs.writeFileSync(absolute, JSON.stringify(memory.getState(), null, 2));
  }

  return {
    ...memory,
    save: persist,
    upsertUser(userId, patch) {
      const user = memory.upsertUser(userId, patch);
      persist();
      return user;
    },
    savePoll(poll) {
      memory.savePoll(poll);
      persist();
    },
    setReminders(reminders) {
      memory.setReminders(reminders);
      persist();
    },
    setUpdateOffset(offset) {
      memory.setUpdateOffset(offset);
      persist();
    },
  };
}
