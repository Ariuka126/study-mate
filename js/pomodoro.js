/*
  pomodoro.js — the rules of the focus timer, with no screen code.

  THE BIG IDEA: we never count seconds one by one. When you press Start we
  write down the exact moment the session should END ("endAt", a timestamp).
  Whenever the screen needs the time left, we work it out:

      time left = endAt - now

  If your iPhone locks for 10 minutes, the page is frozen and no code runs,
  but endAt does not change. When you come back, "now" has moved on and the
  time left is correct straight away. A counter that ticks every second would
  have missed all those seconds and be wrong.

  A "state" is a small object describing the timer:
    phase        "focus", "short" (short break) or "long" (long break)
    status       "idle" (not started), "running" or "paused"
    endAt        the end moment in milliseconds (only while running)
    remainingMs  time left, kept while idle or paused
    phaseMs      how long this phase is in total
    round        how many focus sessions are finished in this cycle of 4
    taskId       the homework this focus session is for (or null)

  Every function returns a NEW state and leaves the old one alone.
  app.js saves the state through data.js, so it survives closing the app.
*/

(function () {
  "use strict";

  const MINUTE = 60000;
  const ROUNDS_BEFORE_LONG_BREAK = 4;

  function lengthOf(phase, settings) {
    const minutes = phase === "focus" ? settings.focus : phase === "short" ? settings.shortBreak : settings.longBreak;
    return Math.round(minutes * MINUTE);
  }

  function copy(state, changes) { return Object.assign({}, state, changes); }

  // A new timer, ready to start a focus session.
  function fresh(settings, keep) {
    const ms = lengthOf("focus", settings);
    return Object.assign({ phase: "focus", status: "idle", endAt: null, remainingMs: ms, phaseMs: ms, round: 0, taskId: null }, keep || {});
  }

  function start(state, now) {
    if (state.status === "running") return state;
    return copy(state, { status: "running", endAt: now + state.remainingMs });
  }

  function pause(state, now) {
    if (state.status !== "running") return state;
    return copy(state, { status: "paused", endAt: null, remainingMs: Math.max(0, state.endAt - now) });
  }

  // Milliseconds left right now.
  function remaining(state, now) {
    return state.status === "running" ? Math.max(0, state.endAt - now) : state.remainingMs;
  }

  function isFinished(state, now) {
    return state.status === "running" && now >= state.endAt;
  }

  // How much focus time has been done in the current phase so far.
  function focusedMs(state, now) {
    return state.phase === "focus" ? state.phaseMs - remaining(state, now) : 0;
  }

  // The phase that comes after this one, ready to start (not running).
  function nextPhase(state, settings) {
    let phase, round = state.round;
    if (state.phase === "focus") {
      round += 1;
      phase = round % ROUNDS_BEFORE_LONG_BREAK === 0 ? "long" : "short";
    } else {
      phase = "focus";
      if (state.phase === "long") round = 0;
    }
    const ms = lengthOf(phase, settings);
    return copy(state, { phase: phase, status: "idle", endAt: null, remainingMs: ms, phaseMs: ms, round: round });
  }

  // Call when isFinished() is true. Returns the next state, plus a record of
  // the finished session. "endedAt" is the moment it really ended, even if
  // the app only notices later (for example after the phone was locked).
  function finish(state, settings) {
    return {
      state: nextPhase(state, settings),
      finished: { phase: state.phase, ms: state.phaseMs, endedAt: state.endAt, taskId: state.taskId },
    };
  }

  // Reset: put this phase back to its full length. Returns how much focus
  // time had been done, so it can still be logged.
  function reset(state, settings, now) {
    const done = focusedMs(state, now);
    const ms = lengthOf(state.phase, settings);
    return {
      state: copy(state, { status: "idle", endAt: null, remainingMs: ms, phaseMs: ms }),
      focusedMs: done,
    };
  }

  // Skip to the next phase without logging (useful to skip a break).
  function skip(state, settings) { return nextPhase(state, settings); }

  // New lengths only change a timer that has not started yet.
  function applySettings(state, settings) {
    if (state.status !== "idle") return state;
    const ms = lengthOf(state.phase, settings);
    return copy(state, { remainingMs: ms, phaseMs: ms });
  }

  // 1500000 ms -> "25:00"
  function clock(ms) {
    const total = Math.ceil(ms / 1000);
    const m = Math.floor(total / 60);
    const s = total % 60;
    return String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
  }

  window.Pomodoro = {
    fresh: fresh, start: start, pause: pause, remaining: remaining, isFinished: isFinished,
    focusedMs: focusedMs, finish: finish, reset: reset, skip: skip, applySettings: applySettings,
    clock: clock, ROUNDS: ROUNDS_BEFORE_LONG_BREAK,
  };
})();
