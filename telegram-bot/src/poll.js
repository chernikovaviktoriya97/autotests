import { POLL_OPTIONS } from "./event.js";

export const VOTE = {
  YES: "yes",
  NO: "no",
  UNKNOWN: "unknown",
  RETRACTED: "retracted",
};

const OPTION_TO_VOTE = {
  0: VOTE.YES,
  1: VOTE.NO,
  2: VOTE.UNKNOWN,
};

export function voteFromOptionIds(optionIds) {
  if (!Array.isArray(optionIds) || optionIds.length === 0) {
    return VOTE.RETRACTED;
  }

  const vote = OPTION_TO_VOTE[optionIds[0]];
  if (!vote) {
    throw new Error(
      `Unknown poll option id ${optionIds[0]}. Expected 0 (${POLL_OPTIONS[0]}), 1 (${POLL_OPTIONS[1]}), or 2 (${POLL_OPTIONS[2]}).`,
    );
  }

  return vote;
}

export function voteLabel(vote) {
  if (vote === VOTE.YES) return POLL_OPTIONS[0];
  if (vote === VOTE.NO) return POLL_OPTIONS[1];
  if (vote === VOTE.UNKNOWN) return POLL_OPTIONS[2];
  if (vote === VOTE.RETRACTED) return "голос снят";
  return vote;
}
