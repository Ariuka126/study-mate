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
    return data.subjects[id] || { id: id, name: "General", short: "", colour: "#A5ADCB" };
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
        backupRowHtml() +
      "</div>";

    wireTilt(document.getElementById("journal"));
    wireBackupRow(app);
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
  // Quick add: understand "tomorrow", "friday", "in 3 days" typed at the end
  // ---------------------------------------------------------------------------
  const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
  const SUBJECT_WORDS = [
    [/\bphys/i, "phys"], [/\bchem/i, "chem"], [/\b(p1|pure)\b/i, "p1"], [/\b(s1|stat)/i, "s1"],
    [/\b(cs|computer|pseudocode)\b/i, "cs"], [/\bscript\b|бичиг/i, "ms"], [/\bmongol/i, "mlang"],
    [/\b(hsk|chinese|hanzi)\b/i, "hsk"], [/\benglish\b/i, "eng"], [/\b(gp|global)\b/i, "gp"], [/\bmaths?\b/i, "p1"],
  ];

  // Returns { title, due, said } where "said" is the date words we understood.
  function readQuickText(text) {
    let rest = text.trim();
    let offset = null;
    let said = "";
    const today = startOfToday();
    let m;

    if ((m = rest.match(/\s*\b(today|tonight)$/i))) offset = 0;
    else if ((m = rest.match(/\s*\b(tomorrow|tmrw|tmr)$/i))) offset = 1;
    else if ((m = rest.match(/\s*\bin\s+(\d{1,2})\s+days?$/i))) offset = Number(m[1]);
    else if ((m = rest.match(/\s*\b(?:next\s+)?(mon|tue|wed|thu|fri|sat|sun)[a-z]*$/i))) {
      const target = WEEKDAYS.indexOf(m[1].toLowerCase());
      offset = (target - weekdayIndex(today) + 7) % 7 || 7;   // always the next one, never today
    }
    if (m) {
      said = m[0].trim();
      rest = rest.slice(0, rest.length - m[0].length).replace(/\s+(due|by|for|on)$/i, "").trim();
    }
    let due = null;
    if (offset !== null) {
      const d = new Date(today);
      d.setDate(d.getDate() + offset);
      due = toISODate(d);
    }
    return { title: rest, due: due, said: said };
  }

  function guessSubject(text) {
    const hit = SUBJECT_WORDS.find(function (pair) { return pair[0].test(text); });
    return hit ? hit[1] : null;
  }

  function friendlyDue(iso) {
    const n = daysFromToday(iso);
    const long = parseISODate(iso).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
    if (n === 0) return "due today";
    if (n === 1) return "due tomorrow, " + long;
    return "due " + long;
  }

  // ---------------------------------------------------------------------------
  // Screen: Homework
  // ---------------------------------------------------------------------------
  let quickSubject = null;     // the subject chip you picked last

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
      html += '<div class="empty"><p class="empty-lead">All done.</p><p>Type new homework in the box above.</p></div>';
    }
    if (done.length) {
      html += '<h2 class="section-title">Done<span class="count">' + done.length + "</span></h2>" +
        '<ul class="tasks">' + done.map(function (h) { return taskRow(h); }).join("") + "</ul>";
    }

    const choices = ["phys", "chem", "p1", "s1", "cs", "gp", "ms", "mlang", "hsk", "eng"];
    const chips = choices.map(function (id) {
      const s = subject(id);
      return '<button type="button" class="subject-pick" role="radio" aria-checked="' + (id === quickSubject) + '" data-subject="' + id + '" style="--c:' + s.colour + '">' +
        '<span class="dot"></span>' + esc(s.name) + "</button>";
    }).join("");

    app.innerHTML =
      '<div class="view">' +
        '<header class="view-head"><h1 class="view-title">Homework</h1><p class="view-sub">' + plural(open.length, "thing") + " to do.</p></header>" +
        '<form class="quick" id="quick" novalidate>' +
          '<label class="visually-hidden" for="quickText">New homework</label>' +
          '<div class="quick-row">' +
            '<input id="quickText" autocomplete="off" enterkeyhint="done" placeholder="Exercise 5B, friday">' +
            '<span class="quick-date" title="Pick a date">' +
              '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>' +
              '<input id="quickDate" type="date" aria-label="Pick a due date instead">' +
            "</span>" +
          "</div>" +
          '<div class="quick-subjects" role="radiogroup" aria-label="Subject">' + chips + "</div>" +
          '<div class="quick-foot">' +
            '<p class="quick-preview" id="quickPreview" aria-live="polite"></p>' +
            '<button class="quick-add" type="submit">Add</button>' +
          "</div>" +
        "</form>" +
        html +
      "</div>";

    wireChecks(app);
    wireQuickAdd();
  }

  function wireQuickAdd() {
    const form = document.getElementById("quick");
    const text = document.getElementById("quickText");
    const dateInput = document.getElementById("quickDate");
    const preview = document.getElementById("quickPreview");
    let pickedDate = null;

    function current() {
      const read = readQuickText(text.value);
      const subj = quickSubject || guessSubject(text.value);
      const due = pickedDate || read.due || null;
      return { title: read.title, subject: subj, due: due, said: read.said };
    }

    function update() {
      const c = current();
      const dueText = c.due ? friendlyDue(c.due) : "due tomorrow unless you type a day";
      if (!text.value.trim()) {
        preview.textContent = "Type what's due, then a day like \u201Ctomorrow\u201D or \u201Cfriday\u201D.";
        preview.classList.remove("is-ready");
        return;
      }
      preview.textContent = (c.subject ? subject(c.subject).name : "Pick a subject") + ", " + dueText + ".";
      preview.classList.toggle("is-ready", Boolean(c.subject && c.title));
      app.querySelectorAll(".subject-pick").forEach(function (b) {
        b.classList.toggle("is-guess", !quickSubject && b.dataset.subject === c.subject);
      });
    }

    app.querySelectorAll(".subject-pick").forEach(function (b) {
      b.addEventListener("click", function () {
        const on = b.getAttribute("aria-checked") !== "true";
        app.querySelectorAll(".subject-pick").forEach(function (o) { o.setAttribute("aria-checked", "false"); });
        b.setAttribute("aria-checked", String(on));
        quickSubject = on ? b.dataset.subject : null;
        update();
      });
    });
    text.addEventListener("input", update);
    dateInput.addEventListener("change", function () {
      pickedDate = dateInput.value || null;
      update();
    });

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      const c = current();
      if (!c.title) { preview.textContent = "Type what the homework is first."; text.focus(); return; }
      if (!c.subject) { preview.textContent = "Pick a subject below."; return; }
      let due = c.due;
      if (!due) {
        const t = startOfToday();
        t.setDate(t.getDate() + 1);
        due = toISODate(t);
      }
      StudyData.addHomework({ title: c.title, subject: c.subject, due: due }).then(function (created) {
        return StudyData.getHomework().then(function (list) {
          data.homework = list;
          renderHomework(created.id);
          app.firstElementChild.style.animation = "none";
          toast("Added to " + subject(c.subject).name + ", " + friendlyDue(due) + ".");
        });
      });
    });

    update();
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

  function countdownRow(e, featuredId) {
    const isDeadline = e.kind === "deadline";
    const colour = e.subject ? subject(e.subject).colour : (isDeadline ? "var(--lamp)" : "#A5ADCB");
    return '<li><button class="exam' + (isDeadline ? " is-deadline" : "") + '" style="--c:' + colour + '" data-exam="' + esc(e.id) + '" aria-pressed="' + (e.id === featuredId) + '">' +
      '<span class="lesson-rule"></span>' +
      '<span><span class="exam-name">' + esc(e.name) + '</span><span class="exam-date">' + esc(longDate(e.date)) + "</span></span>" +
      '<span class="exam-days">' + e.days + "<small>" + (e.days === 1 ? "day" : "days") + "</small></span>" +
      "</button></li>";
  }

  function renderExams() {
    function upcoming(list, kind) {
      return list
        .map(function (e) { return Object.assign({ days: daysFromToday(e.date), kind: kind }, e); })
        .filter(function (e) { return e.days >= 0; })
        .sort(function (a, b) { return a.days - b.days; });
    }
    const exams = upcoming(data.exams, "exam");
    const deadlines = upcoming(data.deadlines, "deadline");
    const everything = exams.concat(deadlines).sort(function (a, b) { return a.days - b.days; });

    if (!everything.length) {
      app.innerHTML = '<div class="view"><header class="view-head"><h1 class="view-title">Countdown</h1></header>' +
        '<div class="empty"><p class="empty-lead">Nothing coming up.</p><p>Exams and deadlines you add will count down here.</p></div></div>';
      return;
    }

    const featured = everything.find(function (e) { return e.id === featuredExamId; }) || everything[0];
    featuredExamId = featured.id;
    const value = String(featured.days).padStart(2, "0");
    let unit = featured.days === 1 ? "day until" : "days until";
    if (featured.days === 0) unit = "It's today";

    app.innerHTML =
      '<div class="view">' +
        '<header class="view-head"><h1 class="view-title">Countdown</h1></header>' +
        '<section class="countdown" aria-live="polite">' +
          flapsHtml(value, lastFlapValue) +
          '<p class="countdown-unit">' + unit + "</p>" +
          '<h2 class="countdown-name">' + esc(featured.name) + "</h2>" +
          '<p class="countdown-date">' + esc(longDate(featured.date)) + "</p>" +
        "</section>" +
        (deadlines.length
          ? '<h2 class="section-title">Scholarship plan<span class="count">' + plural(deadlines.length, "deadline") + "</span></h2>" +
            '<ul class="exam-list">' + deadlines.map(function (e) { return countdownRow(e, featured.id); }).join("") + "</ul>"
          : "") +
        (exams.length
          ? '<h2 class="section-title">Exams<span class="count">' + plural(exams.length, "exam") + "</span></h2>" +
            '<ul class="exam-list">' + exams.map(function (e) { return countdownRow(e, featured.id); }).join("") + "</ul>"
          : "") +
        '<p class="note">Tap any row to count down to it. All dates here are samples until you know the real ones.</p>' +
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
  // Backup: save all your data to a file, and load it back
  // ---------------------------------------------------------------------------
  // Why: your iPhone keeps this app's data inside Safari's storage. If the
  // phone runs very low on space, if you clear Safari's website data, or if
  // you delete the app from your home screen, that data can disappear.
  // A backup file in the Files app (or iCloud Drive) is your safety copy.

  function ago(isoTime) {
    const days = Math.floor((Date.now() - new Date(isoTime).getTime()) / 86400000);
    if (days <= 0) return "today";
    if (days === 1) return "yesterday";
    return days + " days ago";
  }

  function backupStatus() {
    if (!data.lastBackup) return "No backup yet.";
    return "Last backup " + ago(data.lastBackup) + ".";
  }

  // A quiet row at the bottom of Today. It glows when a backup is overdue.
  function backupRowHtml() {
    const old = !data.lastBackup || Date.now() - new Date(data.lastBackup).getTime() > 7 * 86400000;
    const warn = StudyData.canSave() ? "" :
      '<p class="save-warning" role="alert">This browser is not letting Study Mate save. Anything you change will be lost when you close it. Export a backup now.</p>';
    return warn +
      '<button class="data-row' + (old ? " is-due" : "") + '" id="backupRow" type="button">' +
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5v11M7.5 10l4.5 4.5 4.5-4.5M4.5 16.5v2a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-2"/></svg>' +
        '<span><b>Backup</b><small>' + esc(backupStatus()) + (old ? " Time to save a copy." : "") + "</small></span>" +
      "</button>";
  }

  function wireBackupRow(root) {
    const row = root.querySelector("#backupRow");
    if (row) row.addEventListener("click", openBackupSheet);
  }

  function openBackupSheet() {
    openSheet(
      '<h2 id="sheetTitle">Backup</h2>' +
      '<p class="sheet-text">Your homework, timetable, dates and timer settings are saved only on this phone. ' +
        "iOS can clear them, for example when the phone is low on space or if you delete the app from the home screen. " +
        "Save a backup file to the Files app about once a week.</p>" +
      '<p class="sheet-text"><b>' + esc(backupStatus()) + "</b></p>" +
      '<button class="btn" id="exportBtn" type="button">Export backup</button>' +
      '<label class="btn quiet file-btn">Import backup' +
        '<input id="importFile" type="file" accept=".json,application/json"></label>' +
      '<p class="field-error" id="backupMsg" role="status"></p>' +
      '<button class="btn quiet" data-close type="button">Close</button>'
    );
    document.getElementById("exportBtn").addEventListener("click", exportBackup);
    document.getElementById("importFile").addEventListener("change", function (e) {
      const file = e.target.files && e.target.files[0];
      if (file) readBackupFile(file);
    });
  }

  function exportBackup() {
    StudyData.exportBackup().then(function (b) {
      data.lastBackup = new Date().toISOString();
      const file = new File([b.text], b.filename, { type: "application/json" });
      // On iPhone, the Share menu lets you "Save to Files". Elsewhere, download.
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        return navigator.share({ files: [file], title: "Study Mate backup" }).then(function () {
          backupDone();
        }).catch(function (err) {
          if (err && err.name === "AbortError") return;   // you closed the Share menu
          downloadFile(file);
        });
      }
      downloadFile(file);
    });
  }

  function downloadFile(file) {
    const url = URL.createObjectURL(file);
    const a = document.createElement("a");
    a.href = url;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
    backupDone();
  }

  function backupDone() {
    closeSheet();
    toast("Backup saved. Keep the file somewhere safe.");
    if (currentTab === "today") show();
  }

  function readBackupFile(file) {
    const msg = document.getElementById("backupMsg");
    const reader = new FileReader();
    reader.onload = function () {
      const text = String(reader.result);
      StudyData.checkBackup(text).then(function (info) {
        openSheet(
          '<h2 id="sheetTitle">Replace your data?</h2>' +
          '<p class="sheet-text">This backup has ' + plural(info.homework, "homework item") + ", " +
            plural(info.exams, "exam") + " and " + plural(info.deadlines, "deadline") +
            (info.savedAt ? ", saved on " + esc(new Date(info.savedAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })) : "") + ".</p>" +
          '<p class="sheet-text">Everything in the app now will be replaced by the backup. This cannot be undone.</p>' +
          '<button class="btn" id="confirmImport" type="button">Replace my data</button>' +
          '<button class="btn quiet" data-close type="button">Cancel</button>'
        );
        document.getElementById("confirmImport").addEventListener("click", function () {
          StudyData.importBackup(text).then(loadAll).then(function () {
            closeSheet();
            show();
            toast("Backup loaded.");
          }).catch(function (err) {
            toast(err.message);
          });
        });
      }).catch(function (err) {
        if (msg) msg.textContent = err.message;
      });
    };
    reader.onerror = function () { if (msg) msg.textContent = "That file could not be read."; };
    reader.readAsText(file);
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
  // loadAll() asks data.js for everything. We call it when the app opens,
  // and again after a backup is imported, so every screen shows the new data.
  function loadAll() {
    return Promise.all([
      StudyData.getSubjects(),
      StudyData.getPeriods(),
      StudyData.getTimetable(),
      StudyData.getHomework(),
      StudyData.getExams(),
      StudyData.getAfterSchool(),
      StudyData.getDeadlines(),
      StudyData.getTimerSettings(),
      StudyData.getLastBackup(),
    ]).then(function (r) {
      const subjects = {};
      r[0].forEach(function (s) { subjects[s.id] = s; });
      data = {
        subjects: subjects, periods: r[1], timetable: r[2], homework: r[3], exams: r[4],
        afterSchool: r[5], deadlines: r[6], timerSettings: r[7], lastBackup: r[8],
      };
    });
  }

  loadAll().then(show).catch(function (err) {
    console.error(err);
    app.innerHTML =
      '<div class="view load-error"><h1 class="view-title">Your study data did not load.</h1>' +
      '<p class="view-sub">Close the app and open it again. If this keeps happening, the data file has a mistake in it.</p></div>';
  });
})();
