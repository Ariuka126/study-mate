/*
  today.js — the first screen: what to do right now, and tonight's plan.

  The rules that make the plan are in planner.js. This file only shows it.
*/

(function () {
  "use strict";

  const UI = window.StudyUI, P = window.Planner;
  const esc = UI.esc;
  const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

  function starCount(d, today) {
    let n = 0;
    for (let i = 0; i < 30; i++) d.habits.forEach(function (h) { if (P.habitKept(h, P.addDays(today, -i), d)) n++; });
    return n;
  }

  function itemName(item) { return UI.subject(item.subject).name + ": " + item.title; }
  function hours(n) { return n === 1 ? "1 hour" : n + " hours"; }

  // When to wake up on the day after "day".
  function wakeFor(day, d) {
    const next = P.addDays(day, 1);
    if (!P.hasSchool(next, d.timetable, d.prefs)) return null;
    return d.prefs.olympiadDays.indexOf(P.weekday(next)) >= 0 ? "06:00" : "07:00";
  }

  // The one big message at the top.
  // Answers { title, sub, item (a job to start), night (show Good night) }
  function headline(p, d) {
    const slept = d.sleep[p.day] || {};
    const lessons = p.school ? UI.lessonBlocks(P.weekday(p.day)) : [];
    const lastEnd = lessons.length ? P.toMin(lessons[lessons.length - 1].end) : 0;

    if (slept.bed && !slept.wake && p.min >= 1200) {
      const wake = wakeFor(p.day, d);
      return { title: "Good night.", sub: wake ? "Set an alarm for " + wake + " in the Clock app, then put the phone away." : "No school tomorrow. Try to wake up near your usual time.", asleep: true };
    }
    if (p.pastBed) {
      const open = p.urgentLeft.length;
      return {
        title: "Stop here and sleep.", night: true,
        sub: "It is " + P.toHHMM(p.min) + ". " + (open
          ? "Still open: " + p.urgentLeft.slice(0, 2).map(function (j) { return UI.subject(j.subject).name; }).join(" and ") + (open > 2 ? " and " + (open - 2) + " more" : "") + (open > 1 ? ". Do the shortest one in the morning, and tell the teacher about the rest." : ". Do it in the morning, or tell the teacher.")
          : "Everything urgent is done."),
      };
    }
    if (lessons.length && p.min < lastEnd) {
      const olympiad = d.prefs.olympiadDays.indexOf(P.weekday(p.day)) >= 0;
      if (olympiad && p.min < P.toMin("07:45")) return { title: "Olympiad prep at 7:00.", sub: "Then " + UI.subject(lessons[0].subject).name + " at " + lessons[0].start + "." };
      const now = lessons.find(function (b) { return P.toMin(b.start) <= p.min && p.min < P.toMin(b.end); });
      const next = lessons.find(function (b) { return P.toMin(b.start) > p.min; });
      const nextText = next ? UI.subject(next.subject).name + " at " + next.start + (next.room ? ", " + next.room : "") : "";
      if (now) return { title: UI.subject(now.subject).name + " until " + now.end + ".", sub: next ? "Next: " + nextText + "." : "Last lesson of the day." };
      return { title: "Next: " + UI.subject(next.subject).name + " at " + next.start + ".", sub: next.room || "" };
    }

    const cur = p.current, next = p.next;
    const after = next ? "Then " + itemName(next.item) + " at " + P.toHHMM(next.slot.start) + "." : "Nothing else is planned.";
    if (cur && cur.kind === "nap") return { title: "Nap until " + P.toHHMM(cur.end) + ".", sub: "Set the alarm in the Clock app before you lie down. " + after };
    if (cur && cur.kind === "chores") return { title: "House chores until " + P.toHHMM(cur.end) + ".", sub: after };
    if (cur && cur.kind === "rest") return { title: cur.label + ".", sub: after };
    if (p.school && !cur && p.min < P.toMin("17:00") && p.dayType === "home" && next) return { title: "Go home and rest a little.", sub: after };
    if (next && next.slot === cur) return { title: itemName(next.item), sub: next.item.why + ". About " + next.item.minutes + " minutes. Put the phone in another room.", item: next.item };
    if (cur && cur.resting) return { title: "Take a break.", sub: next ? after : "That was the last one. Good work." , night: !next && p.min >= 1260 };
    if (next) return { title: "Free until " + P.toHHMM(next.slot.start) + ".", sub: after, item: next.item, early: true };
    if (p.min >= 1200) return { title: "Done for tonight.", sub: "Pack your bag. Bed at " + P.toHHMM(p.bed) + ".", night: true };
    if (p.doneCount) return { title: "All done already.", sub: "The rest of the day is yours. Bed at " + P.toHHMM(p.bed) + "." };
    return { title: "Nothing planned.", sub: "Add homework or a test, and it shows up here." };
  }

  // ---- The parts of the screen ---------------------------------------------
  function heroHtml(p, d) {
    const h = headline(p, d);
    const day = P.parse(p.day);
    const stars = starCount(d, p.day);
    const long = h.title.length > 42;
    return (
      '<header class="hero" style="background:' + StudySky.top(new Date(), p.min) + '">' + StudySky.draw(new Date(), p.min, stars, !h.asleep) +
        '<div class="hero-text">' +
          '<p class="hero-date">' + DAY_NAMES[P.weekday(p.day)] + " " + day.getDate() + " " + day.toLocaleDateString("en-GB", { month: "long" }) +
            '<a href="#habits">' + UI.plural(stars, "star") + "</a></p>" +
          '<h1 class="hero-title' + (long ? " is-long" : "") + '">' + esc(h.title) + "</h1>" +
          '<p class="hero-sub">' + esc(h.sub) + "</p>" +
          '<div class="hero-actions">' +
            (h.item ? '<button class="btn" type="button" id="heroStart">Start ' + (h.early ? "now, " : "") + h.item.minutes + " min</button>" : "") +
            (h.item && !h.early ? '<button class="btn quiet" type="button" id="heroDone">Done</button>' : "") +
            (h.night ? '<button class="btn" type="button" id="goodNight">Good night</button>' : "") +
            (h.asleep ? '<button class="btn quiet" type="button" id="stillUp">I am still up</button>' : "") +
          "</div>" +
        "</div>" +
      "</header>"
    );
  }

  // "Any homework from today?" The question that catches forgotten homework.
  function checkHtml(d) {
    const list = P.homeworkCheck(new Date(), d);
    if (!list.length) return "";
    return (
      '<section class="card ask"><h2 class="card-title">Any homework from today?</h2>' +
        '<ul class="ask-list">' + list.map(function (id) {
          const s = UI.subject(id);
          return '<li style="--c:' + s.colour + '"><span class="ask-name"><span class="dot"></span>' + esc(s.name) + "</span>" +
            '<button type="button" class="mini-btn" data-none="' + esc(id) + '" aria-label="No ' + esc(s.name) + ' homework">None</button>' +
            '<button type="button" class="mini-btn is-add" data-add="' + esc(id) + '" aria-label="Add ' + esc(s.name) + ' homework">Add</button></li>';
        }).join("") + "</ul>" +
        (list.length > 1 ? '<button type="button" class="text-btn" id="noneRest">None for all of these</button>' : "") +
      "</section>"
    );
  }

  // Homework due today, while there is still time before the lesson.
  function dueNowHtml(d) {
    const list = P.dueNow(new Date(), d);
    if (!list.length) return "";
    return '<section class="card due-now"><h2 class="card-title">Due today and still open</h2><ul class="tasks">' + list.map(function (x) {
      return UI.taskRow(x.homework).replace("Due today", x.lesson ? "Before " + x.lesson : "The lesson is over. Ask to hand it in tomorrow");
    }).join("") + "</ul></section>";
  }

  // The morning question: how did you sleep? (last night belongs to yesterday)
  function sleepHtml(d) {
    const c = P.clock(new Date());
    const night = P.addDays(c.day, -1);
    const s = d.sleep[night] || {};
    if (c.min >= 840 || s.none || s.wake) return "";
    return (
      '<section class="card"><h2 class="card-title">How was last night?</h2>' +
        '<form class="sleep-form" id="sleepForm">' +
          '<div class="field"><label for="sBed">Asleep at</label><input id="sBed" type="time" value="' + esc(s.bed || d.prefs.bed) + '"></div>' +
          '<div class="field"><label for="sWake">Awake at</label><input id="sWake" type="time" value="' + P.toHHMM(c.min) + '"></div>' +
          '<button class="btn" type="submit">Save</button>' +
        "</form>" +
        '<button type="button" class="text-btn" id="noSleep">I did not sleep</button>' +
      "</section>"
    );
  }

  function examplesHtml(d) {
    const n = d.examples.homework.length + d.examples.dates.length;
    if (!n) return "";
    return (
      '<section class="card"><h2 class="card-title">Clean out the examples</h2>' +
        "<p>The app came with " + UI.plural(d.examples.homework.length, "invented homework item") + " and " + UI.plural(d.examples.dates.length, "guessed date") +
        ". They would end up in your plan. Things you typed yourself stay.</p>" +
        '<button class="btn quiet" type="button" id="cleanUp">See and remove them</button></section>'
    );
  }

  function jobHtml(item) {
    const s = UI.subject(item.subject);
    return (
      '<li class="job" style="--c:' + s.colour + '" data-key="' + esc(item.key) + '">' +
        '<button class="check" type="button" role="checkbox" aria-checked="false" aria-label="Done: ' + esc(item.title) + '"><span class="check-coin"><span class="check-front"></span><span class="check-back">' + UI.tickSvg + "</span></span></button>" +
        '<button class="job-open" type="button"><b>' + esc(s.name) + "</b><span>" + esc(item.title) + (item.part ? " (rest of it)" : "") + "</span>" +
          '<small class="' + (item.urgent || item.testSoon ? "is-urgent" : "") + '">' + esc(item.why) + ", " + item.minutes + " min</small></button>" +
        '<button class="job-start" type="button" aria-label="Start the timer for ' + esc(item.title) + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10-6.5z"/></svg></button>' +
      "</li>"
    );
  }

  function planHtml(p, d) {
    const night = d.nights[p.day] || {};
    const isOff = p.dayType === "off";
    const doneItems = Object.keys(night.done || {}).map(function (k) { return Object.assign({ key: k }, night.done[k]); });
    const doneHomework = d.homework.filter(function (h) { return h.done && h.doneAt && P.clock(new Date(h.doneAt)).day === p.day; });

    let rows = "";
    p.slots.forEach(function (s) {
      if (s.past || (s.kind === "study" && !s.items.length && !s.resting)) return;
      rows += '<li class="slot is-' + s.kind + (s.now ? " is-now" : "") + '">' +
        '<span class="slot-time">' + P.toHHMM(s.start) + "</span>" +
        '<div class="slot-body">' +
          (s.kind === "study" ? (s.label ? '<p class="slot-label">' + esc(s.label) + "</p>" : "") : '<p class="slot-label">' + esc(s.label) + "</p>") +
          (s.resting ? '<p class="slot-label">Break</p>' : "") +
          (s.items.length ? '<ul class="jobs">' + s.items.map(jobHtml).join("") + "</ul>" : "") +
        "</div></li>";
    });

    return (
      '<section class="plan"><div class="plan-head"><h2 class="section-title">' + (isOff ? "Today's plan" : "Tonight") + "</h2>" +
        (isOff ? "" :
          '<div class="switch" role="radiogroup" aria-label="After school">' +
            '<button type="button" role="radio" data-type="home" aria-checked="' + (p.dayType === "home") + '">Home</button>' +
            '<button type="button" role="radio" data-type="library" aria-checked="' + (p.dayType === "library") + '">Library</button></div>') +
      "</div>" +
      (p.wontFit.length ? '<div class="wont" role="status"><b>Does not fit before bed:</b> ' +
        p.wontFit.map(function (j) { return esc(itemName(j)) + " (" + j.minutes + " min)"; }).join(", ") + ". Do it at lunch, or ask for one more day.</div>" : "") +
      '<ol class="slots">' + rows + "</ol>" +
      (doneItems.length || doneHomework.length
        ? '<h3 class="done-title">Done ' + (isOff ? "today" : "tonight") + '</h3><ul class="done-list">' +
            doneHomework.map(function (h) { return '<li><button type="button" class="undo" data-undo-hw="' + esc(h.id) + '" aria-label="Undo: ' + esc(h.title) + '">' + UI.tickSvg + "</button>" + esc(itemName(h)) + "</li>"; }).join("") +
            doneItems.map(function (x) { return '<li><button type="button" class="undo" data-undo="' + esc(x.key) + '" aria-label="Undo: ' + esc(x.title || "") + '">' + UI.tickSvg + "</button>" + esc(itemName({ subject: x.subject, title: x.title || "Revision" })) + "</li>"; }).join("") +
          "</ul>"
        : "") +
      "</section>"
    );
  }

  function lessonsHtml(p, d) {
    if (!p.school) return "";
    const blocks = UI.lessonBlocks(P.weekday(p.day));
    const over = p.min >= P.toMin(blocks[blocks.length - 1].end);
    const olympiad = d.prefs.olympiadDays.indexOf(P.weekday(p.day)) >= 0;
    return (
      '<details class="card lessons-card"' + (over ? "" : " open") + '><summary class="card-title">Classes today</summary><ul class="lessons">' +
        (olympiad ? '<li><div class="lesson" style="--c:' + UI.subject("chem").colour + '"><span>07:00</span><b>Chemistry olympiad prep</b></div></li>' : "") +
        blocks.map(function (b) {
          const s = UI.subject(b.subject);
          const now = P.toMin(b.start) <= p.min && p.min < P.toMin(b.end), past = p.min >= P.toMin(b.end);
          return '<li><button type="button" class="lesson' + (now ? " is-now" : past ? " is-past" : "") + '" style="--c:' + s.colour + '" data-first="' + b.firstIndex + '"><span>' + b.start + "</span><b>" + esc(s.name) + "</b><small>" + esc(b.room || "") + "</small></button></li>";
        }).join("") + "</ul></details>"
    );
  }

  function habitsHtml(p, d) {
    return (
      '<section class="card"><h2 class="card-title">Habits <a href="#habits">All</a></h2><ul class="habit-ticks">' +
        d.habits.map(function (h) {
          const kept = P.habitKept(h, p.day, d);
          const text = h.auto === "sleep" ? "Fills in when you tap Good night" : h.auto === "check" ? (kept === null ? "No school today" : "Fills in from the homework question") : "";
          return '<li><button type="button" class="check" role="checkbox" aria-checked="' + Boolean(kept) + '"' + (h.auto ? " disabled" : "") + ' data-habit="' + esc(h.id) + '" aria-label="' + esc(h.name) + '"><span class="check-coin"><span class="check-front"></span><span class="check-back">' + UI.tickSvg + "</span></span></button>" +
            "<span>" + esc(h.name) + (text && !kept ? "<small>" + text + "</small>" : "") + "</span><b>" + (P.streak(h, p.day, d) || "") + "</b></li>";
        }).join("") + "</ul></section>"
    );
  }

  function datesHtml() {
    const list = UI.allDates().filter(function (e) { return e.days >= 0 && !e.sample; }).slice(0, 3);
    return (
      '<section class="card"><h2 class="card-title">Coming up <a href="#exams">All</a></h2>' +
        (list.length
          ? '<ul class="coming">' + list.map(function (e) { return "<li><b>" + e.days + "</b><span>" + (e.days === 1 ? "day" : "days") + " to " + esc(e.name) + "</span></li>"; }).join("") + "</ul>"
          : "<p>No tests or deadlines yet.</p>") +
        '<button type="button" class="text-btn" id="addTest">Add a test</button></section>'
    );
  }

  function overdueTests(d, today) {
    const e = d.exams.find(function (x) { return !x.sample && !x.scored && x.subject && x.date < today && P.daysBetween(x.date, today) <= 21; });
    if (!e) return "";
    return '<button class="note-row" type="button" id="logScore" data-id="' + esc(e.id) + '"><span><b>How did ' + esc(e.name) + " go?</b> Save your score and mistakes</span><span class=\"note-go\">Add</span></button>";
  }

  // ---- The screen ------------------------------------------------------------
  UI.screens.today = function () {
    const d = UI.data(), app = UI.app;
    const p = P.plan(new Date(), d);

    app.innerHTML =
      '<div class="view today">' + heroHtml(p, d) + UI.saveWarning() +
        '<div class="columns"><div class="main-col">' +
          dueNowHtml(d) + sleepHtml(d) + checkHtml(d) + overdueTests(d, p.day) + planHtml(p, d) +
        '</div><aside class="side-col">' +
          UI.alertsRowHtml() + examplesHtml(d) + lessonsHtml(p, d) + datesHtml() + habitsHtml(p, d) +
        "</aside></div></div>";

    const all = {};
    p.slots.forEach(function (s) { s.items.forEach(function (i) { all[i.key] = all[i.key] || i; }); });

    function on(id, fn) { const el = document.getElementById(id); if (el) el.addEventListener("click", fn); }
    function each(sel, fn) { app.querySelectorAll(sel).forEach(function (el) { el.addEventListener("click", function () { fn(el); }); }); }
    const h = headline(p, d);

    on("heroStart", function () { UI.startTimerFor(h.item); });
    on("heroDone", function () { UI.finishItem(h.item); });
    on("goodNight", function () { StudyData.saveSleep(p.day, { bed: P.toHHMM(p.min) }).then(UI.reload).then(function () { window.scrollTo(0, 0); }); });
    on("stillUp", function () { StudyData.saveSleep(p.day, null).then(UI.reload); });
    on("addTest", function () { UI.openDateSheet(null); });
    on("logScore", function () { StudyProgress.openScoreSheet(d.exams.find(function (e) { return e.id === document.getElementById("logScore").dataset.id; })); });
    on("cleanUp", function () { StudyProgress.openExamplesSheet(); });
    UI.wireAlertsRow(app);
    const dueNow = app.querySelector(".due-now");
    if (dueNow) UI.wireChecks(dueNow);

    each("[data-none]", function (b) { StudyData.setCheck(p.day, b.dataset.none, "none").then(UI.reload); });
    each("[data-add]", function (b) {
      UI.openAddSheet({ subject: b.dataset.add, onAdded: function () { return StudyData.setCheck(p.day, b.dataset.add, "added"); } });
    });
    on("noneRest", function () {
      Promise.all(P.homeworkCheck(new Date(), d).map(function (s) { return StudyData.setCheck(p.day, s, "none"); })).then(UI.reload);
    });

    each("[data-type]", function (b) { StudyData.setDayType(p.day, b.dataset.type).then(UI.reload); });
    each(".job .check", function (b) {
      b.setAttribute("aria-checked", "true");
      const item = all[b.closest(".job").dataset.key];
      setTimeout(function () { UI.finishItem(item); }, 420);       // let the coin turn first
    });
    each(".job-open", function (b) {
      const item = all[b.closest(".job").dataset.key];
      if (item.homeworkId) UI.openHomeworkSheet(item.homeworkId);
      else if (item.mistakes) location.hash = "#scores";
      else UI.startTimerFor(item);
    });
    each(".job-start", function (b) { UI.startTimerFor(all[b.closest(".job").dataset.key]); });
    each("[data-undo]", function (b) { StudyData.setPlanDone(p.day, b.dataset.undo, null).then(UI.reload); });
    each("[data-undo-hw]", function (b) { StudyData.setHomeworkDone(b.dataset.undoHw, false).then(UI.reload); });
    each("[data-habit]", function (b) { StudyData.setHabit(p.day, b.dataset.habit, b.getAttribute("aria-checked") !== "true").then(UI.reload); });
    each(".lesson[data-first]", function (b) {
      UI.openLessonSheet(UI.lessonBlocks(P.weekday(p.day)).find(function (x) { return x.firstIndex === Number(b.dataset.first); }));
    });

    const form = document.getElementById("sleepForm");
    if (form) {
      const night = P.addDays(p.day, -1);
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        const s = { bed: document.getElementById("sBed").value, wake: document.getElementById("sWake").value };
        if (!s.bed || !s.wake) { UI.toast("Fill in both times."); return; }
        StudyData.saveSleep(night, s).then(UI.reload).then(function () {
          const n = P.sleepHours(s);
          UI.toast("You slept " + hours(n) + "." + (n < 7 ? " Take the nap today, and aim for bed on time." : " Good."));
        });
      });
      on("noSleep", function () {
        StudyData.saveSleep(night, { none: true }).then(UI.reload).then(function () { UI.toast("Take it easy today. Do only what is due, then go to bed early."); });
      });
    }
  };
  UI.starCount = starCount;
})();
