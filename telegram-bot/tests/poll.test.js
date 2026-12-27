import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { VOTE, voteFromOptionIds, voteLabel } from "../src/poll.js";

describe("poll votes", () => {
  it("maps Да / Нет / Не знаю", () => {
    assert.equal(voteFromOptionIds([0]), VOTE.YES);
    assert.equal(voteFromOptionIds([1]), VOTE.NO);
    assert.equal(voteFromOptionIds([2]), VOTE.UNKNOWN);
    assert.equal(voteLabel(VOTE.YES), "Да");
    assert.equal(voteLabel(VOTE.NO), "Нет");
    assert.equal(voteLabel(VOTE.UNKNOWN), "Не знаю");
  });

  it("treats an empty option list as a retracted vote", () => {
    assert.equal(voteFromOptionIds([]), VOTE.RETRACTED);
  });
});
