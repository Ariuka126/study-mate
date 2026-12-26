/*
  week.js — the 2027 weekly planner: seven days, what is due on each, your
  goals for the week, and a short look back at how the week went.
*/

(function () {
  "use strict";

  const UI = window.StudyUI, P = window.Planner;
  const esc = UI.esc;
  const SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  let monday = null;            // the week on the screen

  function short(day) { const x = P.parse(day); return x.getDate() + " " + MONTHS[x.getMonth()]; }

  // How the week went, from things the app already knows.
  function reviewHtml(d, today) {
    if (monday > today) return "";
    const days = [0, 1, 2, 3, 4, 5, 6].map(function (i) { return P.addDays(monday, i); });
    const due = d.homework.filter(function (h) { return h.due >= days[0] && h.due <= days[6] && (h.done || h.due < today); });
    const studied = d.studyLog.filter(function (x) { const w = P.iso(new Date(x.at)); return w >= days[0] && w <= days[6]; })
      .reduce(function (n, x) { return n + x.minutes; }, 0);
    const slept = days.map(function (x) { return P.sleepHours(d.sleep[x]); }).filter(function (n) { return n !== null; });
    const none = days.filter(function (x) { return d.sleep[x] && d.sleep[x].none; }).length;
    const avg = slept.length ? Math.round(slept.reduce(function (a, b) { return a + b; }, 0) / slept.length * 10) / 10 : null;
    return (
      '<section class="review"><h2 class="section-title">' + (days[6] < today ? "How it went" : "So far") + "</h2><dl>" +
        "<div><dt>Homework done</dt><dd>" + (due.length ? due.filter(function (h) { return h.done; }).length + " of " + due.length : "None yet") + "</dd></div>" +
        "<div><dt>Studied with the timer</dt><dd>" + (studied ? UI.fmtMinutes(studied) : "Not yet") + "</dd></div>" +
        "<div><dt>Sleep per night</dt><dd>" + (avg === null ? "Not logged" : avg + " h") + "</dd></div>" +
        "<div><dt>All-nighters</dt><dd>" + none + "</dd></div>" +
      "</dl></section>"
    );
  }

  UI.screens.week = function () {
    const d = UI.data(), app = UI.app;
    const today = P.clock(new Date()).day;
    if (!monday) monday = P.weekday(today) === 6 ? P.addDays(today, 1) : P.mondayOf(today);   // on Sunday, plan the next week
    const sunday = P.addDays(monday, 6);
    const goals = d.goals[monday] || [];
    const year = P.parse(P.addDays(monday, 3)).getFullYear();       // the year this week belongs to
    const midMonth = P.parse(P.addDays(monday, 3)).getMonth();

    const days = SHORT.map(function (name, i) {
      const day = P.addDays(monday, i);
      const dates = d.exams.map(function (e) { return Object.assign({ kind: "exam" }, e); }).concat(d.deadlines.map(function (e) { return Object.assign({ kind: "deadline" }, e); }))
        .filter(function (e) { return e.date === day; });
      const homework = d.homework.filter(function (h) { return h.due === day; });
      const school = P.hasSchool(day, d.timetable, d.prefs);
      const olympiad = school && d.prefs.olympiadDays.indexOf(i) >= 0;
      return (
        '<section class="day' + (day === today ? " is-today" : day < today ? " is-past" : "") + '" aria-label="' + name + " " + short(day) + '">' +
          "<h3><b>" + P.parse(day).getDate() + "</b>" + name + "<small>" + (school ? (olympiad ? "Olympiad 7:00" : "School") : P.onBreak(day, d.prefs) ? "Holiday" : "") + "</small></h3>" +
          "<ul>" +
            dates.map(function (e) {
              return '<li><button type="button" class="day-date" data-date="' + esc(e.id) + '">' + esc(e.name) + (e.sample ? " (guess)" : "") + "</button></li>";
            }).join("") +
            homework.map(function (h) {
              const s = UI.subject(h.subject);
              return '<li><button type="button" class="day-hw' + (h.done ? " is-done" : "") + '" style="--c:' + s.colour + '" data-hw="' + esc(h.id) + '"><b>' + esc(s.name) + "</b>" + esc(h.title) + "</button></li>";
            }).join("") +
          "</ul>" +
          '<button type="button" class="day-add" data-day="' + day + '" aria-label="Add homework due ' + name + " " + short(day) + '">+</button>' +
        "</section>"
      );
    }).join("");

    app.innerHTML =
      '<div class="view">' +
        '<header class="view-head week-head"><div><h1 class="view-title">' + short(monday) + " to " + short(sunday) + '</h1><p class="view-sub">' + year + ' weekly planner. <a href="#report">Weekly report</a> and <a href="#timetable">school timetable</a></p></div>' +
          '<div class="week-nav"><button type="button" id="wPrev" aria-label="Week before">\u2190</button><button type="button" id="wNow">This week</button><button type="button" id="wNext" aria-label="Week after">\u2192</button></div></header>' +
        '<div class="months" role="group" aria-label="Jump to a month">' + MONTHS.map(function (m, i) {
          return '<button type="button" data-month="' + i + '"' + (i === midMonth ? ' aria-current="true"' : "") + ">" + m + "</button>";
        }).join("") + "</div>" +
        '<section class="goals"><h2 class="section-title">This week I will</h2><ul>' +
          goals.map(function (g) {
            return '<li class="' + (g.done ? "is-done" : "") + '"><button type="button" class="check" role="checkbox" aria-checked="' + g.done + '" data-goal="' + esc(g.id) + '" aria-label="' + esc(g.text) + '" style="--c:var(--ember)"><span class="check-coin"><span class="check-front"></span><span class="check-back">' + UI.tickSvg + "</span></span></button><span>" + esc(g.text) + '</span><button type="button" class="x-btn" data-drop="' + esc(g.id) + '" aria-label="Remove: ' + esc(g.text) + '">\u00D7</button></li>';
          }).join("") + "</ul>" +
          (goals.length < 3
            ? '<form id="goalForm" class="inline-form"><label class="visually-hidden" for="goalText">New goal</label><input id="goalText" autocomplete="off" maxlength="80" placeholder="' + (goals.length ? "One more" : "e.g. finish Physics chapter 9") + '"><button class="mini-btn is-main" type="submit">Add</button></form>'
            : '<p class="field-hint">Three is enough for one week.</p>') +
        "</section>" +
        '<div class="days">' + days + "</div>" + reviewHtml(d, today) +
      "</div>";

    function on(id, fn) { document.getElementById(id).addEventListener("click", fn); }
    function each(sel, fn) { app.querySelectorAll(sel).forEach(function (el) { el.addEventListener("click", function () { fn(el); }); }); }
    function go(to) { monday = to; UI.redraw(); }
    on("wPrev", function () { go(P.addDays(monday, -7)); document.getElementById("wPrev").focus(); });
    on("wNext", function () { go(P.addDays(monday, 7)); document.getElementById("wNext").focus(); });
    on("wNow", function () { go(P.mondayOf(today)); });
    each("[data-month]", function (b) {
      // In December, "Jan" means the January that is coming.
      const y = midMonth - Number(b.dataset.month) > 5 ? year + 1 : year;
      const first = y + "-" + String(Number(b.dataset.month) + 1).padStart(2, "0") + "-04";   // the week with the 4th always belongs to that month
      go(P.mondayOf(first));
    });
    each("[data-hw]", function (b) { UI.openHomeworkSheet(b.dataset.hw); });
    each("[data-date]", function (b) { UI.openDateSheet(UI.allDates().find(function (e) { return e.id === b.dataset.date; })); });
    each("[data-day]", function (b) { UI.openAddSheet({ due: b.dataset.day }); });

    // Change the newest list, in case another window changed it too.
    function changeGoals(fn) {
      return StudyData.getPlanner().then(function (x) { return StudyData.saveGoals(monday, fn(x.goals[monday] || [])); }).then(UI.reload);
    }
    each("[data-goal]", function (b) { changeGoals(function (list) { return list.map(function (g) { return g.id === b.dataset.goal ? Object.assign({}, g, { done: !g.done }) : g; }); }); });
    each("[data-drop]", function (b) { changeGoals(function (list) { return list.filter(function (g) { return g.id !== b.dataset.drop; }); }); });
    const form = document.getElementById("goalForm");
    if (form) form.addEventListener("submit", function (e) {
      e.preventDefault();
      const text = document.getElementById("goalText").value.trim();
      if (!text) return;
      document.getElementById("goalText").value = "";
      changeGoals(function (list) { return list.concat({ id: Date.now().toString(36), text: text, done: false }); }).then(function () {
        const again = document.getElementById("goalText");
        if (again) again.focus();
      });
    });
  };
})();
