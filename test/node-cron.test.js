import test from "node:test";
import assert from "node:assert/strict";
import cron from "node-cron";

test("node-cron accepts the local scheduler expression", () => {
  assert.equal(cron.validate("*/30 * * * *"), true);
});

test("node-cron can create and stop an unscheduled task", () => {
  const task = cron.schedule("* * * * *", () => {}, { scheduled: false });
  assert.equal(typeof task.stop, "function");
  task.stop();
});
