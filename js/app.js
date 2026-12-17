/*
  app.js — draws the screens and reacts to taps.

  It never stores data itself. It always asks js/data.js (StudyData),
  so the place where data is kept can change later without touching this file.
*/

(function () {
  "use strict";

  const app = document.getElementById("app");
  const sheet = document.getElementById("sheet");
  const backdrop = document.getElementById("sheetBackdrop");
  const toastEl = document.getElementById("toast");

  const TABS = ["today", "week", "homework", "exams", "timer"];
  const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  let data = null;            // everything loaded from StudyData
  let currentTab = null;
  let featuredExamId = null;  // which exam the big countdown shows
  let lastFlapValue = "";     // so the flaps can turn from the old number
  let clockTimer = null;

  // ---------------------------------------------------------------------------
  // Small helpers
  // ---------------------------------------------------------------------------
  function esc(text) {
    return String(text).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }

  function startOfToday() {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }
  function parseISODate(iso) {            // "2027-03-20" -> local midnight
    const parts = iso.split("-").map(Number);
    return new Date(parts[0], parts[1] - 1, parts[2]);
  }
  function toISODate(d) {
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  function daysFromToday(iso) {
    return Math.round((parseISODate(iso) - startOfToday()) / 86400000);
  }
  function minutes(hhmm) {                // "08:15" -> 495
    const p = hhmm.split(":").map(Number);
    return p[0] * 60 + p[1];
  }
  function nowMinutes() {
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  }
  function weekdayIndex(date) {           // Monday = 0 … Sunday = 6
    return (date.getDay() + 6) % 7;
  }
  function longDate(iso) {
    return parseISODate(iso).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  }
  function dueLabel(iso) {
    const n = daysFromToday(iso);
    if (n === 0) return "Due today";
    if (n === 1) return "Due tomorrow";
    if (n === -1) return "Was due yesterday";
    if (n < -1) return "Was due " + (-n) + " days ago";
    if (n < 7) return "Due " + parseISODate(iso).toLocaleDateString("en-GB", { weekday: "long" });
    return "Due " + parseISODate(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  }
  function subject(id) {
    return data.subjects[id] || { id: id, name: "General", short: "", colour: "#8F877B" };
  }
  function plural(n, word) {
    return n + " " + word + (n === 1 ? "" : "s");
  }

  function toast(message) {
    toastEl.textContent = message;
    toastEl.classList.add("is-on");
    clearTimeout(toast.t);
    toast.t = setTimeout(function () { toastEl.classList.remove("is-on"); }, 2600);
  }

  // Join back-to-back periods of the same subject into one "double lesson".
  function lessonBlocks(dayIndex) {
    const day = data.timetable[dayIndex] || [];
    const blocks = [];
    day.forEach(function (lesson, i) {
      if (!lesson) return;
      const p = data.periods[i];
      const prev = blocks[blocks.length - 1];
      if (prev && prev.subject === lesson.subject && prev.lastIndex === i - 1 && prev.end === p.start) {
        prev.end = p.end;
        prev.lastIndex = i;
        prev.span += 1;
      } else {
        blocks.push({ subject: lesson.subject, room: lesson.room, start: p.start, end: p.end, firstIndex: i, lastIndex: i, span: 1, day: dayIndex });
      }
    });
    return blocks;
  }

  // ---------------------------------------------------------------------------
  // Homework row (shared by Today and Homework)
  // ---------------------------------------------------------------------------
  const tickSvg = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7"/></svg>';

  function taskRow(h, isNew) {
    const s = subject(h.subject);
    const late = !h.done && daysFromToday(h.due) < 0;
    return (
      '<li class="task' + (h.done ? " is-done" : "") + (isNew ? " is-new" : "") + '" style="--c:' + s.colour + '" data-id="' + esc(h.id) + '">' +
        '<button class="check" role="checkbox" aria-checked="' + h.done + '" aria-label="Done: ' + esc(h.title) + '">' +
          '<span class="check-coin"><span class="check-front"></span><span class="check-back">' + tickSvg + "</span></span>" +
        "</button>" +
        "<div>" +
          '<div class="task-title">' + esc(h.title) + "</div>" +
          '<div class="task-meta"><span class="dot"></span>' + esc(s.name) +
            '<span class="task-due' + (late ? " is-late" : "") + '">' + esc(dueLabel(h.due)) + "</span></div>" +
        "</div>" +
      "</li>"
    );
  }

  function wireChecks(root) {
    root.querySelectorAll(".check").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const row = btn.closest(".task");
        const done = btn.getAttribute("aria-checked") !== "true";
        btn.setAttribute("aria-checked", String(done));
        row.classList.toggle("is-done", done);
        StudyData.setHomeworkDone(row.dataset.id, done).then(function () {
          return StudyData.getHomework();
        }).then(function (list) {
          data.homework = list;
        });
        if (done && navigator.vibrate) navigator.vibrate(8);
      });
    });
  }

  // ---------------------------------------------------------------------------
  // Screen: Today
  // ---------------------------------------------------------------------------
  function renderToday() {
    const today = new Date();
    const dayIndex = weekdayIndex(today);
    const isSchoolDay = dayIndex < 5;
    const blocks = isSchoolDay ? lessonBlocks(dayIndex) : [];
    const now = nowMinutes();

    const due = data.homework
      .filter(function (h) { return !h.done && daysFromToday(h.due) <= 1; })
      .sort(function (a, b) { return a.due < b.due ? -1 : 1; });

    const left = blocks.filter(function (b) { return minutes(b.end) > now; }).length;
    let summary;
    if (!isSchoolDay) summary = "No school today.";
    else if (left === 0) summary = "Classes are done for today.";
    else summary = "<strong>" + plural(left, "lesson") + "</strong> still to go.";
    summary += " <strong>" + plural(due.length, "thing") + "</strong> due by tomorrow.";

    let lessonsHtml = "";
    if (!isSchoolDay) {
      const monday = lessonBlocks(0)[0];
      lessonsHtml =
        '<div class="empty"><p class="empty-lead">A free day.</p>' +
        "<p>Monday starts with " + esc(subject(monday.subject).name) + " at " + monday.start + ".</p></div>";
    } else {
      lessonsHtml = '<ul class="lessons">';
      blocks.forEach(function (b, i) {
        const s = subject(b.subject);
        const start = minutes(b.start), end = minutes(b.end);
        const isNow = now >= start && now < end;
        const isPast = now >= end;
        const pct = isNow ? Math.round(((now - start) / (end - start)) * 100) : 0;
        const prev = blocks[i - 1];
        if (prev && data.periods[prev.lastIndex].after) {
          lessonsHtml += '<li class="gap-row">' + esc(data.periods[prev.lastIndex].after) + "</li>";
        }
        lessonsHtml +=
          "<li>" +
          '<button class="lesson' + (isNow ? " is-now" : "") + (isPast ? " is-past" : "") + '" style="--c:' + s.colour + '" data-day="' + b.day + '" data-first="' + b.firstIndex + '">' +
            '<span class="lesson-time"><b>' + b.start + "</b>" + b.end + "</span>" +
            '<span class="lesson-rule"></span>' +
            "<span>" +
              '<span class="lesson-name">' + esc(s.name) + (isNow ? '<span class="now-tag">Now</span>' : "") + "</span><br>" +
              '<span class="lesson-meta">' + esc(b.room) + (b.span > 1 ? ", double lesson" : "") + "</span>" +
              (isNow ? '<span class="lesson-progress" style="--p:' + pct + '%"></span>' : "") +
            "</span>" +
            (s.script ? '<span class="lesson-script" lang="mn-Mong">' + s.script + "</span>" : "<span></span>") +
          "</button></li>";
      });
      const a = data.afterSchool;
      const aNow = now >= minutes(a.start) && now < minutes(a.start) + 120;
      lessonsHtml +=
        '<li><div class="lesson is-after' + (aNow ? " is-now" : "") + '">' +
          '<span class="lesson-time"><b>' + a.start + "</b>after school</span>" +
          '<span class="lesson-rule"></span>' +
          '<span><span class="lesson-name">' + esc(a.label) + (aNow ? '<span class="now-tag">Now</span>' : "") + "</span><br>" +
          '<span class="lesson-meta">' + esc(a.place) + "</span></span><span></span>" +
        "</div></li>";
      lessonsHtml += "</ul>";
    }

    const dueHtml = due.length
      ? '<ul class="tasks">' + due.map(function (h) { return taskRow(h); }).join("") + "</ul>"
      : '<div class="empty"><p class="empty-lead">Nothing due today or tomorrow.</p><p>Enjoy the quiet, or get ahead on something.</p></div>';

    app.innerHTML =
      '<div class="view">' +
        '<header class="journal" id="journal">' +
          '<p class="journal-weekday">' + DAY_NAMES[dayIndex] + "</p>" +
          '<h1 class="journal-date"><span class="journal-day">' + today.getDate() + '</span><span class="journal-month">' +
            today.toLocaleDateString("en-GB", { month: "long" }) + "</span></h1>" +
          '<p class="journal-summary">' + summary + "</p>" +
        "</header>" +
        '<h2 class="section-title">Classes</h2>' + lessonsHtml +
        '<h2 class="section-title">Due soon <a class="section-link" href="#homework">All homework</a></h2>' + dueHtml +
      "</div>";

    wireTilt(document.getElementById("journal"));
    wireChecks(app);
    wireLessonButtons(app);
  }

  // The journal page leans toward your finger, like a card in your hand.
  function wireTilt(el) {
    if (!el || reduceMotion) return;
    function move(e) {
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      el.classList.add("is-tilting");
      el.style.setProperty("--ry", (x * 16).toFixed(2) + "deg");
      el.style.setProperty("--rx", (-y * 12).toFixed(2) + "deg");
      el.style.setProperty("--mx", ((x + 0.5) * 100).toFixed(1) + "%");
      el.style.setProperty("--my", ((y + 0.5) * 100).toFixed(1) + "%");
    }
    function reset() {
      el.classList.remove("is-tilting");
      el.style.setProperty("--rx", "0deg");
      el.style.setProperty("--ry", "0deg");
    }
    el.addEventListener("pointerdown", move);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", reset);
    el.addEventListener("pointercancel", reset);
    el.addEventListener("pointerleave", reset);
  }

  // ---------------------------------------------------------------------------
  // Screen: Timetable
  // ---------------------------------------------------------------------------
  function gridRowFor(periodIndex) {
    // Row 1 is the day names. A lunch row sits after the period marked "after: Lunch".
    let row = periodIndex + 2;
    for (let i = 0; i < periodIndex; i++) if (data.periods[i].after) row += 1;
    return row;
  }

  function renderWeek() {
    const todayIdx = weekdayIndex(new Date());
    const now = nowMinutes();
    const monday = startOfToday();
    monday.setDate(monday.getDate() - todayIdx);

    // Lesson rows are at least 46px tall; the day-name and lunch rows fit their text.
    const rows = ["auto"];
    data.periods.forEach(function (p) {
      rows.push("minmax(46px, auto)");
      if (p.after) rows.push("auto");
    });
    let html = '<div class="week" aria-label="Weekly timetable" style="grid-template-rows:' + rows.join(" ") + '"><div></div>';
    for (let d = 0; d < 5; d++) {
      const date = new Date(monday);
      date.setDate(monday.getDate() + d);
      html += '<div class="week-day' + (d === todayIdx ? " is-today" : "") + '">' + DAY_NAMES[d].slice(0, 3) + "<b>" + date.getDate() + "</b></div>";
    }

    data.periods.forEach(function (p, i) {
      html += '<div class="week-time" style="grid-column:1;grid-row:' + gridRowFor(i) + '">' + p.start + "</div>";
      if (p.after) {
        html += '<div class="week-lunch" style="grid-row:' + (gridRowFor(i) + 1) + '">' + esc(p.after) + "</div>";
      }
    });

    let n = 0;
    for (let d = 0; d < 5; d++) {
      const filled = {};
      lessonBlocks(d).forEach(function (b) {
        const s = subject(b.subject);
        const isNow = d === todayIdx && now >= minutes(b.start) && now < minutes(b.end);
        for (let k = b.firstIndex; k <= b.lastIndex; k++) filled[k] = true;
        html +=
          '<button class="cell' + (d === todayIdx ? " is-today-col" : "") + (isNow ? " is-now" : "") + '" style="--c:' + s.colour +
          ";--i:" + (n++) + ";grid-column:" + (d + 2) + ";grid-row:" + gridRowFor(b.firstIndex) + " / span " + b.span +
          '" data-day="' + d + '" data-first="' + b.firstIndex + '" aria-label="' + esc(DAY_NAMES[d] + ", " + b.start + ", " + s.name) + '">' +
          esc(s.short) + "<small>" + esc(b.room.replace(/^Room /, "")) + "</small></button>";
      });
      data.periods.forEach(function (p, i) {
        if (!filled[i]) {
          html += '<div class="cell is-free" style="--i:' + (n++) + ";grid-column:" + (d + 2) + ";grid-row:" + gridRowFor(i) + '" aria-label="Free"></div>';
        }
      });
    }
    html += "</div>";

    const used = {};
    data.timetable.forEach(function (day) { day.forEach(function (l) { if (l) used[l.subject] = true; }); });
    // Only explain short names that are not obvious from the full name.
    const legend = Object.keys(used).filter(function (id) {
      const s = subject(id);
      return id === "mlang" || s.name.toLowerCase().indexOf(s.short.toLowerCase()) !== 0;
    }).map(function (id) {
      const s = subject(id);
      return '<li style="--c:' + s.colour + '"><span class="dot"></span>' + esc(s.short) + " is " + esc(s.name) + "</li>";
    }).join("");

    app.innerHTML =
      '<div class="view">' +
        '<header class="view-head"><h1 class="view-title">Timetable</h1><p class="view-sub">Class 11C, the same every week. Tap a lesson for details.</p></header>' +
        '<div class="week-wrap">' + html + "</div>" +
        '<p class="after-note">From ' + data.afterSchool.start + ": " + esc(data.afterSchool.label.toLowerCase()) + " in the " + esc(data.afterSchool.place.toLowerCase()) + ".</p>" +
        '<ul class="legend">' + legend + "</ul>" +
      "</div>";

    wireLessonButtons(app);
  }

  // Tapping any lesson (Today row or grid cell) opens its details.
  function wireLessonButtons(root) {
    root.querySelectorAll("[data-day][data-first]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const day = Number(btn.dataset.day);
        const first = Number(btn.dataset.first);
        const block = lessonBlocks(day).find(function (b) { return b.firstIndex === first; });
        if (!block) return;
        if (btn.classList.contains("cell")) {
          btn.classList.add("is-lifted");
          setTimeout(function () { btn.classList.remove("is-lifted"); }, 420);
        }
        openLessonSheet(block);
      });
    });
  }

  function openLessonSheet(b) {
    const s = subject(b.subject);
    const also = data.timetable.reduce(function (count, day) {
      return count + day.filter(function (l) { return l && l.subject === b.subject; }).length;
    }, 0);
    openSheet(
      (s.script ? '<div class="detail-script" lang="mn-Mong" style="--c:' + s.colour + '">' + s.script + "</div>" : "") +
      '<h2 id="sheetTitle">' + esc(s.name) + "</h2>" +
      '<dl class="detail-list">' +
        "<dt>Day</dt><dd>" + DAY_NAMES[b.day] + "</dd>" +
        "<dt>Time</dt><dd>" + b.start + " to " + b.end + (b.span > 1 ? " (double lesson)" : "") + "</dd>" +
        "<dt>Room</dt><dd>" + esc(b.room) + "</dd>" +
        "<dt>Each week</dt><dd>" + plural(also, "lesson") + "</dd>" +
      "</dl>" +
      (b.subject === "ms" ? '<p class="view-sub" style="margin:0 0 18px">Practise writing the script in the Suriy app.</p>' : "") +
      '<button class="btn quiet" data-close>Close</button>'
    );
  }

  // ---------------------------------------------------------------------------
  // Screen: Homework
  // ---------------------------------------------------------------------------
  function renderHomework(newId) {
    const groups = [
      { title: "Overdue",   test: function (n) { return n < 0; } },
      { title: "Today",     test: function (n) { return n === 0; } },
      { title: "Tomorrow",  test: function (n) { return n === 1; } },
      { title: "This week", test: function (n) { return n > 1 && n < 7; } },
      { title: "Later",     test: function (n) { return n >= 7; } },
    ];
    const sorted = data.homework.slice().sort(function (a, b) { return a.due < b.due ? -1 : 1; });
    const open = sorted.filter(function (h) { return !h.done; });
    const done = sorted.filter(function (h) { return h.done; });

    let html = "";
    groups.forEach(function (g) {
      const items = open.filter(function (h) { return g.test(daysFromToday(h.due)); });
      if (!items.length) return;
      html += '<h2 class="section-title">' + g.title + '<span class="count">' + items.length + "</span></h2>" +
        '<ul class="tasks">' + items.map(function (h) { return taskRow(h, h.id === newId); }).join("") + "</ul>";
    });
    if (!open.length) {
      html += '<div class="empty"><p class="empty-lead">All done.</p><p>Tap the plus button to add new homework.</p></div>';
    }
    if (done.length) {
      html += '<h2 class="section-title">Done<span class="count">' + done.length + "</span></h2>" +
        '<ul class="tasks">' + done.map(function (h) { return taskRow(h); }).join("") + "</ul>";
    }

    app.innerHTML =
      '<div class="view">' +
        '<header class="view-head"><h1 class="view-title">Homework</h1><p class="view-sub">' + plural(open.length, "thing") + " to do.</p></header>" +
        html +
        '<button class="fab" id="addBtn" aria-label="Add homework"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></button>' +
      "</div>";

    wireChecks(app);
    document.getElementById("addBtn").addEventListener("click", openAddSheet);
  }

  function openAddSheet() {
    const choices = ["phys", "chem", "p1", "s1", "cs", "ms", "mlang", "hsk", "eng"];
    const tomorrow = startOfToday();
    tomorrow.setDate(tomorrow.getDate() + 1);

    openSheet(
      '<h2 id="sheetTitle">Add homework</h2>' +
      '<form id="addForm" novalidate>' +
        '<div class="field"><label for="hwTitle">What to do</label>' +
          '<input id="hwTitle" name="title" autocomplete="off" placeholder="For example: Exercise 5B, questions 1 to 6"></div>' +
        '<fieldset class="field"><legend>Subject</legend><div class="subject-picks" role="radiogroup">' +
          choices.map(function (id) {
            const s = subject(id);
            return '<button type="button" class="subject-pick" role="radio" aria-checked="false" data-subject="' + id + '" style="--c:' + s.colour + '">' +
              '<span class="dot"></span>' + esc(s.name) + "</button>";
          }).join("") +
        "</div></fieldset>" +
        '<div class="field"><label for="hwDue">Due</label><input id="hwDue" name="due" type="date" value="' + toISODate(tomorrow) + '"></div>' +
        '<p class="field-error" id="formError" role="alert"></p>' +
        '<button class="btn" type="submit">Add homework</button>' +
        '<button class="btn quiet" type="button" data-close>Cancel</button>' +
      "</form>"
    );

    let chosen = null;
    sheet.querySelectorAll(".subject-pick").forEach(function (b) {
      b.addEventListener("click", function () {
        sheet.querySelectorAll(".subject-pick").forEach(function (o) { o.setAttribute("aria-checked", "false"); });
        b.setAttribute("aria-checked", "true");
        chosen = b.dataset.subject;
      });
    });

    document.getElementById("addForm").addEventListener("submit", function (e) {
      e.preventDefault();
      const title = document.getElementById("hwTitle").value.trim();
      const due = document.getElementById("hwDue").value;
      const err = document.getElementById("formError");
      if (!title) { err.textContent = "Write what the homework is."; return; }
      if (!chosen) { err.textContent = "Pick a subject."; return; }
      if (!due) { err.textContent = "Pick a due date."; return; }

      StudyData.addHomework({ title: title, subject: chosen, due: due }).then(function (created) {
        return StudyData.getHomework().then(function (list) {
          data.homework = list;
          closeSheet();
          renderHomework(created.id);
          toast("Homework added. Saving for good comes in Phase 2.");
        });
      });
    });
  }

  // ---------------------------------------------------------------------------
  // Screen: Exams countdown
  // ---------------------------------------------------------------------------
  function flapsHtml(value, previous) {
    let html = '<div class="flaps" aria-hidden="true">';
    for (let i = 0; i < value.length; i++) {
      const digit = value[i];
      const old = previous.length === value.length ? previous[i] : "";
      const turning = old !== digit && !reduceMotion;
      html += '<div class="flap">' +
        '<div class="flap-half flap-top"><span>' + digit + "</span></div>" +
        '<div class="flap-half flap-bottom"><span>' + digit + "</span></div>" +
        (turning ? '<div class="flap-half flap-turn" style="--d:' + i + '"><span>' + old + "</span></div>" : "") +
        "</div>";
    }
    return html + "</div>";
  }

  function renderExams() {
    const upcoming = data.exams
      .map(function (e) { return Object.assign({ days: daysFromToday(e.date) }, e); })
      .filter(function (e) { return e.days >= 0; })
      .sort(function (a, b) { return a.days - b.days; });

    if (!upcoming.length) {
      app.innerHTML = '<div class="view"><header class="view-head"><h1 class="view-title">Exams</h1></header>' +
        '<div class="empty"><p class="empty-lead">No exams coming up.</p><p>Exam dates you add will count down here.</p></div></div>';
      return;
    }

    const featured = upcoming.find(function (e) { return e.id === featuredExamId; }) || upcoming[0];
    featuredExamId = featured.id;
    const value = String(featured.days).padStart(2, "0");

    const list = upcoming.map(function (e) {
      const s = e.subject ? subject(e.subject) : { colour: "#8F877B" };
      return '<li><button class="exam" style="--c:' + s.colour + '" data-exam="' + esc(e.id) + '" aria-pressed="' + (e.id === featured.id) + '">' +
        '<span class="lesson-rule"></span>' +
        "<span><span class=\"exam-name\">" + esc(e.name) + '</span><span class="exam-date">' + esc(longDate(e.date)) + "</span></span>" +
        '<span class="exam-days">' + e.days + "<small>" + (e.days === 1 ? "day" : "days") + "</small></span>" +
        "</button></li>";
    }).join("");

    app.innerHTML =
      '<div class="view">' +
        '<header class="view-head"><h1 class="view-title">Exams</h1></header>' +
        '<section class="countdown" aria-live="polite">' +
          flapsHtml(value, lastFlapValue) +
          '<p class="countdown-unit">' + (featured.days === 0 ? "It's today" : (featured.days === 1 ? "day until" : "days until")) + "</p>" +
          '<h2 class="countdown-name">' + esc(featured.name) + "</h2>" +
          '<p class="countdown-date">' + esc(longDate(featured.date)) + "</p>" +
        "</section>" +
        '<h2 class="section-title">Coming up<span class="count">Tap one to count down to it</span></h2>' +
        '<ul class="exam-list">' + list + "</ul>" +
        '<p class="note">These are sample dates. Send me your real exam dates and I will put them in.</p>' +
      "</div>";

    lastFlapValue = value;

    app.querySelectorAll("[data-exam]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (btn.dataset.exam === featuredExamId) return;
        featuredExamId = btn.dataset.exam;
        renderExams();
        app.firstElementChild.style.animation = "none";   // keep the page still; only the flaps move
        window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
      });
    });
  }

  // ---------------------------------------------------------------------------
  // Screen: Timer (placeholder until Phase 2)
  // ---------------------------------------------------------------------------
  function renderTimer() {
    app.innerHTML =
      '<div class="view">' +
        '<header class="view-head"><h1 class="view-title">Focus timer</h1></header>' +
        '<div class="timer-empty">' +
          '<div class="orbit" aria-hidden="true"><div class="orbit-ring"></div><div class="orbit-ring two"></div><div class="orbit-time">25:00</div></div>' +
          '<p class="empty-lead">The timer arrives in Phase 2.</p>' +
          "<p>You will choose how long to focus and how long to rest, then start a session here.</p>" +
        "</div>" +
      "</div>";
  }

  // ---------------------------------------------------------------------------
  // Sheet (slide-up panel)
  // ---------------------------------------------------------------------------
  let lastFocus = null;
  function openSheet(inner) {
    lastFocus = document.activeElement;
    sheet.innerHTML = '<div class="sheet-grip" aria-hidden="true"></div>' + inner;
    sheet.hidden = false;
    backdrop.hidden = false;
    sheet.classList.remove("is-closing");
    backdrop.classList.remove("is-closing");
    sheet.querySelectorAll("[data-close]").forEach(function (b) { b.addEventListener("click", closeSheet); });
    const first = sheet.querySelector("input, button");
    if (first && first.tagName === "INPUT") setTimeout(function () { first.focus(); }, 350);
    else if (first) first.focus({ preventScroll: true });
  }
  function closeSheet() {
    if (sheet.hidden) return;
    sheet.classList.add("is-closing");
    backdrop.classList.add("is-closing");
    setTimeout(function () {
      sheet.hidden = true;
      backdrop.hidden = true;
      sheet.innerHTML = "";
      if (lastFocus && document.contains(lastFocus)) lastFocus.focus({ preventScroll: true });
    }, reduceMotion ? 0 : 250);
  }
  backdrop.addEventListener("click", closeSheet);
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeSheet(); });

  // ---------------------------------------------------------------------------
  // Moving between screens
  // ---------------------------------------------------------------------------
  const renderers = { today: renderToday, week: renderWeek, homework: renderHomework, exams: renderExams, timer: renderTimer };

  function show() {
    const tab = (location.hash || "#today").slice(1);
    const name = renderers[tab] ? tab : "today";
    const goingBack = currentTab && TABS.indexOf(name) < TABS.indexOf(currentTab);
    if (name !== "exams") lastFlapValue = "";
    currentTab = name;
    closeSheet();

    document.querySelectorAll(".tabbar a").forEach(function (a) {
      if (a.dataset.tab === name) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });

    renderers[name]();
    if (goingBack && app.firstElementChild) app.firstElementChild.classList.add("from-left");
    window.scrollTo(0, 0);

    // Keep Today and Timetable current while the app stays open.
    clearInterval(clockTimer);
    if (name === "today" || name === "week") {
      clockTimer = setInterval(function () {
        if (sheet.hidden) {
          renderers[name]();
          if (app.firstElementChild) app.firstElementChild.style.animation = "none";
        }
      }, 60000);
    }
  }

  window.addEventListener("hashchange", show);

  // ---------------------------------------------------------------------------
  // Start: load everything, then draw
  // ---------------------------------------------------------------------------
  Promise.all([
    StudyData.getSubjects(),
    StudyData.getPeriods(),
    StudyData.getTimetable(),
    StudyData.getHomework(),
    StudyData.getExams(),
    StudyData.getAfterSchool(),
  ]).then(function (r) {
    const subjects = {};
    r[0].forEach(function (s) { subjects[s.id] = s; });
    data = { subjects: subjects, periods: r[1], timetable: r[2], homework: r[3], exams: r[4], afterSchool: r[5] };
    show();
  }).catch(function (err) {
    console.error(err);
    app.innerHTML =
      '<div class="view load-error"><h1 class="view-title">Your study data did not load.</h1>' +
      '<p class="view-sub">Close the app and open it again. If this keeps happening, the data file has a mistake in it.</p></div>';
  });
})();
