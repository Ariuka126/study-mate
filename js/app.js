/*
  app.js — the shared parts (buttons, panels, moving between screens) and the
  Homework, Timetable, Countdown and Timer screens. The other screens are in
  today.js, week.js, report.js, progress.js and plan.js; they use the helpers in window.StudyUI.

  It never stores data itself. It always asks js/data.js (StudyData),
  so the place where data is kept can change later without touching this file.
*/

(function () {
  "use strict";

  const app = document.getElementById("app");
  const sheet = document.getElementById("sheet");
  const backdrop = document.getElementById("sheetBackdrop");
  const toastEl = document.getElementById("toast");

  const TABS = ["today", "homework", "week", "report", "timer", "exams", "scores", "habits", "plan", "timetable", "more"];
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

  // "Today" lasts until 5 in the morning, the same as in planner.js. At 00:30
  // on Monday night, Tuesday's homework is still "due tomorrow".
  function startOfToday() { return parseISODate(Planner.clock(new Date()).day); }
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

  const bellSvg = '<svg class="bell" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15l1.5-2ZM10 20.5a2 2 0 0 0 4 0"/></svg>';

  // "2027-01-05T19:30" -> "19:30" if it is on the due day, otherwise "Mon 4 Jan, 19:30"
  function reminderLabel(h) {
    if (!h.reminder) return "";
    const parts = h.reminder.split("T");
    if (parts[0] === h.due) return parts[1];
    return parseISODate(parts[0]).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }) + ", " + parts[1];
  }

  function taskRow(h, isNew) {
    const s = subject(h.subject);
    const late = !h.done && daysFromToday(h.due) < 0;
    return (
      '<li class="task' + (h.done ? " is-done" : "") + (late ? " is-late" : "") + (isNew ? " is-new" : "") + '" style="--c:' + s.colour + '" data-id="' + esc(h.id) + '">' +
        '<button class="check" role="checkbox" aria-checked="' + h.done + '" aria-label="Done: ' + esc(h.title) + '">' +
          '<span class="check-coin"><span class="check-front"></span><span class="check-back">' + tickSvg + "</span></span>" +
        "</button>" +
        '<button class="task-open" type="button" aria-label="Edit: ' + esc(h.title) + '">' +
          '<span class="task-title">' + esc(h.title) + "</span>" +
          '<span class="task-meta"><span class="dot"></span>' + esc(s.name) +
            '<span class="task-due' + (late ? " is-late" : "") + '">' + esc(dueLabel(h.due)) + "</span>" +
            (h.reminder && !h.done ? '<span class="task-reminder">' + bellSvg + esc(reminderLabel(h)) + "</span>" : "") +
          "</span>" +
        "</button>" +
      "</li>"
    );
  }

  // Ticks and taps on homework rows (used on Today and Homework).
  function wireChecks(root) {
    root.querySelectorAll(".check").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const row = btn.closest(".task");
        const done = btn.getAttribute("aria-checked") !== "true";
        btn.setAttribute("aria-checked", String(done));
        row.classList.toggle("is-done", done);
        StudyData.setHomeworkDone(row.dataset.id, done).then(refreshHomework).then(function () {
          // Let the coin finish turning before Today makes a new plan.
          if (currentTab === "today" || currentTab === "week") setTimeout(function () { if (sheet.hidden) redraw(); }, 650);
        });
        if (done && navigator.vibrate) navigator.vibrate(8);
      });
    });
    root.querySelectorAll(".task-open").forEach(function (btn) {
      btn.addEventListener("click", function () {
        openHomeworkSheet(btn.closest(".task").dataset.id);
      });
    });
  }

  // Ask data.js for the latest homework list.
  function refreshHomework() {
    return StudyData.getHomework().then(function (list) { data.homework = list; });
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
    // Weeks start on Monday. On Saturday and Sunday, show the coming week.
    const monday = startOfToday();
    monday.setDate(monday.getDate() - todayIdx + (todayIdx > 4 ? 7 : 0));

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
        '<header class="view-head has-action"><h1 class="view-title">Timetable</h1><p class="view-sub">Class 11C, second term. Tap a lesson for details.</p>' +
          '<button class="head-btn" id="editTimetable" type="button">Edit</button></header>' +
        '<div class="week-wrap">' + html + "</div>" +
        '<ul class="legend">' + legend + "</ul>" +
      "</div>";

    wireLessonButtons(app);
    document.getElementById("editTimetable").addEventListener("click", function () {
      openTimetableEditor(todayIdx < 5 ? todayIdx : 0);
    });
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
      '<button class="btn quiet" id="changeLesson" type="button">Change ' + DAY_NAMES[b.day] + "'s lessons</button>" +
      '<button class="btn quiet" data-close>Close</button>'
    );
    document.getElementById("changeLesson").addEventListener("click", function () { openTimetableEditor(b.day); });
  }

  // ---------------------------------------------------------------------------
  // Timetable editor: change the subject and room of any lesson, by hand
  // ---------------------------------------------------------------------------
  // You edit a "draft" copy. Nothing is saved until you tap Save.
  function openTimetableEditor(startDay) {
    let draft = JSON.parse(JSON.stringify(data.timetable));
    let day = startDay;
    const choices = Object.keys(data.subjects);

    // The room a subject usually uses, so picking it fills the room for you.
    function usualRoom(subjectId) {
      const counts = {};
      draft.concat(data.timetable).forEach(function (d) {
        d.forEach(function (l) { if (l && l.subject === subjectId && l.room) counts[l.room] = (counts[l.room] || 0) + 1; });
      });
      return Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a]; })[0] || "";
    }

    openSheet(
      '<h2 id="sheetTitle">Edit timetable</h2>' +
      '<div class="day-tabs" role="tablist" aria-label="Day">' +
        DAY_NAMES.slice(0, 5).map(function (n, i) {
          return '<button type="button" role="tab" class="day-tab" data-day="' + i + '" aria-selected="' + (i === day) + '">' + n.slice(0, 3) + "</button>";
        }).join("") +
      "</div>" +
      '<div id="ttBody"></div>' +
      '<p class="field-hint tt-hint">The same lessons repeat every week. Pick “Free” for an empty period.</p>' +
      '<button class="btn" id="ttSave" type="button">Save timetable</button>' +
      '<button class="btn quiet" data-close type="button">Cancel</button>'
    );

    function drawDay() {
      sheet.querySelectorAll(".day-tab").forEach(function (t) { t.setAttribute("aria-selected", String(Number(t.dataset.day) === day)); });
      // A day may be shorter than the list of periods; treat missing ones as free.
      let html = "";
      data.periods.forEach(function (p, i) {
        const lesson = draft[day][i] || null;
        const subj = lesson ? lesson.subject : "";
        html += '<div class="tt-row" style="--c:' + (subj ? subject(subj).colour : "transparent") + '">' +
          '<span class="tt-time"><b>' + p.start + "</b>" + p.end + "</span>" +
          '<select class="tt-subject" data-i="' + i + '" aria-label="' + esc(DAY_NAMES[day] + " " + p.start + " subject") + '">' +
            '<option value="">Free</option>' +
            choices.map(function (id) {
              return '<option value="' + id + '"' + (id === subj ? " selected" : "") + ">" + esc(subject(id).name) + "</option>";
            }).join("") +
          "</select>" +
          '<input class="tt-room" data-i="' + i + '" value="' + esc(lesson ? lesson.room || "" : "") + '" placeholder="Room"' + (subj ? "" : " disabled") +
            ' aria-label="' + esc(DAY_NAMES[day] + " " + p.start + " room") + '">' +
        "</div>" +
        (p.after ? '<p class="tt-gap">' + esc(p.after) + "</p>" : "");
      });
      const body = document.getElementById("ttBody");
      body.innerHTML = html;

      body.querySelectorAll(".tt-subject").forEach(function (sel) {
        sel.addEventListener("change", function () {
          const i = Number(sel.dataset.i);
          const row = sel.closest(".tt-row");
          const room = row.querySelector(".tt-room");
          if (!sel.value) {
            draft[day][i] = null;
            room.value = ""; room.disabled = true;
            row.style.setProperty("--c", "transparent");
            return;
          }
          const old = draft[day][i];
          // Fill in the usual room if the box is empty or still shows the old subject's room.
          if (!room.value || (old && room.value === usualRoom(old.subject))) room.value = usualRoom(sel.value);
          room.disabled = false;
          draft[day][i] = { subject: sel.value, room: room.value };
          row.style.setProperty("--c", subject(sel.value).colour);
        });
      });
      body.querySelectorAll(".tt-room").forEach(function (input) {
        input.addEventListener("input", function () {
          const l = draft[day][Number(input.dataset.i)];
          if (l) l.room = input.value.trim();
        });
      });
    }

    sheet.querySelectorAll(".day-tab").forEach(function (t) {
      t.addEventListener("click", function () { day = Number(t.dataset.day); drawDay(); });
    });
    document.getElementById("ttSave").addEventListener("click", function () {
      // Make every day exactly as long as the list of periods.
      draft = draft.map(function (d) {
        return data.periods.map(function (p, i) { return d[i] || null; });
      });
      StudyData.saveTimetable(draft).then(function (saved) {
        data.timetable = saved;
        closeSheet();
        renderers[currentTab]();
        app.firstElementChild.style.animation = "none";
        toast("Timetable saved.");
      });
    });
    drawDay();
  }

  // The subjects you can pick. The three Mongolian ones come first, because
  // those are the easiest to forget.
  const HOMEWORK_SUBJECTS = ["mlang", "lit", "ms", "math", "p1", "s1", "phys", "chem", "cs", "gp", "eng", "hsk", "soc"];

  function subjectChips(selected, guess) {
    return HOMEWORK_SUBJECTS.map(function (id) {
      const s = subject(id);
      return '<button type="button" class="subject-pick' + (id === guess ? " is-guess" : "") + '" role="radio" aria-checked="' + (id === selected) +
        '" data-subject="' + id + '" style="--c:' + s.colour + '"><span class="dot"></span>' + esc(s.name) + "</button>";
    }).join("");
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
    const sorted = data.homework.slice().sort(function (a, b) { return a.due < b.due ? -1 : a.due > b.due ? 1 : 0; });
    const open = sorted.filter(function (h) { return !h.done; });
    const done = sorted.filter(function (h) { return h.done; }).reverse();   // newest due date first

    let html = "";
    groups.forEach(function (g) {
      const items = open.filter(function (h) { return g.test(daysFromToday(h.due)); });
      if (!items.length) return;
      html += '<h2 class="section-title' + (g.title === "Overdue" ? " is-late" : "") + '">' + g.title + '<span class="count">' + items.length + "</span></h2>" +
        '<ul class="tasks">' + items.map(function (h) { return taskRow(h, h.id === newId); }).join("") + "</ul>";
    });
    if (!data.homework.length) {
      html += '<div class="empty"><p class="empty-lead">No homework yet.</p><p>Type your first one above, for example \u201Cphysics worksheet friday\u201D.</p></div>';
    } else if (!open.length) {
      html += '<div class="empty"><p class="empty-lead">All done.</p><p>Nothing left to do. Type new homework in the box above.</p></div>';
    }
    if (done.length) {
      html += '<h2 class="section-title">Done<span class="count">' + done.length + "</span></h2>" +
        '<ul class="tasks">' + done.map(function (h) { return taskRow(h); }).join("") + "</ul>";
    }

    app.innerHTML =
      '<div class="view">' +
        '<header class="view-head"><h1 class="view-title">Homework</h1><p class="view-sub">' +
          (open.length ? plural(open.length, "thing") + " to do. Tap one to change it." : "Nothing to do.") + "</p></header>" +
        '<form class="quick" id="quick" novalidate>' +
          '<label class="visually-hidden" for="quickText">New homework</label>' +
          '<div class="quick-row">' +
            '<input id="quickText" autocomplete="off" enterkeyhint="done" placeholder="literature essay friday">' +
            '<span class="quick-date" title="Pick a date">' +
              '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>' +
              '<input id="quickDate" type="date" max="9999-12-31" aria-label="Pick a due date instead">' +
            "</span>" +
          "</div>" +
          '<div class="quick-subjects" role="radiogroup" aria-label="Subject">' + subjectChips(quickSubject, null) + "</div>" +
          '<div class="quick-foot">' +
            '<p class="quick-preview" id="quickPreview" aria-live="polite"></p>' +
            '<button class="quick-add" type="submit">Add</button>' +
          "</div>" +
        "</form>" +
        alertsRowHtml() +
        html +
      "</div>";

    wireChecks(app);
    wireQuickAdd();
    wireAlertsRow(app);
  }

  function wireQuickAdd() {
    const form = document.getElementById("quick");
    const text = document.getElementById("quickText");
    const dateInput = document.getElementById("quickDate");
    const preview = document.getElementById("quickPreview");
    let pickedDate = null;

    // What we understand right now from the box, the chips and the date picker.
    function current() {
      const read = QuickAdd.read(text.value, startOfToday());
      const subj = quickSubject || read.subject;
      let due = pickedDate || read.due;
      const auto = !due && subj ? Planner.nextLesson(subj, toISODate(startOfToday()), data.timetable, data.prefs) : null;
      if (!due) due = auto || Planner.addDays(toISODate(startOfToday()), 1);   // no day typed: your next lesson
      return {
        title: read.title, subject: subj, due: due,
        dueTyped: Boolean(pickedDate || read.due), dueAuto: Boolean(auto),
        reminder: read.time ? due + "T" + read.time : null,
        guess: quickSubject ? null : read.subject,
      };
    }

    function update() {
      const c = current();
      app.querySelectorAll(".quick .subject-pick").forEach(function (b) {
        b.classList.toggle("is-guess", b.dataset.subject === c.guess);
      });
      if (!text.value.trim()) {
        preview.textContent = "Without a day, it is due at your next lesson. Mongolian works too: \u201Cуран зохиол дүгнэлт\u201D.";
        preview.classList.remove("is-ready");
        return;
      }
      preview.textContent =
        (c.subject ? subject(c.subject).name : "Pick a subject") + ": \u201C" + (c.title || "\u2026") + "\u201D, " +
        friendlyDue(c.due) + (c.dueTyped ? "" : c.dueAuto ? " (your next lesson)" : " (type a day to change)") +
        (c.reminder ? ", reminder " + c.reminder.slice(11) : "") + ".";
      preview.classList.toggle("is-ready", Boolean(c.subject && c.title));
    }

    app.querySelectorAll(".quick .subject-pick").forEach(function (b) {
      b.addEventListener("click", function () {
        const on = b.getAttribute("aria-checked") !== "true";
        app.querySelectorAll(".quick .subject-pick").forEach(function (o) { o.setAttribute("aria-checked", "false"); });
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
      if (!c.subject) { preview.textContent = "Which subject? Tap one above."; return; }
      StudyData.addHomework({ title: c.title, subject: c.subject, due: c.due, reminder: c.reminder }).then(function (created) {
        quickSubject = null;
        return refreshHomework().then(function () {
          renderHomework(created.id);
          app.firstElementChild.style.animation = "none";
          toast("Added to " + subject(c.subject).name + ", " + friendlyDue(c.due) + ". Tap it to change.");
        });
      });
    });

    update();
  }

  // ---------------------------------------------------------------------------
  // Edit one homework item (slide-up panel)
  // ---------------------------------------------------------------------------
  // "You have studied 50 min for this" (from the focus timer's log).
  function studiedLine(id) {
    const total = (data.studyLog || []).filter(function (x) { return x.taskId === id; })
      .reduce(function (sum, x) { return sum + x.minutes; }, 0);
    return total ? '<p class="field-hint studied">Studied for this with the timer: <b>' + fmtMinutes(total) + "</b>.</p>" : "";
  }

  // "How long will it take?" as four buttons.
  function minutesField(value) {
    return '<fieldset class="field"><legend>How long will it take?</legend><div class="minute-picks" role="radiogroup" aria-label="Minutes">' +
      [15, 25, 50, 90].map(function (m) {
        return '<button type="button" class="minute-pick" role="radio" data-min="' + m + '" aria-checked="' + (m === value) + '">' + m + " min</button>";
      }).join("") + "</div></fieldset>";
  }
  function wireMinutes() {
    const all = sheet.querySelectorAll(".minute-pick");
    all.forEach(function (b) {
      b.addEventListener("click", function () { all.forEach(function (o) { o.setAttribute("aria-checked", String(o === b)); }); });
    });
  }
  function pickedMinutes() {
    const on = sheet.querySelector('.minute-pick[aria-checked="true"]');
    return on ? Number(on.dataset.min) : 25;
  }

  // Add homework in a panel, with the subject already chosen. Used by the
  // after-school question and by the days in the Week screen.
  // options: { subject, due, onAdded }
  function openAddSheet(options) {
    let chosen = options.subject || null;
    const today = Planner.clock(new Date()).day;
    function lessonAfter(s) { return s ? Planner.nextLesson(s, today, data.timetable, data.prefs) : null; }
    openSheet(
      '<h2 id="sheetTitle">' + (options.subject ? esc(subject(options.subject).name) + " homework" : "Add homework") + "</h2>" +
      '<form id="addForm" novalidate>' +
        '<div class="field"><label for="aTitle">What to do</label><input id="aTitle" autocomplete="off" enterkeyhint="done"></div>' +
        (options.subject ? "" : '<fieldset class="field"><legend>Subject</legend><div class="subject-picks" role="radiogroup" aria-label="Subject">' + subjectChips(null, null) + "</div></fieldset>") +
        '<div class="field"><label for="aDue">Due</label><input id="aDue" type="date" max="9999-12-31" value="' + esc(options.due || lessonAfter(chosen) || Planner.addDays(today, 1)) + '">' +
          (options.due ? "" : '<p class="field-hint" id="aHint">Already set to your next lesson.</p>') + "</div>" +
        minutesField(25) +
        '<p class="field-error" id="aError" role="alert"></p>' +
        '<button class="btn" type="submit">Add</button>' +
      "</form>" +
      '<button class="btn quiet" type="button" data-close>Cancel</button>'
    );
    wireMinutes();
    sheet.querySelectorAll(".subject-pick").forEach(function (b) {
      b.addEventListener("click", function () {
        sheet.querySelectorAll(".subject-pick").forEach(function (o) { o.setAttribute("aria-checked", String(o === b)); });
        chosen = b.dataset.subject;
        if (!options.due && lessonAfter(chosen)) document.getElementById("aDue").value = lessonAfter(chosen);
      });
    });
    document.getElementById("aTitle").focus();
    document.getElementById("addForm").addEventListener("submit", function (e) {
      e.preventDefault();
      const title = document.getElementById("aTitle").value.trim();
      const due = document.getElementById("aDue").value;
      const err = document.getElementById("aError");
      if (!title) { err.textContent = "Write what the homework is."; return; }
      if (!chosen) { err.textContent = "Pick a subject."; return; }
      if (!due) { err.textContent = "Pick a due date."; return; }
      StudyData.addHomework({ title: title, subject: chosen, due: due, minutes: pickedMinutes() }).then(function (h) {
        return options.onAdded ? options.onAdded(h) : null;
      }).then(function () { closeSheet(); return reload(); }).then(function () {
        toast("Added, " + friendlyDue(due) + ".");
      });
    });
  }

  // ---------------------------------------------------------------------------
  // Calendar alerts (the file itself is made in calendar.js)
  // ---------------------------------------------------------------------------
  function names() {
    const n = {};
    Object.keys(data.subjects).forEach(function (id) { n[id] = data.subjects[id].name; });
    return n;
  }
  function allAlerts() { return StudyCalendar.dated(data, names(), new Date()); }
  function newAlerts() { return StudyCalendar.unsent(allAlerts(), data.sent); }

  function alertsRowHtml() {
    const n = newAlerts().length;
    if (!n) return "";
    return '<button class="note-row" type="button" data-alerts>' + bellSvg +
      "<span><b>" + plural(n, "new alert") + "</b> to put in your calendar</span><span class=\"note-go\">Send</span></button>";
  }
  function wireAlertsRow(root) {
    root.querySelectorAll("[data-alerts]").forEach(function (b) { b.addEventListener("click", function () { sendAlerts(newAlerts(), "study-mate-alerts.ics"); }); });
  }
  function sendAlerts(events, filename) {
    if (!events.length) { toast("Your calendar is up to date."); return; }
    const file = new File([StudyCalendar.file(events, new Date())], filename, { type: "text/calendar" });
    shareFile(file, "Study Mate alerts").then(function (ok) {
      if (!ok) return;
      const marks = {};
      events.forEach(function (e) { marks[e.id] = StudyCalendar.mark(e); });
      StudyData.markSent(marks).then(reload).then(function () { toast("Open the file and choose Add All."); });
    });
  }

  function openHomeworkSheet(id) {
    const h = data.homework.find(function (x) { return x.id === id; });
    if (!h) return;
    openSheet(
      '<h2 id="sheetTitle">Edit homework</h2>' +
      '<form id="hwForm" novalidate>' +
        '<div class="field"><label for="hwTitle">What to do</label><input id="hwTitle" value="' + esc(h.title) + '" autocomplete="off"></div>' +
        '<fieldset class="field"><legend>Subject</legend><div class="subject-picks" role="radiogroup" aria-label="Subject">' + subjectChips(h.subject, null) + "</div></fieldset>" +
        '<div class="field"><label for="hwDue">Due</label><input id="hwDue" type="date" max="9999-12-31" value="' + esc(h.due) + '"></div>' +
        minutesField(h.minutes || 25) +
        '<div class="field"><label for="hwReminder">Alert at a special time (optional)</label>' +
          '<div class="field-row"><input id="hwReminder" type="datetime-local" max="9999-12-31T23:59" value="' + esc(h.reminder || "") + '">' +
          '<button type="button" class="mini-btn" id="hwNoReminder">None</button></div>' +
          '<p class="field-hint">Normally your calendar alert is at 18:40 the evening before. Send alerts again after changing this.</p></div>' +
        studiedLine(h.id) +
        '<p class="field-error" id="hwError" role="alert"></p>' +
        '<button class="btn" type="submit">Save</button>' +
      "</form>" +
      '<button class="btn quiet" type="button" id="hwDone">' + (h.done ? "Mark as not done" : "Mark as done") + "</button>" +
      '<button class="btn quiet danger" type="button" id="hwDelete">Delete</button>' +
      '<button class="btn quiet" type="button" data-close>Cancel</button>'
    );

    let chosen = h.subject;
    sheet.querySelectorAll(".subject-pick").forEach(function (b) {
      b.addEventListener("click", function () {
        sheet.querySelectorAll(".subject-pick").forEach(function (o) { o.setAttribute("aria-checked", "false"); });
        b.setAttribute("aria-checked", "true");
        chosen = b.dataset.subject;
      });
    });
    wireMinutes();
    document.getElementById("hwNoReminder").addEventListener("click", function () {
      document.getElementById("hwReminder").value = "";
    });

    function afterChange(message) {
      refreshHomework().then(function () {
        closeSheet();
        renderers[currentTab]();
        app.firstElementChild.style.animation = "none";
        if (message) toast(message);
      });
    }

    document.getElementById("hwForm").addEventListener("submit", function (e) {
      e.preventDefault();
      const title = document.getElementById("hwTitle").value.trim();
      const due = document.getElementById("hwDue").value;
      const reminder = document.getElementById("hwReminder").value.slice(0, 16) || null;
      const err = document.getElementById("hwError");
      if (!title) { err.textContent = "Write what the homework is."; return; }
      if (!due) { err.textContent = "Pick a due date."; return; }
      const changes = { title: title, subject: chosen, due: due, reminder: reminder, minutes: pickedMinutes() };
      if (reminder !== h.reminder) changes.reminded = false;   // a new time can remind again
      StudyData.updateHomework(h.id, changes).then(function () { afterChange("Saved."); });
    });
    document.getElementById("hwDone").addEventListener("click", function () {
      StudyData.setHomeworkDone(h.id, !h.done).then(function () { afterChange(h.done ? "Moved back to your list." : "Done. Nice work."); });
    });
    // Delete asks twice, so a slip of the finger can't lose homework.
    const del = document.getElementById("hwDelete");
    del.addEventListener("click", function () {
      if (!del.classList.contains("is-armed")) {
        del.classList.add("is-armed");
        del.textContent = "Tap again to delete for good";
        return;
      }
      StudyData.deleteHomework(h.id).then(function () { afterChange("Deleted \u201C" + h.title + "\u201D."); });
    });
  }

  // ---------------------------------------------------------------------------
  // While the app is open, show a message when an alert time comes
  // ---------------------------------------------------------------------------
  // A web app on iPhone cannot ring when it is closed. For that, the alerts go
  // into your calendar (see calendar.js).
  function checkReminders() {
    if (!data) return;
    const n = new Date();
    const now = toISODate(n) + "T" + String(n.getHours()).padStart(2, "0") + ":" + String(n.getMinutes()).padStart(2, "0");
    const dueNow = data.homework.filter(function (h) { return h.reminder && !h.done && !h.reminded && h.reminder <= now; });
    if (!dueNow.length) return;
    toast((dueNow.length === 1 ? "Reminder: " + dueNow[0].title : "Reminders: " + plural(dueNow.length, "homework item")) + ", " + dueLabel(dueNow[0].due).toLowerCase() + ".");
    if (navigator.vibrate) navigator.vibrate([60, 40, 60]);
    Promise.all(dueNow.map(function (h) { return StudyData.updateHomework(h.id, { reminded: true }); })).then(refreshHomework);
  }
  setInterval(checkReminders, 20000);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) checkReminders(); });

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
    const colour = e.subject ? subject(e.subject).colour : (isDeadline ? "var(--ember)" : "#A5ADCB");
    const daysText = e.days < 0
      ? (-e.days) + "<small>" + (e.days === -1 ? "day ago" : "days ago") + "</small>"
      : e.days + "<small>" + (e.days === 1 ? "day" : "days") + "</small>";
    return '<li><button class="exam' + (isDeadline ? " is-deadline" : "") + (e.days < 0 ? " is-past" : "") + '" style="--c:' + colour + '" data-exam="' + esc(e.id) + '" aria-pressed="' + (e.id === featuredId) + '">' +
      '<span class="lesson-rule"></span>' +
      '<span><span class="exam-name">' + esc(e.name) + (e.sample ? '<span class="sample-tag">sample</span>' : "") + "</span>" +
        '<span class="exam-date">' + esc(longDate(e.date)) + "</span></span>" +
      '<span class="exam-days">' + daysText + "</span>" +
      "</button></li>";
  }

  // Every exam and deadline with "days" (days left, negative if passed) and "kind".
  function allDates() {
    function tag(list, kind) {
      return list.map(function (e) { return Object.assign({ days: daysFromToday(e.date), kind: kind }, e); });
    }
    return tag(data.exams, "exam").concat(tag(data.deadlines, "deadline"))
      .sort(function (a, b) { return a.days - b.days; });
  }

  function renderExams() {
    const all = allDates();
    const coming = all.filter(function (e) { return e.days >= 0; });
    const exams = coming.filter(function (e) { return e.kind === "exam"; });
    const deadlines = coming.filter(function (e) { return e.kind === "deadline"; });
    const past = all.filter(function (e) { return e.days < 0; }).reverse();
    const head =
      '<header class="view-head has-action"><h1 class="view-title">Tests and deadlines</h1>' +
        '<p class="view-sub">Tests in the next 7 days go into your plan.</p>' +
        '<button class="head-btn" id="addDate" type="button">Add</button></header>';

    if (!coming.length) {
      app.innerHTML = '<div class="view">' + head +
        '<div class="empty"><p class="empty-lead">' + (all.length ? "Nothing coming up." : "No tests or deadlines yet.") + "</p>" +
        "<p>Tap <b>Add</b> to start a countdown to an exam, the HSKK result, CSCA registration or a university application window.</p></div>" +
        (past.length ? pastHtml(past) : "") +
        "</div>";
      wireCountdown();
      return;
    }

    const featured = coming.find(function (e) { return e.id === featuredExamId; }) || coming[0];
    featuredExamId = featured.id;
    const value = String(featured.days).padStart(2, "0");
    let unit = featured.days === 1 ? "day until" : "days until";
    if (featured.days === 0) unit = "It's today";
    const anySample = all.some(function (e) { return e.sample; });

    app.innerHTML =
      '<div class="view">' + head +
        '<section class="countdown" aria-live="polite">' +
          flapsHtml(value, lastFlapValue) +
          '<p class="countdown-unit">' + unit + "</p>" +
          '<h2 class="countdown-name">' + esc(featured.name) + "</h2>" +
          '<p class="countdown-date">' + esc(longDate(featured.date)) + (featured.sample ? ' <span class="sample-tag">sample date</span>' : "") + "</p>" +
          '<button class="link-btn" id="editFeatured" type="button">Edit this date</button>' +
        "</section>" +
        '<h2 class="section-title">Scholarship plan<span class="count">' + plural(deadlines.length, "deadline") + "</span></h2>" +
        (deadlines.length
          ? '<ul class="exam-list">' + deadlines.map(function (e) { return countdownRow(e, featured.id); }).join("") + "</ul>"
          : '<div class="empty"><p>No deadlines coming up. Add the HSKK result, CSCA registration and application windows.</p></div>') +
        '<h2 class="section-title">Tests and exams<span class="count">' + plural(exams.length, "test") + "</span></h2>" +
        (exams.length
          ? '<ul class="exam-list">' + exams.map(function (e) { return countdownRow(e, featured.id); }).join("") + "</ul>"
          : '<div class="empty"><p>No tests coming up. Tap Add as soon as a teacher says a date.</p></div>') +
        (past.length ? pastHtml(past) : "") +
        '<p class="note">Tap a row to count down to it, then \u201CEdit this date\u201D to change it.' +
          (anySample ? " Dates marked \u201Csample\u201D are guesses until you change them." : "") + "</p>" +
      "</div>";

    lastFlapValue = value;
    wireCountdown();
    document.getElementById("editFeatured").addEventListener("click", function () { openDateSheet(featured); });
  }

  function pastHtml(past) {
    return '<details class="past"><summary>Already passed<span class="count">' + past.length + "</span></summary>" +
      '<ul class="exam-list">' + past.map(function (e) { return countdownRow(e, null); }).join("") + "</ul></details>";
  }

  function wireCountdown() {
    document.getElementById("addDate").addEventListener("click", function () { openDateSheet(null); });
    app.querySelectorAll("[data-exam]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const item = allDates().find(function (e) { return e.id === btn.dataset.exam; });
        if (!item) return;
        if (item.days < 0) { openDateSheet(item); return; }      // passed: just edit or delete it
        if (item.id === featuredExamId) { openDateSheet(item); return; }
        featuredExamId = item.id;
        renderExams();
        app.firstElementChild.style.animation = "none";   // keep the page still; only the flaps move
        window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
      });
    });
  }

  // Add or edit an exam or a deadline. item is null when adding.
  function openDateSheet(item) {
    let kind = item ? item.kind : "exam";
    let chosen = item ? item.subject || null : null;
    openSheet(
      '<h2 id="sheetTitle">' + (item ? "Edit date" : "Add a date") + "</h2>" +
      '<form id="dateForm" novalidate>' +
        '<div class="kind-tabs" role="radiogroup" aria-label="Kind">' +
          '<button type="button" class="day-tab" role="radio" data-kind="exam">Test or exam</button>' +
          '<button type="button" class="day-tab" role="radio" data-kind="deadline">Deadline</button>' +
        "</div>" +
        '<div class="field"><label for="dName">Name</label><input id="dName" autocomplete="off" value="' + esc(item ? item.name : "") + '" placeholder="e.g. CSCA registration closes"></div>' +
        '<div class="field"><label for="dDate">Date</label><input id="dDate" type="date" max="9999-12-31" value="' + esc(item ? item.date : "") + '"></div>' +
        '<fieldset class="field" id="dSubjectField"><legend>Subject (needed for revision in your plan)</legend><div class="subject-picks" role="radiogroup" aria-label="Subject">' +
          subjectChips(chosen, null) + "</div></fieldset>" +
        '<p class="field-error" id="dError" role="alert"></p>' +
        '<button class="btn" type="submit">' + (item ? "Save" : "Add") + "</button>" +
      "</form>" +
      (item ? '<button class="btn quiet danger" type="button" id="dDelete">Delete</button>' : "") +
      '<button class="btn quiet" type="button" data-close>Cancel</button>'
    );

    function showKind() {
      sheet.querySelectorAll("[data-kind]").forEach(function (b) { b.setAttribute("aria-checked", String(b.dataset.kind === kind)); b.setAttribute("aria-selected", String(b.dataset.kind === kind)); });
      document.getElementById("dSubjectField").hidden = kind !== "exam";
      document.getElementById("dName").placeholder = kind === "exam" ? "e.g. Physics test, waves" : "e.g. CSCA registration closes";
    }
    sheet.querySelectorAll("[data-kind]").forEach(function (b) {
      b.addEventListener("click", function () { kind = b.dataset.kind; showKind(); });
    });
    sheet.querySelectorAll(".subject-pick").forEach(function (b) {
      b.addEventListener("click", function () {
        const on = b.getAttribute("aria-checked") !== "true";
        sheet.querySelectorAll(".subject-pick").forEach(function (o) { o.setAttribute("aria-checked", "false"); });
        b.setAttribute("aria-checked", String(on));
        chosen = on ? b.dataset.subject : null;
      });
    });
    showKind();

    function done(message, featureId) {
      Promise.all([StudyData.getExams(), StudyData.getDeadlines()]).then(function (r) {
        data.exams = r[0]; data.deadlines = r[1];
        if (featureId !== undefined) featuredExamId = featureId;
        closeSheet();
        renderers[currentTab]();
        app.firstElementChild.style.animation = "none";
        toast(message);
      });
    }

    document.getElementById("dateForm").addEventListener("submit", function (e) {
      e.preventDefault();
      const name = document.getElementById("dName").value.trim();
      const date = document.getElementById("dDate").value;
      const err = document.getElementById("dError");
      if (!name) { err.textContent = "Give it a name."; return; }
      if (!date) { err.textContent = "Pick a date."; return; }
      const fields = { name: name, date: date, subject: kind === "exam" ? chosen : null, sample: false };
      const add = kind === "exam" ? StudyData.addExam : StudyData.addDeadline;
      let job;
      if (!item) {
        job = add(fields);
      } else if (item.kind === kind) {
        job = (kind === "exam" ? StudyData.updateExam : StudyData.updateDeadline)(item.id, fields);
      } else {
        // Changed from exam to deadline (or back): move it to the other list.
        job = (item.kind === "exam" ? StudyData.deleteExam : StudyData.deleteDeadline)(item.id).then(function () { return add(fields); });
      }
      job.then(function (saved) {
        const days = daysFromToday(date);
        done(item ? "Saved." : "Added. " + (days >= 0 ? plural(days, "day") + " to go." : "That date has passed."), saved && days >= 0 ? saved.id : undefined);
      });
    });

    const del = document.getElementById("dDelete");
    if (del) del.addEventListener("click", function () {
      if (!del.classList.contains("is-armed")) {
        del.classList.add("is-armed");
        del.textContent = "Tap again to delete for good";
        return;
      }
      (item.kind === "exam" ? StudyData.deleteExam : StudyData.deleteDeadline)(item.id).then(function () {
        done("Deleted \u201C" + item.name + "\u201D.", null);
      });
    });
  }

  // ---------------------------------------------------------------------------
  // Screen: Timer (Pomodoro). The rules live in js/pomodoro.js.
  // ---------------------------------------------------------------------------
  const PHASE_NAMES = { focus: "Focus", short: "Short break", long: "Long break" };
  const RING = 2 * Math.PI * 100;       // the length of the ring's circle line
  let timerState = null;                // loaded in loadAll()
  let timerLoop = null;                 // redraws the clock while you look at it

  function saveTimer() { return StudyData.saveTimerState(timerState); }

  function fmtMinutes(m) {
    if (m < 60) return m + " min";
    return Math.floor(m / 60) + " h" + (m % 60 ? " " + (m % 60) + " min" : "");
  }
  function hhmm(d) { return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); }

  // Write one finished (or reset) focus session into your study log.
  function logFocus(ms, endedAt, taskId) {
    const minutes = Math.round(ms / 60000);
    if (minutes < 1) return Promise.resolve();
    const task = data.homework.find(function (h) { return h.id === taskId; });
    const plan = timerState.plan;              // a revision job from tonight's plan
    return StudyData.addStudySession({
      start: new Date(endedAt - ms).toISOString(),
      at: new Date(endedAt).toISOString(),
      minutes: minutes,
      taskId: task ? task.id : null,
      subject: task ? task.subject : plan ? plan.subject : null,
      title: task ? task.title : plan ? plan.title : null,
    }).then(function () { return StudyData.getStudyLog(); }).then(function (log) { data.studyLog = log; });
  }

  // ---- Sound ----
  // iPhones only allow sound after you tap something, so we "unlock" the
  // sound player when you press Start. The chime is made by the browser
  // (three soft notes), so there is no sound file to download.
  let audio = null;
  function unlockAudio() {
    try {
      if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === "suspended") audio.resume();
    } catch (err) { audio = null; }
  }
  function chime() {
    if (!data.timerSettings.sound || !audio) return;
    if (audio.state === "suspended") audio.resume();
    const t = audio.currentTime + 0.05;
    [1046.5, 1318.5, 1568].forEach(function (freq, i) {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t + i * 0.22);
      gain.gain.exponentialRampToValueAtTime(0.35, t + i * 0.22 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.22 + 0.9);
      osc.connect(gain).connect(audio.destination);
      osc.start(t + i * 0.22);
      osc.stop(t + i * 0.22 + 1);
    });
  }

  // Runs every second on every screen (and when you come back to the app).
  // If the end time has passed, finish the session, log it and chime.
  function checkTimer() {
    if (!timerState) return;
    const now = Date.now();
    if (timerState.status === "running") {
      document.title = Pomodoro.clock(Pomodoro.remaining(timerState, now)) + " \u00B7 " + PHASE_NAMES[timerState.phase];
    } else if (document.title !== "Study Mate") {
      document.title = "Study Mate";
    }
    if (!Pomodoro.isFinished(timerState, now)) return;
    const r = Pomodoro.finish(timerState, data.timerSettings);
    timerState = r.state;
    saveTimer();
    const wasFocus = r.finished.phase === "focus";
    const late = now - r.finished.endedAt > 90000;    // noticed more than 1.5 minutes after it ended
    (wasFocus ? logFocus(r.finished.ms, r.finished.endedAt, r.finished.taskId) : Promise.resolve()).then(function () {
      if (currentTab === "timer") renderTimer();
    });
    document.title = "Study Mate";
    chime();
    toast(wasFocus
      ? (late ? "Your focus session ended at " + hhmm(new Date(r.finished.endedAt)) + ". " : "Focus session done. ") +
        "Time for a " + (timerState.phase === "long" ? "long" : "short") + " break."
      : "Break over. Ready to focus?");
  }
  setInterval(checkTimer, 1000);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) checkTimer(); });

  function renderTimer() {
    const st = timerState;
    const set = data.timerSettings;
    const now = Date.now();
    const rem = Pomodoro.remaining(st, now);
    const isBreak = st.phase !== "focus";
    const running = st.status === "running";

    // Homework you can link this session to: not done yet, soonest first.
    const open = data.homework.filter(function (h) { return !h.done; })
      .sort(function (a, b) { return a.due < b.due ? -1 : a.due > b.due ? 1 : 0; });
    const linked = data.homework.find(function (h) { return h.id === st.taskId; });

    // Today's study log.
    const todayIso = toISODate(new Date());
    const todays = (data.studyLog || []).filter(function (x) { return toISODate(new Date(x.at)) === todayIso; });
    const todayTotal = todays.reduce(function (sum, x) { return sum + x.minutes; }, 0);

    let dots = "";
    for (let i = 0; i < Pomodoro.ROUNDS; i++) {
      dots += '<span class="round-dot' + (i < st.round % Pomodoro.ROUNDS || (st.phase === "long" && i < Pomodoro.ROUNDS) ? " is-done" : "") + '"></span>';
    }

    function stepper(key, label, min, max, step) {
      return '<div class="stepper"><span class="stepper-label">' + label + "</span>" +
        '<button type="button" class="step-btn" data-key="' + key + '" data-step="' + (-step) + '" data-min="' + min + '" data-max="' + max + '" aria-label="Shorter ' + label + '">\u2212</button>' +
        '<span class="step-value" aria-live="polite">' + set[key] + " min</span>" +
        '<button type="button" class="step-btn" data-key="' + key + '" data-step="' + step + '" data-min="' + min + '" data-max="' + max + '" aria-label="Longer ' + label + '">+</button></div>';
    }

    app.innerHTML =
      '<div class="view">' +
        '<header class="view-head"><h1 class="view-title">Focus timer</h1>' +
          '<p class="view-sub" id="timerSub">' + (running ? PHASE_NAMES[st.phase] + " until " + hhmm(new Date(st.endAt)) + "." : st.status === "paused" ? "Paused." : "Ready when you are.") + "</p></header>" +
        '<div class="phase-pills" aria-label="Phase">' +
          ["focus", "short", "long"].map(function (p) {
            return '<span class="phase-pill' + (p === st.phase ? " is-on" : "") + '">' + PHASE_NAMES[p] + "</span>";
          }).join("") +
        "</div>" +
        '<div class="dial' + (isBreak ? " is-break" : "") + (running ? " is-running" : "") + '">' +
          '<svg viewBox="0 0 220 220" aria-hidden="true">' +
            '<defs><linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFB454"/><stop offset="1" stop-color="#F2643D"/></linearGradient></defs>' +
            '<circle class="dial-track" cx="110" cy="110" r="100"/>' +
            '<circle class="dial-ring" id="dialRing" cx="110" cy="110" r="100" stroke-dasharray="' + RING.toFixed(1) + '" stroke-dashoffset="' + (RING * (1 - rem / st.phaseMs)).toFixed(1) + '"/>' +
          "</svg>" +
          '<div class="dial-face"><div class="dial-time" id="dialTime" role="timer" aria-live="off">' + Pomodoro.clock(rem) + "</div>" +
            '<div class="dial-round">' + dots + "</div>" +
            '<div class="dial-label">' + (!isBreak && (linked || st.plan) ? esc((linked || st.plan).title) : PHASE_NAMES[st.phase]) + "</div></div>" +
        "</div>" +
        '<div class="timer-controls">' +
          '<button type="button" class="round-btn" id="tReset" aria-label="Reset">' +
            '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3M4.5 4v4h4"/></svg><span>Reset</span></button>' +
          '<button type="button" class="play-btn" id="tStart">' + (running ? "Pause" : st.status === "paused" ? "Resume" : "Start") + "</button>" +
          '<button type="button" class="round-btn" id="tSkip" aria-label="Skip to next">' +
            '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l8 6-8 6V6ZM17.5 6v12"/></svg><span>Skip</span></button>' +
        "</div>" +
        (linked && !linked.done || st.plan ? '<button type="button" class="btn quiet timer-done" id="tDone">Mark \u201C' + esc((linked || st.plan).title) + "\u201D as done</button>" : "") +
        '<div class="field timer-link"><label for="tTask">Studying for</label>' +
          '<select id="tTask" class="tt-subject">' +
            '<option value="">' + (st.plan ? esc(subject(st.plan.subject).name + ": " + st.plan.title) : "Nothing in particular") + "</option>" +
            open.map(function (h) {
              return '<option value="' + esc(h.id) + '"' + (h.id === st.taskId ? " selected" : "") + ">" + esc(subject(h.subject).name + ": " + h.title) + "</option>";
            }).join("") +
          "</select>" +
          (open.length ? "" : '<p class="field-hint">Add homework to link a session to it.</p>') +
        "</div>" +
        '<h2 class="section-title">Today<span class="count">' + (todayTotal ? fmtMinutes(todayTotal) + " studied" : "") + "</span></h2>" +
        (todays.length
          ? '<ul class="study-log">' + todays.slice().reverse().map(function (x) {
              return '<li style="--c:' + (x.subject ? subject(x.subject).colour : "var(--ember)") + '"><span class="dot"></span>' +
                '<span class="log-what">' + esc(x.title || "Focus session") + "<small>Finished at " + hhmm(new Date(x.at)) + "</small></span>" +
                '<span class="log-min">' + fmtMinutes(x.minutes) + "</span></li>";
            }).join("") + "</ul>"
          : '<div class="empty"><p class="empty-lead">No focus sessions yet today.</p><p>Finish a session (or reset after a minute or more) and it shows up here.</p></div>') +
        '<details class="timer-settings"><summary>Lengths and sound</summary>' +
          stepper("focus", "Focus", 5, 120, 5) +
          stepper("shortBreak", "Short break", 1, 30, 1) +
          stepper("longBreak", "Long break", 5, 60, 5) +
          '<label class="switch-row"><span>Sound when a session ends</span><input type="checkbox" id="tSound"' + (set.sound ? " checked" : "") + "></label>" +
          '<button type="button" class="btn quiet" id="tTest">Play the sound</button>' +
          '<p class="field-hint">Long break after every ' + Pomodoro.ROUNDS + " focus sessions. New lengths apply to the next session.</p>" +
        "</details>" +
      "</div>";

    wireTimer();
    startTimerLoop();
  }

  // Redraw the clock 4 times a second while you look at it. This is only
  // for the display: the real time always comes from the end timestamp.
  function startTimerLoop() {
    clearInterval(timerLoop);
    timerLoop = setInterval(function () {
      const timeEl = document.getElementById("dialTime");
      if (!timeEl) { clearInterval(timerLoop); return; }
      const rem = Pomodoro.remaining(timerState, Date.now());
      timeEl.textContent = Pomodoro.clock(rem);
      document.getElementById("dialRing").setAttribute("stroke-dashoffset", (RING * (1 - rem / timerState.phaseMs)).toFixed(1));
    }, 250);
  }

  // Start the timer for one job from the plan, with the length the plan gave it.
  function startTimerFor(item) {
    unlockAudio();
    if (timerState.status === "running") { toast("The timer is already running."); location.hash = "#timer"; return; }
    // A paused session still counts for the minutes you did.
    if (timerState.status === "paused") logFocus(Pomodoro.focusedMs(timerState, Date.now()), Date.now(), timerState.taskId);
    const ms = item.minutes * 60000;
    timerState = Pomodoro.start(Pomodoro.fresh(data.timerSettings, {
      round: timerState.round, phaseMs: ms, remainingMs: ms, taskId: item.homeworkId || null,
      plan: item.homeworkId ? null : { key: item.key, subject: item.subject, title: item.title },
    }), Date.now());
    saveTimer();
    location.hash = "#timer";
  }

  // Tick a job from the plan: homework is marked done, revision is noted for tonight.
  function finishItem(item) {
    const c = Planner.clock(new Date());
    const job = item.homeworkId
      ? StudyData.setHomeworkDone(item.homeworkId, true)
      : StudyData.setPlanDone(c.day, item.key, { at: c.min, subject: item.subject, title: item.title });
    if (navigator.vibrate) navigator.vibrate(8);
    return job.then(reload);
  }

  function wireTimer() {
    const doneBtn = document.getElementById("tDone");
    if (doneBtn) doneBtn.addEventListener("click", function () {
      const item = timerState.taskId ? { homeworkId: timerState.taskId } : timerState.plan;
      const r = Pomodoro.reset(timerState, data.timerSettings, Date.now());
      logFocus(r.focusedMs, Date.now(), timerState.taskId).then(function () {
        timerState = Object.assign(r.state, { taskId: null, plan: null });
        saveTimer();
        return finishItem(item);
      }).then(function () { toast("Done. Nice work."); });
    });
    document.getElementById("tStart").addEventListener("click", function () {
      unlockAudio();
      const now = Date.now();
      timerState = timerState.status === "running" ? Pomodoro.pause(timerState, now) : Pomodoro.start(timerState, now);
      saveTimer();
      renderTimer();
      app.firstElementChild.style.animation = "none";
    });
    document.getElementById("tReset").addEventListener("click", function () {
      const before = timerState;
      const r = Pomodoro.reset(timerState, data.timerSettings, Date.now());
      timerState = r.state;
      saveTimer();
      const minutes = Math.round(r.focusedMs / 60000);
      logFocus(r.focusedMs, Date.now(), before.taskId).then(function () {
        renderTimer();
        app.firstElementChild.style.animation = "none";
        if (minutes >= 1) toast("Logged " + fmtMinutes(minutes) + " of focus.");
      });
    });
    document.getElementById("tSkip").addEventListener("click", function () {
      if (timerState.phase === "focus" && Pomodoro.focusedMs(timerState, Date.now()) >= 60000) {
        // Skipping a focus session you started still counts the time you did.
        logFocus(Pomodoro.focusedMs(timerState, Date.now()), Date.now(), timerState.taskId);
      }
      timerState = Pomodoro.skip(timerState, data.timerSettings);
      saveTimer();
      renderTimer();
      app.firstElementChild.style.animation = "none";
    });
    document.getElementById("tTask").addEventListener("change", function (e) {
      timerState = Object.assign({}, timerState, { taskId: e.target.value || null, plan: null });
      saveTimer();
      renderTimer();
      app.firstElementChild.style.animation = "none";
    });
    app.querySelectorAll(".step-btn").forEach(function (b) {
      b.addEventListener("click", function () {
        const key = b.dataset.key;
        const value = Math.min(Number(b.dataset.max), Math.max(Number(b.dataset.min), data.timerSettings[key] + Number(b.dataset.step)));
        const change = {};
        change[key] = value;
        StudyData.saveTimerSettings(change).then(function (saved) {
          data.timerSettings = saved;
          timerState = Pomodoro.applySettings(timerState, saved);
          saveTimer();
          renderTimer();
          app.firstElementChild.style.animation = "none";
          app.querySelector(".timer-settings").open = true;
        });
      });
    });
    document.getElementById("tSound").addEventListener("change", function (e) {
      StudyData.saveTimerSettings({ sound: e.target.checked }).then(function (saved) { data.timerSettings = saved; });
    });
    document.getElementById("tTest").addEventListener("click", function () {
      unlockAudio();
      if (!data.timerSettings.sound) { toast("Sound is turned off."); return; }
      chime();
    });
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

  function saveWarning() {
    return StudyData.canSave() ? "" :
      '<p class="save-warning" role="alert">This browser is not letting Study Mate save. Anything you change will be lost when you close it. Export a backup now.</p>';
  }

  function openBackupSheet() {
    openSheet(
      '<h2 id="sheetTitle">Backup</h2>' +
      '<p class="sheet-text">Your homework, scores and habits are saved only on this device. Your phone and your computer each keep their own copy. ' +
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
      return shareFile(new File([b.text], b.filename, { type: "application/json" }), "Study Mate backup");
    }).then(function (ok) { if (ok) backupDone(); });
  }

  // On iPhone, open the Share menu. On a computer, download the file.
  // Answers true if the file was handed over, false if you closed the menu.
  function shareFile(file, title) {
    const phone = window.matchMedia("(pointer: coarse)").matches;
    if (phone && navigator.canShare && navigator.canShare({ files: [file] })) {
      return navigator.share({ files: [file], title: title }).then(function () { return true; }).catch(function (err) {
        if (err && err.name === "AbortError") return false;
        downloadFile(file);
        return true;
      });
    }
    downloadFile(file);
    return Promise.resolve(true);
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
  }

  function backupDone() {
    closeSheet();
    toast("Backup saved. Keep the file somewhere safe.");
    if (currentTab === "more") renderers.more();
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
  let closing = null;
  let outside = false;          // another window saved something we have not shown yet
  function openSheet(inner) {
    clearTimeout(closing);                 // a new panel may open while the old one slides away
    if (sheet.hidden) lastFocus = document.activeElement;
    sheet.innerHTML = '<div class="sheet-grip" aria-hidden="true"></div>' + inner;
    sheet.hidden = false;
    backdrop.hidden = false;
    sheet.classList.remove("is-closing");
    backdrop.classList.remove("is-closing");
    sheet.querySelectorAll("[data-close]").forEach(function (b) { b.addEventListener("click", closeSheet); });
    // Move focus into the panel (for screen readers) without popping up the keyboard.
    sheet.setAttribute("tabindex", "-1");
    sheet.focus({ preventScroll: true });
  }
  function closeSheet() {
    if (sheet.hidden) { if (outside) newsFromOutside(); return; }
    sheet.classList.add("is-closing");
    backdrop.classList.add("is-closing");
    closing = setTimeout(function () {
      sheet.hidden = true;
      backdrop.hidden = true;
      sheet.innerHTML = "";
      if (lastFocus && document.contains(lastFocus)) lastFocus.focus({ preventScroll: true });
      if (outside) newsFromOutside();
    }, reduceMotion ? 0 : 250);
  }
  backdrop.addEventListener("click", closeSheet);
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") { closeSheet(); return; }
    // Keep Tab inside the open panel.
    if (e.key === "Tab" && !sheet.hidden) {
      const all = Array.from(sheet.querySelectorAll("button, input, select, textarea, a[href]")).filter(function (el) { return !el.disabled && el.offsetParent; });
      const first = all[0], last = all[all.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === sheet)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      return;
    }
    // On a computer: press N to add homework from any screen.
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
    if (e.key.toLowerCase() === "n" && !typing && !e.ctrlKey && !e.metaKey && !e.altKey && sheet.hidden && data) { e.preventDefault(); openAddSheet({}); }
  });

  // ---------------------------------------------------------------------------
  // Moving between screens
  // ---------------------------------------------------------------------------
  // today.js, week.js and progress.js add their screens to this list.
  const renderers = { timetable: renderWeek, homework: renderHomework, exams: renderExams, timer: renderTimer };

  // Draw the current screen again without the "page turn" and without jumping.
  function redraw() {
    if (!currentTab) return;
    renderers[currentTab]();
    if (app.firstElementChild) app.firstElementChild.style.animation = "none";
  }
  // Are you typing, or is there something typed that is not saved yet?
  function busy() {
    if (!sheet.hidden) return true;
    const el = document.activeElement;
    if (el && app.contains(el) && /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) return true;
    return Array.from(app.querySelectorAll("form input")).some(function (i) { return i.value !== i.defaultValue; });
  }
  function newsFromOutside() {
    outside = busy();
    if (!outside) reload();
  }
  function reload() { return loadAll().then(redraw); }

  function show() {
    if (!data) return;                     // still loading: the start code calls show() when it is ready
    const tab = (location.hash || "#today").slice(1);
    const name = renderers[tab] ? tab : "today";
    const goingBack = currentTab && TABS.indexOf(name) < TABS.indexOf(currentTab);
    if (name !== "exams") lastFlapValue = "";
    currentTab = name;
    closeSheet();

    // On a phone, screens without their own button light up "More".
    const link = document.querySelector('.tabbar a[data-tab="' + name + '"]');
    const lit = link && link.offsetParent ? name : "more";
    document.querySelectorAll(".tabbar a").forEach(function (a) {
      if (a.dataset.tab === lit) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });

    renderers[name]();
    if (goingBack && app.firstElementChild) app.firstElementChild.classList.add("from-left");
    window.scrollTo(0, 0);

    // Keep Today and Timetable current while the app stays open.
    clearInterval(clockTimer);
    if (name === "today" || name === "timetable") {
      clockTimer = setInterval(function () {
        if (busy()) return;
        // A redraw would drop the keyboard or VoiceOver position, so wait.
        if (app.contains(document.activeElement)) return;
        if (outside) newsFromOutside(); else redraw();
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
      StudyData.getStudyLog(),
      StudyData.getTimerState(),
      StudyData.getPlanner(),
      StudyData.getExamples(),
    ]).then(function (r) {
      const subjects = {};
      r[0].forEach(function (s) { subjects[s.id] = s; });
      data = {
        subjects: subjects, periods: r[1], timetable: r[2], homework: r[3], exams: r[4],
        afterSchool: r[5], deadlines: r[6], timerSettings: r[7], lastBackup: r[8], studyLog: r[9], examples: r[12],
      };
      Object.assign(data, r[11]);          // prefs, nights, sleep, scores, mistakes, habits, goals
      timerState = r[10] || Pomodoro.fresh(data.timerSettings);
    });
  }

  // Offline: register the service worker (sw.js), which keeps a copy of the
  // app's files on the phone so it opens without internet.
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("sw.js").catch(function (err) {
        console.warn("Offline mode could not start", err);
      });
    });
  }

  // The tools the other screen files use.
  window.StudyUI = {
    screens: renderers, app: app, sheet: sheet, esc: esc, plural: plural, toast: toast, subject: subject,
    data: function () { return data; }, reload: reload, refresh: loadAll, redraw: redraw, openSheet: openSheet, closeSheet: closeSheet,
    openAddSheet: openAddSheet, openHomeworkSheet: openHomeworkSheet, openDateSheet: openDateSheet, openLessonSheet: openLessonSheet,
    openBackupSheet: openBackupSheet, taskRow: taskRow, wireChecks: wireChecks, lessonBlocks: lessonBlocks, dueLabel: dueLabel,
    fmtMinutes: fmtMinutes, startTimerFor: startTimerFor, finishItem: finishItem, subjectChips: subjectChips, tickSvg: tickSvg,
    alertsRowHtml: alertsRowHtml, wireAlertsRow: wireAlertsRow, newAlerts: newAlerts, allAlerts: allAlerts, sendAlerts: sendAlerts,
    backupStatus: backupStatus, saveWarning: saveWarning, allDates: allDates,
  };

  // Another Study Mate window saved. Show it now, or as soon as you are not
  // in the middle of something.
  StudyData.onOutsideChange = newsFromOutside;

  // Wait until every screen file is loaded, then start.
  document.addEventListener("DOMContentLoaded", function () {
  loadAll().then(function () { show(); checkReminders(); checkTimer(); }).catch(function (err) {
    console.error(err);
    app.innerHTML =
      '<div class="view load-error"><h1 class="view-title">Your study data did not load.</h1>' +
      '<p class="view-sub">Close the app and open it again. If this keeps happening, the data file has a mistake in it.</p></div>';
  });
  });
})();
