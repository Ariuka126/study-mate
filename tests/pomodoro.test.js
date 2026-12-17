/*
  tests/pomodoro.test.js — checks the focus timer rules.
  Run from the project folder:  node tests/pomodoro.test.js
*/
const fs = require("fs");
const vm = require("vm");
const path = require("path");
const assert = require("assert");

const window = {};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "js", "pomodoro.js"), "utf8"), { window, Math, Object, String });
const P = window.Pomodoro;
const settings = { focus: 25, shortBreak: 5, longBreak: 15 };
const MIN = 60000;
let passed = 0;
function test(name, fn) { fn(); passed++; console.log("ok  " + name); }

const t0 = 1766023200000;   // any fixed moment

test("a new timer shows 25:00 and is not running", () => {
  const s = P.fresh(settings);
  assert.strictEqual(P.clock(P.remaining(s, t0)), "25:00");
  assert.strictEqual(s.status, "idle");
});

test("time left comes from the end timestamp, so a locked screen doesn't matter", () => {
  let s = P.start(P.fresh(settings), t0);
  // Nothing runs for 10 minutes (phone locked). Then we simply ask again:
  assert.strictEqual(P.clock(P.remaining(s, t0 + 10 * MIN)), "15:00");
  assert.strictEqual(P.isFinished(s, t0 + 10 * MIN), false);
  assert.strictEqual(P.isFinished(s, t0 + 25 * MIN), true);
});

test("pause freezes the time, start carries on from there", () => {
  let s = P.start(P.fresh(settings), t0);
  s = P.pause(s, t0 + 5 * MIN);
  assert.strictEqual(P.clock(P.remaining(s, t0 + 60 * MIN)), "20:00", "paused time does not run");
  s = P.start(s, t0 + 60 * MIN);
  assert.strictEqual(P.clock(P.remaining(s, t0 + 61 * MIN)), "19:00");
});

test("finishing logs the real end time, even if noticed late", () => {
  let s = P.start(P.fresh(settings, { taskId: "hw1" }), t0);
  const r = P.finish(s, settings);
  assert.strictEqual(r.finished.endedAt, t0 + 25 * MIN);
  assert.strictEqual(r.finished.ms, 25 * MIN);
  assert.strictEqual(r.finished.taskId, "hw1");
  assert.strictEqual(r.state.phase, "short");
  assert.strictEqual(r.state.status, "idle");
});

test("every 4th focus session is followed by a long break", () => {
  let s = P.fresh(settings);
  const phases = [];
  for (let i = 0; i < 8; i++) { s = P.finish(P.start(s, t0), settings).state; phases.push(s.phase); }
  assert.deepStrictEqual(phases, ["short", "focus", "short", "focus", "short", "focus", "long", "focus"]);
});

test("reset reports how long you focused, so it can be logged", () => {
  let s = P.start(P.fresh(settings), t0);
  const r = P.reset(s, settings, t0 + 12 * MIN);
  assert.strictEqual(r.focusedMs, 12 * MIN);
  assert.strictEqual(P.clock(P.remaining(r.state, t0 + 99 * MIN)), "25:00");
});

test("custom lengths change a timer that hasn't started", () => {
  const s = P.applySettings(P.fresh(settings), { focus: 50, shortBreak: 10, longBreak: 20 });
  assert.strictEqual(P.clock(P.remaining(s, t0)), "50:00");
  const running = P.start(P.fresh(settings), t0);
  assert.strictEqual(P.applySettings(running, { focus: 50 }), running, "a running timer is left alone");
});

console.log("\n" + passed + " checks passed.");
