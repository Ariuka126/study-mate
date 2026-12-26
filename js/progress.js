/*
  progress.js — three screens:
    Scores: test results, your average in each subject, and the mistake list
    Habits: the last two weeks of habits and sleep
    More:   alerts, evening settings, school holiday, backup
*/

(function () {
  "use strict";

  const UI = window.StudyUI, P = window.Planner;
  const esc = UI.esc;
  const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"];

  function today() { return P.clock(new Date()).day; }
  function short(day) { return P.parse(day).toLocaleDateString("en-GB", { day: "numeric", month: "short" }); }
  function on(id, fn) { const el = document.getElementById(id); if (el) el.addEventListener("click", fn); }
  function each(root, sel, fn) { root.querySelectorAll(sel).forEach(function (el) { el.addEventListener("click", function () { fn(el); }); }); }
  function percent(s) { return Math.round((s.got / s.max) * 100); }

  // ---------------------------------------------------------------------------
  // Scores
  // ---------------------------------------------------------------------------
  // A small line of dots, oldest to newest.
  function trend(list) {
    if (list.length < 2) return "";
    const pts = list.slice(-8).map(function (s, i, a) { return [6 + (i * 108) / (a.length - 1), 38 - Math.min(100, percent(s)) * 0.32]; });
    return '<svg class="trend" viewBox="0 0 120 44" aria-hidden="true"><path d="M6 6H114M6 38H114" class="trend-grid"/><polyline points="' + pts.map(function (p) { return p[0].toFixed(1) + "," + p[1].toFixed(1); }).join(" ") + '"/>' +
      '<circle cx="' + pts[pts.length - 1][0].toFixed(1) + '" cy="' + pts[pts.length - 1][1].toFixed(1) + '" r="4"/></svg>';
  }

  UI.screens.scores = function () {
    const d = UI.data(), app = UI.app, day = today();
    const groups = {};
    d.scores.forEach(function (s) { const k = P.lessonSubject(s.subject); (groups[k] = groups[k] || []).push(s); });
    const order = Object.keys(groups).sort(function (a, b) { return P.average(d.scores, a) - P.average(d.scores, b); });
    const open = d.mistakes.filter(function (m) { return !m.learned; });
    const due = open.filter(function (m) { return m.next <= day; });
    const later = open.filter(function (m) { return m.next > day; }).sort(function (a, b) { return a.next < b.next ? -1 : 1; });
    const learned = d.mistakes.length - open.length;

    app.innerHTML =
      '<div class="view"><header class="view-head has-action"><h1 class="view-title">Scores</h1><p class="view-sub">Your weakest subject goes into tonight\'s plan first.</p><button class="head-btn" type="button" id="addScore">Add score</button></header>' +
        (order.length
          ? '<ul class="subjects">' + order.map(function (k) {
              const list = groups[k].slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; });
              const s = UI.subject(k), last = list[list.length - 1], before = list[list.length - 2];
              const change = before ? percent(last) - percent(before) : null;
              return '<li class="subject-card" style="--c:' + s.colour + '"><div class="subject-top"><h2>' + esc(s.name) + "</h2><b>" + P.average(d.scores, k) + "%</b></div>" + trend(list) +
                "<p>" + (change === null ? "One score so far." : change === 0 ? "Same as last time." : (change > 0 ? "Up " : "Down ") + Math.abs(change) + " points since last time.") + "</p>" +
                '<ul class="score-list">' + list.slice().reverse().slice(0, 4).map(function (x) {
                  return '<li><button type="button" data-score="' + esc(x.id) + '"><span>' + esc(x.name) + "<small>" + short(x.date) + "</small></span><b>" + esc(x.got) + "/" + esc(x.max) + "</b></button></li>";
                }).join("") + "</ul></li>";
            }).join("") + "</ul>"
          : '<div class="empty"><p class="empty-lead">No scores yet.</p><p>Add your last test in Physics, Maths and Computer Science first. Then the plan knows where to start.</p></div>') +
        '<section class="mistakes"><div class="plan-head"><h2 class="section-title">Try these again</h2><button type="button" class="text-btn" id="addMistake">Add a mistake</button></div>' +
          (due.length
            ? '<ul class="mistake-list">' + due.map(function (m) {
                const s = UI.subject(m.subject);
                return '<li style="--c:' + s.colour + '"><p><b>' + esc(s.name) + "</b>" + esc(m.text) + '</p><div><button type="button" class="mini-btn" data-wrong="' + esc(m.id) + '">Still wrong</button><button type="button" class="mini-btn is-main" data-right="' + esc(m.id) + '">Got it right</button></div></li>';
              }).join("") + "</ul>"
            : '<div class="empty"><p>' + (open.length ? "Nothing to redo today. The next one comes back on " + short(later[0].next) + "." : "Write down what you got wrong in a test. It comes back after 1, 3, 7, 14 and 30 days until you know it.") + "</p></div>") +
          (later.length ? '<details class="past"><summary>Coming back later<span class="count">' + later.length + '</span></summary><ul class="mistake-list">' + later.map(function (m) {
              return '<li style="--c:' + UI.subject(m.subject).colour + '"><p><b>' + esc(UI.subject(m.subject).name) + "</b>" + esc(m.text) + "<small>" + short(m.next) + '</small></p><div><button type="button" class="mini-btn" data-forget="' + esc(m.id) + '">Delete</button></div></li>';
            }).join("") + "</ul></details>" : "") +
          (learned ? '<p class="note">' + UI.plural(learned, "mistake") + " learned for good.</p>" : "") +
        "</section></div>";

    on("addScore", function () { openScoreSheet(null); });
    on("addMistake", openMistakeSheet);
    each(app, "[data-score]", function (b) { openScoreSheet(null, d.scores.find(function (s) { return s.id === b.dataset.score; })); });
    function review(id, right) {
      const m = d.mistakes.find(function (x) { return x.id === id; });
      const r = P.reviewMistake(m, right, day);
      StudyData.updateMistake(id, r).then(UI.reload).then(function () {
        UI.toast(r.learned ? "Learned for good." : right ? "Good. It comes back on " + short(r.next) + "." : "It comes back tomorrow.");
      });
    }
    each(app, "[data-right]", function (b) { review(b.dataset.right, true); });
    each(app, "[data-wrong]", function (b) { review(b.dataset.wrong, false); });
    each(app, "[data-forget]", function (b) { StudyData.deleteMistake(b.dataset.forget).then(UI.reload); });
  };

  function wireSubjects(start) {
    const state = { subject: start };
    const all = UI.sheet.querySelectorAll(".subject-pick");
    all.forEach(function (b) {
      b.addEventListener("click", function () {
        all.forEach(function (o) { o.setAttribute("aria-checked", String(o === b)); });
        state.subject = b.dataset.subject;
      });
    });
    return state;
  }

  function saveMistakes(text, subject) {
    const lines = text.split("\n").map(function (x) { return x.trim(); }).filter(Boolean);
    return Promise.all(lines.map(function (line) {
      return StudyData.addMistake({ subject: subject, text: line, next: P.addDays(today(), 1) });
    })).then(function () { return lines.length; });
  }

  // exam: a test from Countdown that has passed. score: an old score to change.
  function openScoreSheet(exam, score) {
    const from = score || (exam ? { subject: exam.subject, name: exam.name, date: exam.date, max: "" } : { name: "", date: today(), max: "" });
    UI.openSheet(
      '<h2 id="sheetTitle">' + (score ? "Edit score" : "Add a score") + '</h2><form id="scoreForm" novalidate>' +
        '<fieldset class="field"><legend>Subject</legend><div class="subject-picks" role="radiogroup" aria-label="Subject">' + UI.subjectChips(from.subject, null) + "</div></fieldset>" +
        '<div class="field"><label for="scName">Test</label><input id="scName" autocomplete="off" placeholder="e.g. Waves test" value="' + esc(from.name) + '"></div>' +
        '<div class="field-pair"><div class="field"><label for="scGot">My points</label><input id="scGot" type="number" inputmode="decimal" min="0" step="any" value="' + esc(score ? score.got : "") + '"></div>' +
          '<div class="field"><label for="scMax">Out of</label><input id="scMax" type="number" inputmode="decimal" min="1" step="any" value="' + esc(from.max || 100) + '"></div></div>' +
        '<div class="field"><label for="scDate">Date</label><input id="scDate" type="date" max="9999-12-31" value="' + esc(from.date) + '"></div>' +
        (score ? "" : '<div class="field"><label for="scWrong">What went wrong? One per line (optional)</label><textarea id="scWrong" rows="3" placeholder="Forgot the units in question 4"></textarea><p class="field-hint">These come back until you get them right.</p></div>') +
        '<p class="field-error" id="scError" role="alert"></p><button class="btn" type="submit">Save</button></form>' +
        (score ? '<button class="btn quiet danger" type="button" id="scDelete">Delete</button>' : "") +
        '<button class="btn quiet" type="button" data-close>Cancel</button>'
    );
    const picked = wireSubjects(from.subject || null);
    document.getElementById("scoreForm").addEventListener("submit", function (e) {
      e.preventDefault();
      const err = document.getElementById("scError");
      const got = parseFloat(document.getElementById("scGot").value), max = parseFloat(document.getElementById("scMax").value);
      const x = { subject: picked.subject, name: document.getElementById("scName").value.trim() || "Test", got: got, max: max, date: document.getElementById("scDate").value };
      if (!x.subject) { err.textContent = "Pick a subject."; return; }
      if (!(got >= 0) || !(max > 0)) { err.textContent = "Write your points and the highest possible points."; return; }
      if (got > max) { err.textContent = "Your points are higher than the maximum. Check both numbers."; return; }
      if (!x.date) { err.textContent = "Pick a date."; return; }
      const wrong = score ? "" : document.getElementById("scWrong").value;
      (score ? StudyData.updateScore(score.id, x) : StudyData.addScore(x))
        .then(function () { return exam ? StudyData.updateExam(exam.id, { scored: true }) : null; })
        .then(function () { return saveMistakes(wrong, x.subject); })
        .then(function (n) { UI.closeSheet(); return UI.reload().then(function () { UI.toast("Saved, " + percent(x) + "%." + (n ? " " + UI.plural(n, "mistake") + " to try tomorrow." : "")); }); });
    });
    on("scDelete", function () { StudyData.deleteScore(score.id).then(function () { UI.closeSheet(); return UI.reload(); }); });
  }

  function openMistakeSheet() {
    UI.openSheet(
      '<h2 id="sheetTitle">Add a mistake</h2><form id="miForm" novalidate>' +
        '<fieldset class="field"><legend>Subject</legend><div class="subject-picks" role="radiogroup" aria-label="Subject">' + UI.subjectChips(null, null) + "</div></fieldset>" +
        '<div class="field"><label for="miText">What went wrong? One per line</label><textarea id="miText" rows="4"></textarea></div>' +
        '<p class="field-error" id="miError" role="alert"></p><button class="btn" type="submit">Save</button></form><button class="btn quiet" type="button" data-close>Cancel</button>'
    );
    const picked = wireSubjects(null);
    document.getElementById("miForm").addEventListener("submit", function (e) {
      e.preventDefault();
      const text = document.getElementById("miText").value, err = document.getElementById("miError");
      if (!picked.subject) { err.textContent = "Pick a subject."; return; }
      if (!text.trim()) { err.textContent = "Write the mistake."; return; }
      saveMistakes(text, picked.subject).then(function () { UI.closeSheet(); return UI.reload(); }).then(function () { UI.toast("Saved. It comes back tomorrow."); });
    });
  }

  // ---------------------------------------------------------------------------
  // Habits and sleep
  // ---------------------------------------------------------------------------
  UI.screens.habits = function () {
    const d = UI.data(), app = UI.app, day = today();
    const days = [];
    for (let i = 13; i >= 0; i--) days.push(P.addDays(day, -i));
    const stars = UI.starCount(d, day);

    app.innerHTML =
      '<div class="view"><header class="view-head"><h1 class="view-title">Habits</h1><p class="view-sub">Each habit you keep lights a star over the ger for 30 days. You have ' + UI.plural(stars, "star") + ".</p></header>" +
        '<div class="habit-sky">' + StudySky.draw(new Date(2027, 0, 1), 1380, stars, true) + "</div>" +
        '<ul class="habits">' + d.habits.map(function (h) {
          const n = P.streak(h, day, d);
          return '<li class="habit"><div class="habit-top"><h2>' + esc(h.name) + "</h2><b>" + (n ? UI.plural(n, "day") + " in a row" : "Start today") + "</b></div>" +
            '<div class="habit-days">' + days.map(function (x, i) {
              const kept = P.habitKept(h, x, d);
              const label = short(x) + ": " + (kept ? "kept" : kept === null ? "no school" : "not kept");
              const inner = "<span>" + P.parse(x).getDate() + "</span>";
              const cls = "hday" + (kept ? " is-kept" : kept === null ? " is-none" : "") + (x === day ? " is-today" : "") + (i < 7 ? " is-old" : "");
              return h.auto ? '<span class="' + cls + '" role="img" aria-label="' + label + '">' + inner + "</span>"
                : '<button type="button" class="' + cls + '" data-h="' + esc(h.id) + '" data-x="' + x + '" aria-pressed="' + Boolean(kept) + '" aria-label="' + label + '">' + inner + "</button>";
            }).join("") + "</div>" +
            (h.auto ? "" : '<button type="button" class="text-btn is-quiet" data-del="' + esc(h.id) + '">Remove</button>') + "</li>";
        }).join("") + "</ul>" +
        (d.habits.length < 5
          ? '<form id="habitForm" class="inline-form"><label class="visually-hidden" for="habitName">New habit</label><input id="habitName" autocomplete="off" maxlength="60" placeholder="New habit, e.g. 20 Chinese words"><button class="mini-btn is-main" type="submit">Add</button></form>'
          : '<p class="field-hint">Five habits is the limit, so you can really keep them.</p>') +
        '<h2 class="section-title">Sleep</h2>' + sleepChart(d, days) +
      "</div>";

    each(app, "[data-h]", function (b) { StudyData.setHabit(b.dataset.x, b.dataset.h, b.getAttribute("aria-pressed") !== "true").then(UI.reload); });
    each(app, "[data-del]", function (b) {
      if (!b.classList.contains("is-armed")) { b.classList.add("is-armed"); b.textContent = "Tap again to remove"; return; }
      StudyData.deleteHabit(b.dataset.del).then(UI.reload);
    });
    each(app, "[data-night]", function (b) { openSleepSheet(b.dataset.night); });
    const form = document.getElementById("habitForm");
    if (form) form.addEventListener("submit", function (e) {
      e.preventDefault();
      const name = document.getElementById("habitName").value.trim();
      if (name) StudyData.addHabit(name).then(UI.reload);
    });
  };

  function sleepChart(d, days) {
    const nights = days.slice(0, -1);
    return '<div class="sleep-chart"><span class="sleep-goal"><i>8 h</i></span>' + nights.map(function (x, i) {
      const s = d.sleep[x], n = P.sleepHours(s);
      const text = s && s.none ? "0" : n === null ? "" : String(n);
      return '<button type="button" class="sleep-bar' + (s && s.none ? " is-zero" : n !== null && n < 7 ? " is-short" : "") + (i < 6 ? " is-old" : "") + '" data-night="' + x + '" aria-label="Night of ' + short(x) + ": " + (text ? text + " hours" : "not logged") + '">' +
        '<b>' + text + '</b><span style="height:' + (n ? Math.min(100, n * 10) : 0) + '%"></span><small>' + P.parse(x).getDate() + "</small></button>";
    }).join("") + '</div><p class="field-hint">Hours of sleep, by the evening you went to bed. Tap a night to change it.</p>';
  }

  function openSleepSheet(night) {
    const s = UI.data().sleep[night] || {};
    UI.openSheet(
      '<h2 id="sheetTitle">Night of ' + short(night) + '</h2><form id="slForm" novalidate><div class="field-pair">' +
        '<div class="field"><label for="slBed">Asleep at</label><input id="slBed" type="time" value="' + esc(s.bed || "") + '"></div>' +
        '<div class="field"><label for="slWake">Awake at</label><input id="slWake" type="time" value="' + esc(s.wake || "") + '"></div></div>' +
        '<p class="field-error" id="slError" role="alert"></p><button class="btn" type="submit">Save</button></form>' +
        '<button class="btn quiet" type="button" id="slNone">I did not sleep</button><button class="btn quiet" type="button" data-close>Cancel</button>'
    );
    function save(x) { StudyData.saveSleep(night, null).then(function () { return StudyData.saveSleep(night, x); }).then(function () { UI.closeSheet(); return UI.reload(); }); }
    document.getElementById("slForm").addEventListener("submit", function (e) {
      e.preventDefault();
      const x = { bed: document.getElementById("slBed").value, wake: document.getElementById("slWake").value };
      if (!x.bed || !x.wake) { document.getElementById("slError").textContent = "Fill in both times."; return; }
      save(x);
    });
    on("slNone", function () { save({ none: true }); });
  }

  // ---------------------------------------------------------------------------
  // More
  // ---------------------------------------------------------------------------
  UI.screens.more = function () {
    const d = UI.data(), app = UI.app, p = d.prefs;
    function choices(key, list, unit) {
      return '<select id="pref-' + key + '" data-pref="' + key + '">' + list.map(function (v) {
        return '<option value="' + v + '"' + (String(p[key]) === String(v) ? " selected" : "") + ">" + (v === 0 ? "None" : v + (unit || "")) + "</option>";
      }).join("") + "</select>";
    }
    const beds = ["22:00", "22:30", "23:00", "23:20", "23:40", "00:00", "00:30", "01:00"];
    if (beds.indexOf(p.bed) < 0) beds.push(p.bed);

    app.innerHTML =
      '<div class="view more"><header class="view-head"><h1 class="view-title">More</h1></header>' +
        '<nav class="more-links" aria-label="More screens"><a href="#report">Weekly report</a><a href="#scores">Scores and mistakes</a><a href="#habits">Habits and sleep</a><a href="#exams">Tests and deadlines</a><a href="#plan">Long-term plan</a><a href="#timetable">School timetable</a></nav>' +

        '<section class="card"><h2 class="card-title">Alerts that ring when the app is closed</h2>' +
          "<p>Your calendar can ring; a web app cannot. Study Mate makes a calendar file: open it and choose Add All.</p>" +
          '<button class="btn" type="button" id="sendNew">Send new alerts (' + UI.newAlerts().length + ")</button>" +
          '<button class="btn quiet" type="button" id="sendRoutine">Send the daily routine</button>' +
          (Object.keys(d.sent).length ? '<button class="btn quiet" type="button" id="sendAgain">Send all again</button>' : "") +
          '<p class="field-hint">Homework rings at 18:40 the evening before. Tests ring 7, 3 and 1 days before. The routine asks about homework at 16:35 on school days, and says phone away 30 minutes before bed. Send the routine only once.</p></section>' +

        '<section class="card"><h2 class="card-title">My evening</h2>' +
          '<div class="set-row"><label for="pref-bed">Bedtime</label>' + choices("bed", beds) + "</div>" +
          '<div class="set-row"><label for="pref-nap">Nap after school</label>' + choices("nap", [0, 15, 20, 25, 30], " min") + "</div>" +
          '<div class="set-row"><label for="pref-chores">House chores</label>' + choices("chores", [0, 30, 45, 60], " min") + "</div>" +
          '<p class="field-hint">When midnight works for two weeks, try 23:40.</p>' +
          '<fieldset class="field"><legend>My hardest subjects</legend><div class="subject-picks">' + ["phys", "math", "cs", "chem", "gp", "hsk", "eng"].map(function (id) {
            const s = UI.subject(id);
            return '<button type="button" class="subject-pick" aria-pressed="' + (p.focus.indexOf(id) >= 0) + '" data-focus="' + id + '" style="--c:' + s.colour + '"><span class="dot"></span>' + esc(s.name) + "</button>";
          }).join("") + "</div></fieldset>" +
          '<fieldset class="field"><legend>Chemistry olympiad prep at 7:00 on</legend><div class="subject-picks">' + DAYS.map(function (n, i) {
            return '<button type="button" class="subject-pick" aria-pressed="' + (p.olympiadDays.indexOf(i) >= 0) + '" data-oly="' + i + '" style="--c:' + UI.subject("chem").colour + '">' + n + "</button>";
          }).join("") + "</div></fieldset></section>" +

        '<section class="card"><h2 class="card-title">School holiday</h2><p>On these days there are no classes, and the plan starts at 11:00.</p>' +
          '<form id="breakForm" class="field-pair" novalidate><div class="field"><label for="bFrom">First day</label><input id="bFrom" type="date" max="9999-12-31" value="' + esc(p.breakFrom || "") + '"></div>' +
          '<div class="field"><label for="bTo">Last day</label><input id="bTo" type="date" max="9999-12-31" value="' + esc(p.breakTo || "") + '"></div>' +
          '<button class="btn quiet" type="submit">Save holiday</button>' + (p.breakFrom ? '<button class="btn quiet" type="button" id="bClear">Clear</button>' : "") + "</form></section>" +

        '<section class="card"><h2 class="card-title">Backup</h2><p>' + esc(UI.backupStatus()) + " Your phone and computer do not share data yet. To copy everything across, export here and import there.</p>" +
          '<button class="btn quiet" type="button" id="backup">Export or import</button></section>' +
        (d.examples.homework.length + d.examples.dates.length ? '<section class="card"><h2 class="card-title">Example data</h2><button class="btn quiet" type="button" id="cleanUp">See and remove the examples</button></section>' : "") +
        '<p class="note desk-only">On a computer, press N on any screen to add homework.</p></div>';

    on("sendNew", function () { UI.sendAlerts(UI.newAlerts(), "study-mate-alerts.ics"); });
    on("sendAgain", function () { UI.sendAlerts(UI.allAlerts(), "study-mate-alerts.ics"); });
    on("sendRoutine", function () { UI.sendAlerts(StudyCalendar.routine(d, new Date()), "study-mate-routine.ics"); });
    on("backup", UI.openBackupSheet);
    on("cleanUp", openExamplesSheet);
    function set(changes, message) { return StudyData.savePrefs(changes).then(UI.reload).then(function () { UI.toast(message || "Saved."); }); }
    app.querySelectorAll("[data-pref]").forEach(function (el) {
      el.addEventListener("change", function () { const c = {}; c[el.dataset.pref] = el.dataset.pref === "bed" ? el.value : Number(el.value); set(c); });
    });
    function toggle(list, v) { return list.indexOf(v) >= 0 ? list.filter(function (x) { return x !== v; }) : list.concat(v); }
    each(app, "[data-focus]", function (b) { set({ focus: toggle(p.focus, b.dataset.focus) }); });
    each(app, "[data-oly]", function (b) { set({ olympiadDays: toggle(p.olympiadDays, Number(b.dataset.oly)) }); });
    document.getElementById("breakForm").addEventListener("submit", function (e) {
      e.preventDefault();
      const from = document.getElementById("bFrom").value, to = document.getElementById("bTo").value;
      if (!from || !to || to < from) { UI.toast("Pick a first day, and a last day after it."); return; }
      set({ breakFrom: from, breakTo: to }, "Holiday saved.");
    });
    on("bClear", function () { set({ breakFrom: null, breakTo: null }, "Holiday cleared."); });
  };

  function openExamplesSheet() {
    const x = UI.data().examples;
    UI.openSheet(
      '<h2 id="sheetTitle">Remove the examples?</h2><p class="sheet-text">Only these are removed:</p><ul class="plain-list">' +
        x.homework.map(function (h) { return "<li>" + esc(h.title) + "</li>"; }).join("") +
        x.dates.map(function (e) { return "<li>" + esc(e.name) + ", " + short(e.date) + " (guessed)</li>"; }).join("") + "</ul>" +
        '<p class="sheet-text">If a guessed date is right, cancel, then open it in Tests and deadlines and save it. It then counts as yours.</p>' +
        '<button class="btn" type="button" id="exRemove">Remove them</button><button class="btn quiet" type="button" data-close>Cancel</button>'
    );
    on("exRemove", function () {
      StudyData.removeExamples().then(function (n) { UI.closeSheet(); return UI.reload().then(function () { UI.toast("Removed " + UI.plural(n, "example") + "."); }); });
    });
  }

  window.StudyProgress = { openScoreSheet: openScoreSheet, openExamplesSheet: openExamplesSheet };
})();
