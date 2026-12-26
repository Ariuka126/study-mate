/*
  plan.js — your long plan (for example a scholarship plan): steps that take
  weeks or months, shown as bars on a timeline.

  The plan is pasted in as text, so it lives only on your device and never in
  the app's code. Each line is one of these:

    # 2. CSCA exam                                   a new part of the plan
    2026-12-14 > 2027-06-30 | CSCA prep | a note     a step with start and end
    ! 2027-01-05 | CSCA registration closes          a date to count down to

  Add "(estimate)" to a step whose dates are not certain, and "(done)" to one
  that is finished. Pasting the same plan again updates it, without doubles.
*/

(function () {
  "use strict";

  const UI = window.StudyUI, P = window.Planner;
  const esc = UI ? UI.esc : null;

  const DAY = "(\\d{4}-\\d{2}-\\d{2})";
  const STEP = new RegExp("^" + DAY + "\\s*>\\s*" + DAY + "\\s*\\|\\s*([^|]+?)\\s*(?:\\|\\s*(.*))?$");
  const DATE = new RegExp("^!\\s*" + DAY + "\\s*\\|\\s*(.+)$");

  function realDay(s) { return P.iso(P.parse(s)) === s; }

  // Answers { steps, dates, bad }. bad: the numbers of lines it could not read.
  function parse(text) {
    const out = { steps: [], dates: [], bad: [] };
    let phase = "";
    text.split(/\r?\n/).forEach(function (raw, i) {
      const line = raw.trim();
      let m;
      if (!line || /^```/.test(line)) return;
      if (line[0] === "#") { phase = line.replace(/^#+\s*/, ""); return; }
      if ((m = DATE.exec(line)) && realDay(m[1])) { out.dates.push({ date: m[1], name: m[2].trim() }); return; }
      m = STEP.exec(line);
      if (!m || !realDay(m[1]) || !realDay(m[2]) || m[2] < m[1]) { out.bad.push(i + 1); return; }
      const flags = /\s*\((estimate|done)\)/gi;
      out.steps.push({
        phase: phase, start: m[1], end: m[2], name: m[3].replace(flags, "").trim(), note: (m[4] || "").trim(),
        estimate: /\(estimate\)/i.test(m[3]), done: /\(done\)/i.test(m[3]),
      });
    });
    return out;
  }

  window.StudyPlan = { parse: parse };
  if (!UI) return;                       // the tests only need parse()

  // ---- The screen ------------------------------------------------------------
  const M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function short(day, withYear) { const x = P.parse(day); return x.getDate() + " " + M[x.getMonth()] + (withYear ? " " + x.getFullYear() : ""); }

  function when(s, today) {
    if (s.done) return "Done";
    if (s.end < today) return "Was due " + short(s.end, true);
    if (s.start <= today) { const n = P.daysBetween(today, s.end); return n === 0 ? "Last day today" : n < 60 ? UI.plural(n, "day") + " left" : "Until " + short(s.end, true); }
    const n = P.daysBetween(today, s.start);
    return n < 60 ? "Starts in " + UI.plural(n, "day") : "Starts " + short(s.start, true);
  }

  UI.screens.plan = function () {
    const d = UI.data(), app = UI.app, today = P.clock(new Date()).day;
    const steps = d.plan;
    const head = '<header class="view-head has-action"><h1 class="view-title">Plan</h1><p class="view-sub">The big steps, and what to work on now.</p><button class="head-btn" type="button" id="paste">Paste</button></header>';

    if (!steps.length) {
      app.innerHTML = '<div class="view">' + head + '<div class="empty"><p class="empty-lead">No plan yet.</p><p>Ask Claude for your plan as text, copy it, then tap <b>Paste</b>.</p></div></div>';
      document.getElementById("paste").addEventListener("click", openPaste);
      return;
    }

    const first = steps.reduce(function (a, s) { return s.start < a ? s.start : a; }, steps[0].start);
    const last = steps.reduce(function (a, s) { return s.end > a ? s.end : a; }, steps[0].end);
    const total = Math.max(1, P.daysBetween(first, last));
    function at(day) { return Math.max(0, Math.min(100, P.daysBetween(first, day) / total * 100)); }
    const nowLine = today >= first && today <= last ? '<i class="bar-now" style="left:' + at(today).toFixed(1) + '%"></i>' : "";

    function row(s) {
      const left = at(s.start), width = Math.max(1.5, at(s.end) - left);
      const state = s.done ? "is-done" : s.start <= today ? (s.end < today ? "is-late" : "is-now") : "";
      return '<li class="step ' + state + '"><button type="button" class="check" role="checkbox" aria-checked="' + s.done + '" data-step="' + esc(s.id) + '" aria-label="Done: ' + esc(s.name) + '" style="--c:var(--ember)"><span class="check-coin"><span class="check-front"></span><span class="check-back">' + UI.tickSvg + "</span></span></button>" +
        '<div class="step-body"><p class="step-name">' + esc(s.name) + '</p><p class="step-when"><b>' + esc(when(s, today)) + "</b> " + short(s.start, true) + " to " + short(s.end, true) + (s.estimate ? ", estimate" : "") + "</p>" +
        '<div class="bar" aria-hidden="true"><span style="left:' + Math.min(left, 98.5).toFixed(1) + "%;width:" + Math.min(width, 100 - Math.min(left, 98.5)).toFixed(1) + '%"></span>' + nowLine + "</div>" +
        (s.note ? '<p class="step-note">' + esc(s.note) + "</p>" : "") + "</div></li>";
    }

    const now = steps.filter(function (s) { return !s.done && s.start <= today; }).sort(function (a, b) { return a.end < b.end ? -1 : 1; });
    const phases = [];
    steps.forEach(function (s) { if (phases.indexOf(s.phase) < 0) phases.push(s.phase); });

    app.innerHTML = '<div class="view">' + head +
      '<h2 class="section-title">Now<span class="count">' + UI.plural(now.length, "step") + "</span></h2>" +
      (now.length ? '<ul class="steps">' + now.map(row).join("") + "</ul>" : '<div class="empty"><p>Nothing is running right now.</p></div>') +
      phases.map(function (ph) {
        const list = steps.filter(function (s) { return s.phase === ph; });
        const done = list.filter(function (s) { return s.done; }).length;
        return '<details class="past phase"><summary>' + esc(ph || "Other steps") + '<span class="count">' + done + " of " + list.length + ' done</span></summary><ul class="steps">' + list.map(row).join("") + "</ul></details>";
      }).join("") +
      '<p class="note">The bar runs from ' + short(first, true) + " to " + short(last, true) + ". The white line is today. Dates to count down to are in <a href=\"#exams\">Tests and deadlines</a>.</p>" +
      '<button type="button" class="btn quiet danger" id="planDelete">Delete the plan</button></div>';

    document.getElementById("paste").addEventListener("click", openPaste);
    app.querySelectorAll("[data-step]").forEach(function (b) {
      b.addEventListener("click", function () {
        const open = Array.from(app.querySelectorAll("details")).map(function (x) { return x.open; });
        StudyData.updateStep(b.dataset.step, b.getAttribute("aria-checked") !== "true" ? { done: true, doneAt: new Date().toISOString() } : { done: false, doneAt: null }).then(UI.reload).then(function () {
          app.querySelectorAll("details").forEach(function (x, i) { x.open = open[i]; });
        });
      });
    });
    const del = document.getElementById("planDelete");
    del.addEventListener("click", function () {
      if (!del.classList.contains("is-armed")) { del.classList.add("is-armed"); del.textContent = "Tap again to delete the whole plan"; return; }
      StudyData.clearPlan().then(UI.reload).then(function () { UI.toast("Plan deleted. Your countdown dates stay."); });
    });
  };

  function openPaste() {
    UI.openSheet(
      '<h2 id="sheetTitle">Paste a plan</h2><form id="planForm" novalidate><div class="field"><label for="planText">Plan text</label>' +
      '<textarea id="planText" rows="8" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="# My plan&#10;2027-01-04 &gt; 2027-06-30 | Choose a major&#10;! 2027-01-05 | Registration closes"></textarea></div>' +
      '<p class="field-error" id="planError" role="alert"></p><button class="btn" type="submit">Add to my app</button></form><button class="btn quiet" type="button" data-close>Cancel</button>'
    );
    document.getElementById("planForm").addEventListener("submit", function (e) {
      e.preventDefault();
      const r = parse(document.getElementById("planText").value);
      const err = document.getElementById("planError");
      if (r.bad.length) { err.textContent = "Could not read line " + r.bad.slice(0, 5).join(", ") + ". Nothing was added. Copy the whole text again."; return; }
      if (!r.steps.length && !r.dates.length) { err.textContent = "There is no plan in the box yet."; return; }
      StudyData.savePlan(r.steps, r.dates).then(function () {
        UI.closeSheet();
        return UI.reload();
      }).then(function () { UI.toast("Added " + UI.plural(r.steps.length, "step") + " and " + UI.plural(r.dates.length, "countdown date") + "."); });
    });
  }
})();
