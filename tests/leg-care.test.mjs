import assert from "node:assert/strict";
import test from "node:test";
import { exerciseDurationMs, legBreakFor, normalizeFocus, routineFor } from "../src/exercises.ts";
import { careMessages, localDay, reviewDate } from "../src/legCare.ts";

test("the leg routine is optional and keeps a walking interval even in preview", () => {
  assert.equal(normalizeFocus("legs"), "legs");
  assert.equal(normalizeFocus("unknown"), "general");
  for (const seconds of [45, 60, 180, 600, 3600]) {
    const plan = legBreakFor(seconds * 1000);
    assert.deepEqual(plan.map((ex) => ex.move), ["ankle-pump", "heel-raise", "walk"]);
    const guided = exerciseDurationMs(plan[0]) + exerciseDurationMs(plan[1]);
    assert.ok(guided <= seconds * 1000 * 2 / 3);
  }
  assert.equal(routineFor("legs")[0].sets, 6);
  assert.deepEqual(legBreakFor(5000).map((ex) => ex.move), ["walk"]);
});

test("reviews use calendar months and respect month ends", () => {
  assert.equal(reviewDate("2023-08-31", 6), "2024-02-29");
  assert.equal(reviewDate("2024-02-29", 12), "2025-02-28");
  assert.equal(reviewDate("2026-07-11", 6), "2027-01-11");
  assert.equal(reviewDate("2026-02-29", 6), "");
  assert.equal(reviewDate("", 6), "");
  assert.equal(reviewDate("2026-07-11", 0), "");
});

test("a review stays due after a missed day, until the date is updated", () => {
  const review = { stockings: false, lastCheck: "2026-07-11", months: 6 };
  assert.deepEqual(careMessages(review, "2027-01-10"), []);
  assert.match(careMessages(review, "2027-01-11")[0], /复查/);
  assert.match(careMessages(review, "2027-01-13")[0], /复查/);
  assert.deepEqual(careMessages({ ...review, lastCheck: "2027-01-13" }, "2027-01-13"), []);
});

test("confirmation silences both reminders until the next local day", () => {
  const today = localDay(new Date(2026, 11, 31, 23, 59));
  const nextDay = localDay(new Date(2027, 0, 1, 0, 1));
  assert.equal(today, "2026-12-31");
  assert.equal(nextDay, "2027-01-01");
  const care = { stockings: true, lastCheck: "2025-12-31", months: 12, confirmed: today };
  assert.deepEqual(careMessages(care, today), []);
  assert.equal(careMessages(care, nextDay).length, 2);
  assert.match(careMessages({ ...care, months: 0 }, nextDay)[0], /弹力袜/);
});
