/*
  data.js — the ONLY file that knows where your data lives.

  Every other file asks this file for data through the functions at the
  bottom (StudyData.getHomework(), StudyData.addHomework(...), and so on).
  Later we can make these functions talk to a synced online database
  instead, and nothing else in the app has to change.

  Phase 2: your data is now SAVED on the phone, in "localStorage".
  localStorage is a small notebook that the browser keeps for each website.
  It survives closing the app and restarting the phone. It holds text only,
  so we turn our data into text (JSON) when we save it and back into data
  when we read it.

  The very first time the app opens, the notebook is empty, so we fill it
  with "starter data": your real 11C timetable and nothing else.

  Every function returns a Promise (a value that arrives "a moment later").
  A real online database is always a moment away, so the rest of the app is
  already written to wait for answers.
*/

(function () {
  "use strict";

  // The name of our page in the browser's notebook. The ".v1" lets us change
  // the shape of the data one day and still read old saves.
  const STORAGE_KEY = "studymate.v1";
  const DATA_VERSION = 1;

  // ---- Subjects -----------------------------------------------------------
  // Subjects are part of the app itself, not your saved data, so they live
  // here as a fixed list.
  // colour: a soft colour used as a thin line beside the subject.
  // short: a short name used in the small weekly grid.
  // script: the name in traditional Mongolian script (shown vertically).
  const subjects = [
    { id: "phys", name: "Physics",            short: "Phy",  colour: "#93C5FD" },
    { id: "chem", name: "Chemistry",          short: "Chem", colour: "#86EFAC" },
    { id: "math", name: "Maths",              short: "Math", colour: "#F9A8D4" },
    { id: "p1",   name: "Pure Math 1",        short: "P1",   colour: "#F9A8D4" },
    { id: "s1",   name: "Statistics 1",       short: "S1",   colour: "#F0ABFC" },
    { id: "cs",   name: "Computer Science",   short: "CS",   colour: "#67E8F9" },
    { id: "gp",   name: "Global Perspectives",short: "GP",   colour: "#FDE68A" },
    { id: "ms",   name: "Mongolian script",   short: "Script", colour: "#C4B5FD",
      script: "\u182E\u1823\u1829\u182D\u1823\u182F \u182A\u1822\u1834\u1822\u182D" },
    { id: "mlang",name: "Mongolian language", short: "Mon",  colour: "#C4B5FD" },
    { id: "hsk",  name: "Chinese (HSK)",      short: "Chi",  colour: "#FCA5A5" },
    { id: "eng",  name: "English",            short: "Eng",  colour: "#A5ADCB" },
    { id: "lit",  name: "Literature",         short: "Lit",  colour: "#D8B4FE" },
    { id: "soc",  name: "Social studies",     short: "Soc",  colour: "#A5ADCB" },
    { id: "pe",   name: "PE",                 short: "PE",   colour: "#A5ADCB" },
  ];

  // ---------------------------------------------------------------------------
  // Dates
  // ---------------------------------------------------------------------------
  // We store every date as plain text "YYYY-MM-DD" (for example "2027-03-20").
  // Text like this has no time zone, so a date can never slip to the day
  // before or after. "Today" is worked out from your phone's own clock, which
  // is set to Ulaanbaatar time (UTC+8, no summer time change).
  function toISODate(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return y + "-" + m + "-" + day;
  }

  function dayFromToday(offset) {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + offset);
    return toISODate(d);
  }

  // A unique name for each new item, made from the time plus random letters.
  function newId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  // ---------------------------------------------------------------------------
  // Starter data (used only the very first time, or after "Start fresh")
  // ---------------------------------------------------------------------------
  function starterData() {
    // From your second-term timetable for class 11C (from 9 November 2026).
    // Lesson slots, the same every week. Times are 24-hour "HH:MM".
    // "after" names the gap that follows a lesson.
    const periods = [
      { start: "08:15", end: "09:00" },
      { start: "09:00", end: "09:45" },
      { start: "09:45", end: "10:30" },
      { start: "10:30", end: "11:15" },
      { start: "11:15", end: "12:00", after: "Lunch" },
      { start: "12:45", end: "13:30" },
      { start: "13:30", end: "14:15" },
      { start: "14:15", end: "15:00" },
      { start: "15:00", end: "15:45" },
      { start: "15:45", end: "16:30" },
    ];

    // Yellow = Computer Science (B12) on Monday and Friday, Global Perspectives
    // (GR2, room 407) on Tuesday and Thursday, green = Chemistry (ChLab),
    // blue = Physics group 1 (GR1 lab), beige = Maths, purple = Chinese.
    const rooms = {
      phys: "GR1 lab", chem: "ChLab", math: "Room 401", cs: "B12", gp: "Room 407",
      ms: "Room 401", mlang: "Room 401", hsk: "Room 401", eng: "Room 403",
      lit: "Room 401", soc: "Room 401", pe: "Gym",
    };
    const week = [
      ["cs",   "cs",   "ms",   "lit",  "math", "math", "phys", "phys", "chem",  "chem" ], // Monday
      ["chem", "chem", "gp",   "gp",   "math", "math", "eng",  "eng",  "phys",  "phys" ], // Tuesday
      ["soc",  "pe",   "pe",   "eng",  "eng",  "chem", "chem", "math", "math",  "hsk"  ], // Wednesday
      ["math", "math", "chem", "chem", "gp",   "gp",   "phys", "phys", "mlang", "mlang"], // Thursday
      ["math", "math", "cs",   "cs",   "eng",  "eng",  "phys", "phys", "hsk",   "hsk"  ], // Friday
    ];

    return {
      version: DATA_VERSION,
      periods: periods,
      timetable: week.map(function (day) {
        return day.map(function (id) { return id ? { subject: id, room: rooms[id] } : null; });
      }),
      afterSchool: { start: "16:30", place: "Library", label: "Homework time" },
      // These start empty. Everything in them is something YOU typed.
      homework: [],                // { id, subject, title, due, minutes, reminder, done, doneAt }
      exams: [],                   // exams and class tests: { id, subject, name, date }
      deadlines: [],               // scholarship dates: { id, name, date }
      // Pomodoro settings, in minutes. "sound" turns the end-of-session chime on.
      timerSettings: { focus: 25, shortBreak: 5, longBreak: 15, sound: true },
      // Finished focus sessions: { start, at, minutes, taskId, subject, title }.
      studyLog: [],
      // The Pomodoro clock itself, so it survives the app being closed.
      timerState: null,
      lastBackup: null,            // when you last exported a backup

      // ---- Phase 3: tonight's plan, scores, habits ----
      prefs: {
        bed: "00:00",              // when you want to be asleep
        nap: 25,                   // minutes, 0 for no nap
        chores: 60,                // minutes, 0 for none
        focus: ["phys", "math", "cs"],   // the subjects you find hardest
        breakFrom: null, breakTo: null,  // school holiday, first and last day
        reportSound: true,         // the sound when you cross off a line
        olympiadDays: [],          // days with 7:00 chemistry prep, Monday = 0
      },
      nights: {},                  // by date: { dayType, checks: { lit: "none" }, done: { key: { at, subject } } }
      sleep: {},                   // by date: { bed: "23:50", wake: "06:40" } or { none: true }
      scores: [],                  // { id, subject, name, got, max, date }
      mistakes: [],                // { id, subject, text, level, next, learned }
      habits: [
        { id: "sleep", name: "In bed on time", auto: "sleep" },
        { id: "check", name: "Checked every subject for homework", auto: "check" },
        { id: "phone", name: "Phone in another room while studying" },
      ],
      habitLog: {},                // by date: { phone: true }
      goals: {},                   // by the week's Monday: [{ id, text, done }]
      // The weekly report, by the week's Monday. ticks: this week's part of a long
      // step, or a test. extra: lines you typed yourself.
      report: {},                  // { ticks: { "part:id": true }, extra: [{ id, text, done }] }
      plan: [],                    // long plan: { id, phase, name, start, end, note, estimate, done, doneAt }
      sent: {},                    // calendar alerts you have already exported
    };
  }

  // ---- The old example data -------------------------------------------------
  // Earlier versions of the app started with invented homework and guessed
  // dates. If they are still in your data, they would end up in your plan, so
  // the app offers to remove exactly these and nothing you typed yourself.
  const OLD_HOMEWORK = [
    "Exercise 4C, circular measure", "Write up the resistivity practical", "Enthalpy changes worksheet",
    "Copy 20 words in Mongolian script", "Past paper 22, questions 1 to 4", "HSK 4 lesson 7 vocabulary",
    "Permutations practice set", "Trace table for bubble sort", "Read chapter 9, reaction kinetics",
  ];
  // The example homework is deleted by itself. The guessed dates stay until you
  // look at them, because some of them may be right.
  function dropExampleHomework() {
    const ids = findExamples().homework.map(function (h) { return h.id; });
    if (!ids.length) return;
    store.homework = store.homework.filter(function (h) { return ids.indexOf(h.id) < 0; });
    save();
  }
  function findExamples() {
    // Homework added in this version has "minutes"; the examples never did.
    // All nine were created in the same moment, the first time the app opened.
    // If you type the same title later, it has a different time and is kept.
    const old = store.homework.filter(function (h) { return h.minutes === undefined && OLD_HOMEWORK.indexOf(h.title) >= 0; });
    const first = old.map(function (h) { return h.created || ""; }).sort()[0] || "";
    const born = new Date(first).getTime();
    const group = old.filter(function (h) { return Math.abs(new Date(h.created).getTime() - born) < 2000; });
    return {
      // One alone could be yours, so only a group counts.
      homework: group.length > 1 ? group : [],
      dates: store.exams.concat(store.deadlines).filter(function (x) { return x.sample; }),
    };
  }

  // ---------------------------------------------------------------------------
  // Reading and writing the notebook (localStorage)
  // ---------------------------------------------------------------------------
  let store = null;          // all your data, kept in memory while the app is open
  let canSave = true;        // false if the browser refuses to let us save

  function load() {
    let text = null;
    try {
      text = window.localStorage.getItem(STORAGE_KEY);
    } catch (err) {
      // Some browsers block storage completely (for example, strict private modes).
      canSave = false;
    }
    if (text) {
      try {
        const parsed = JSON.parse(text);
        const problem = checkShape(parsed);
        if (!problem) return upgrade(parsed);
        console.warn("Saved data looked wrong (" + problem + "), starting with starter data.");
      } catch (err) {
        console.warn("Saved data could not be read, starting with starter data.", err);
      }
      keepBrokenCopy(text);
    }
    store = starterData();
    save();
    return store;
  }

  // If saved data is ever damaged, keep a copy instead of throwing it away.
  function keepBrokenCopy(text) {
    try { window.localStorage.setItem(STORAGE_KEY + ".broken", text); } catch (err) { /* nothing more we can do */ }
  }

  function save() {
    if (!canSave) return false;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
      return true;
    } catch (err) {
      // Usually means the phone is out of space for this app.
      console.error("Could not save", err);
      canSave = false;
      return false;
    }
  }

  // Fill in anything a newer version of the app expects but an old save lacks.
  function upgrade(d) {
    const base = starterData();
    ["periods", "timetable", "afterSchool", "timerSettings"].forEach(function (k) {
      if (d[k] === undefined) d[k] = base[k];
    });
    ["homework", "exams", "deadlines", "studyLog", "scores", "mistakes", "plan"].forEach(function (k) {
      if (!Array.isArray(d[k])) d[k] = [];
    });
    d.timerSettings = Object.assign({}, base.timerSettings, d.timerSettings);
    ["nights", "sleep", "habitLog", "goals", "report", "sent"].forEach(function (k) {
      if (!isPlain(d[k])) d[k] = {};
    });
    if (!Array.isArray(d.habits)) d.habits = base.habits;
    d.prefs = Object.assign({}, base.prefs, isPlain(d.prefs) ? d.prefs : {});
    if (d.lastBackup === undefined) d.lastBackup = null;
    if (d.timerState === undefined) d.timerState = null;
    d.version = DATA_VERSION;
    return clean(d, base);
  }

  function isPlain(x) { return Boolean(x) && typeof x === "object" && !Array.isArray(x); }

  // Checks that something really is Study Mate data. Returns a short problem
  // description, or "" if it looks fine. Used for saves and for backups.
  const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
  const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
  const LISTS = ["homework", "exams", "deadlines", "studyLog", "scores", "mistakes", "habits", "plan"];

  // Turns anything into a real date like "2027-01-05". A slip like
  // "20277-01-05" becomes 2027. If nothing can be read, it becomes today, so
  // the homework itself is never lost because of one wrong key.
  function fixDate(x) {
    const m = /^(\d{4})\d*-(\d{2})-(\d{2})$/.exec(String(x));
    const text = m ? m[1] + "-" + m[2] + "-" + m[3] : "";
    const d = new Date(text + "T00:00:00");
    return m && !isNaN(d) && toISODate(d) === text ? text : dayFromToday(0);
  }
  function num(x, fallback) { const n = Number(x); return x !== null && x !== "" && isFinite(n) ? n : fallback; }
  function text(x) { return x === null || x === undefined ? "" : String(x); }
  function moment(x) { const d = new Date(x); return x && !isNaN(d) ? d.toISOString() : null; }

  // Makes sure every saved thing has the type the app expects. Runs on your
  // own save and on every imported backup, so a damaged or hand-made file
  // cannot break a screen.
  function clean(d, base) {
    const known = subjects.map(function (s) { return s.id; });
    function sub(x) { return known.indexOf(x) >= 0 ? x : null; }
    function each(name, fix) {
      const seen = {};
      d[name] = d[name].filter(isPlain).map(function (x) {
        x.id = text(x.id) || newId();
        if (seen[x.id]) x.id = newId();
        seen[x.id] = true;
        fix(x);
        return x;
      });
    }
    d.periods.forEach(function (p) { if (p.after !== undefined) p.after = text(p.after); });
    d.timetable = d.timetable.map(function (day) {
      return d.periods.map(function (p, i) {
        const l = day[i];
        return isPlain(l) && sub(l.subject) ? { subject: l.subject, room: text(l.room) } : null;
      });
    });
    each("homework", function (h) {
      h.subject = sub(h.subject); h.title = text(h.title) || "Homework"; h.due = fixDate(h.due); h.done = Boolean(h.done);
      h.reminder = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(h.reminder) ? h.reminder.slice(0, 16) : null;
      h.doneAt = moment(h.doneAt);
      if (h.minutes !== undefined) h.minutes = Math.max(5, Math.min(300, num(h.minutes, 25)));
    });
    ["exams", "deadlines"].forEach(function (k) {
      each(k, function (x) { x.name = text(x.name) || "Date"; x.date = fixDate(x.date); x.subject = sub(x.subject); x.sample = Boolean(x.sample); });
    });
    each("scores", function (x) {
      x.subject = sub(x.subject) || "math"; x.name = text(x.name) || "Test"; x.date = fixDate(x.date);
      x.max = num(x.max, 100) > 0 ? num(x.max, 100) : 100; x.got = Math.max(0, num(x.got, 0));
    });
    each("mistakes", function (x) {
      x.subject = sub(x.subject) || "math"; x.text = text(x.text); x.next = fixDate(x.next);
      x.level = Math.max(0, Math.floor(num(x.level, 0))); x.learned = Boolean(x.learned);
    });
    each("plan", function (x) {
      x.phase = text(x.phase); x.name = text(x.name) || "Step"; x.note = text(x.note);
      x.start = fixDate(x.start); x.end = fixDate(x.end);
      if (x.end < x.start) x.end = x.start;
      x.estimate = Boolean(x.estimate); x.done = Boolean(x.done); x.doneAt = x.done ? moment(x.doneAt) : null;
    });
    each("habits", function (x) { x.name = text(x.name) || "Habit"; if (x.auto !== "sleep" && x.auto !== "check") delete x.auto; });
    each("studyLog", function (x) {
      x.at = moment(x.at) || new Date().toISOString(); x.minutes = Math.max(0, num(x.minutes, 0)); x.subject = sub(x.subject);
      x.title = x.title ? text(x.title) : null;
    });
    // Things stored by date: drop anything that is not a small record.
    ["nights", "sleep", "habitLog", "goals", "report", "sent"].forEach(function (k) {
      if (!isPlain(d[k])) d[k] = {};
      if (k === "sent") return;
      Object.keys(d[k]).forEach(function (day) {
        const x = d[k][day];
        if (!ISO_DATE.test(day) || (k === "goals" ? !Array.isArray(x) : !isPlain(x))) delete d[k][day];
      });
    });
    Object.keys(d.nights).forEach(function (day) {
      const n = d.nights[day];
      if (!isPlain(n.checks)) delete n.checks;
      if (!isPlain(n.done)) delete n.done;
      Object.keys(n.done || {}).forEach(function (k) {
        const x = n.done[k];
        if (!isPlain(x)) { delete n.done[k]; return; }
        n.done[k] = { at: num(x.at, 0), subject: sub(x.subject), title: text(x.title) };
      });
    });
    Object.keys(d.sleep).forEach(function (day) {
      const x = d.sleep[day], y = {};
      if (x.none) y.none = true;
      if (HHMM.test(x.bed)) y.bed = x.bed;
      if (HHMM.test(x.wake)) y.wake = x.wake;
      d.sleep[day] = y;
    });
    Object.keys(d.goals).forEach(function (w) {
      d.goals[w] = d.goals[w].filter(isPlain).map(function (g) { return { id: text(g.id) || newId(), text: text(g.text), done: Boolean(g.done) }; });
    });
    Object.keys(d.report).forEach(function (w) {
      const r = d.report[w], ticks = {};
      Object.keys(isPlain(r.ticks) ? r.ticks : {}).forEach(function (k) { if (r.ticks[k]) ticks[k] = true; });
      d.report[w] = {
        ticks: ticks,
        extra: (Array.isArray(r.extra) ? r.extra : []).filter(isPlain).map(function (x) { return { id: text(x.id) || newId(), text: text(x.text), done: Boolean(x.done) }; }),
      };
    });

    const p = d.prefs, b = base.prefs;
    if (!HHMM.test(p.bed)) p.bed = b.bed;
    p.reportSound = Boolean(p.reportSound);
    p.nap = Math.max(0, Math.min(60, num(p.nap, b.nap)));
    p.chores = Math.max(0, Math.min(120, num(p.chores, b.chores)));
    p.focus = Array.isArray(p.focus) ? p.focus.filter(sub) : b.focus;
    p.olympiadDays = Array.isArray(p.olympiadDays) ? p.olympiadDays.filter(function (n) { return [0, 1, 2, 3, 4].indexOf(n) >= 0; }) : [];
    if (!ISO_DATE.test(p.breakFrom) || !ISO_DATE.test(p.breakTo)) p.breakFrom = p.breakTo = null;

    const t = d.timerSettings;
    ["focus", "shortBreak", "longBreak"].forEach(function (k) { t[k] = Math.max(1, Math.min(180, num(t[k], base.timerSettings[k]))); });
    t.sound = Boolean(t.sound);
    const s = d.timerState;
    const good = isPlain(s) && ["focus", "short", "long"].indexOf(s.phase) >= 0 && ["idle", "running", "paused"].indexOf(s.status) >= 0 &&
      typeof s.remainingMs === "number" && s.phaseMs > 0 && typeof s.round === "number" && (s.status !== "running" || typeof s.endAt === "number") &&
      (!s.plan || (isPlain(s.plan) && sub(s.plan.subject)));
    if (!good) d.timerState = null;
    d.lastBackup = moment(d.lastBackup);
    return d;
  }
  function checkShape(d) {
    if (!d || typeof d !== "object") return "it is not Study Mate data";
    if (typeof d.version !== "number") return "it has no version number";
    if (d.version > DATA_VERSION) return "it was made by a newer version of the app";
    if (!Array.isArray(d.periods) || !d.periods.length) return "the lesson times are missing";
    for (let i = 0; i < d.periods.length; i++) {
      const p = d.periods[i];
      if (!p || !HHMM.test(p.start) || !HHMM.test(p.end)) return "a lesson time is not like 08:15";
    }
    if (!Array.isArray(d.timetable) || d.timetable.length !== 5) return "the timetable needs 5 school days";
    for (let i = 0; i < 5; i++) {
      if (!Array.isArray(d.timetable[i])) return "a timetable day is missing";
    }
    for (let i = 0; i < LISTS.length; i++) {
      if (d[LISTS[i]] !== undefined && !Array.isArray(d[LISTS[i]])) return "the " + LISTS[i] + " list is broken";
    }
    return "";
  }

  // Hand out copies, so other files can never change the data by accident.
  function answer(value) {
    return Promise.resolve(value === undefined ? null : JSON.parse(JSON.stringify(value)));
  }

  // Shared helpers for the lists (homework, exams, deadlines, study log).
  function fixDates(x) { ["due", "date", "next"].forEach(function (k) { if (x[k] !== undefined) x[k] = fixDate(x[k]); }); return x; }
  function addTo(listName, fields, defaults) {
    const item = fixDates(Object.assign({ id: newId() }, defaults, fields));
    store[listName].push(item);
    save();
    return answer(item);
  }
  function updateIn(listName, id, changes) {
    const found = store[listName].find(function (x) { return x.id === id; });
    if (!found) return answer(null);
    Object.keys(changes).forEach(function (k) { if (k !== "id") found[k] = changes[k]; });
    fixDates(found);
    save();
    return answer(found);
  }
  function removeFrom(listName, id) {
    const before = store[listName].length;
    store[listName] = store[listName].filter(function (x) { return x.id !== id; });
    save();
    return answer(store[listName].length < before);
  }

  function nightOf(day) {
    if (!isPlain(store.nights[day])) store.nights[day] = {};
    return store.nights[day];
  }

  function reportOf(monday) {
    if (!isPlain(store.report[monday])) store.report[monday] = { ticks: {}, extra: [] };
    return store.report[monday];
  }

  // Checks a backup file's text WITHOUT changing anything.
  function checkBackup(text) {
    let parsed;
    try { parsed = JSON.parse(text); } catch (err) {
      return Promise.reject(new Error("This file is not a Study Mate backup."));
    }
    const problem = checkShape(parsed);
    if (problem) return Promise.reject(new Error("This backup cannot be used: " + problem + "."));
    return answer({
      homework: (parsed.homework || []).length,
      exams: (parsed.exams || []).length,
      deadlines: (parsed.deadlines || []).length,
      savedAt: parsed.lastBackup || null,
    });
  }

  store = load();
  dropExampleHomework();

  // Study Mate open in two windows on the computer: when the other window
  // saves, take its newer data instead of overwriting it with ours.
  if (window.addEventListener) {
    window.addEventListener("storage", function (e) {
      if (e.key !== STORAGE_KEY || !e.newValue) return;
      try {
        const parsed = JSON.parse(e.newValue);
        if (!checkShape(parsed)) { store = upgrade(parsed); if (window.StudyData.onOutsideChange) window.StudyData.onOutsideChange(); }
      } catch (err) { /* ignore a half-written save */ }
    });
  }

  // Ask the browser to treat our data as important and not clear it to save
  // space. Browsers may say no; that is fine, it just means "best effort".
  if (navigator.storage && navigator.storage.persist) {
    navigator.storage.persist().catch(function () {});
  }

  // ---- The public "doorway" the rest of the app uses ------------------------
  window.StudyData = {
    // Is saving working? If false, the app warns you.
    canSave: function () { return canSave; },

    getSubjects: function () { return answer(subjects); },
    getPeriods: function () { return answer(store.periods); },
    getAfterSchool: function () { return answer(store.afterSchool); },

    // Returns 5 days (Monday first); each day is a list of lessons or null.
    getTimetable: function () { return answer(store.timetable); },
    // Replace the whole timetable (used by the timetable editor).
    saveTimetable: function (timetable) {
      store.timetable = JSON.parse(JSON.stringify(timetable));
      save();
      return answer(store.timetable);
    },

    // ---- Homework ----
    getHomework: function () { return answer(store.homework); },
    addHomework: function (item) {
      return addTo("homework", {
        subject: item.subject, title: item.title, due: item.due, reminder: item.reminder || null, minutes: item.minutes || 25,
      }, { done: false, created: new Date().toISOString() });
    },
    updateHomework: function (id, changes) { return updateIn("homework", id, changes); },
    setHomeworkDone: function (id, done) { 
      return updateIn("homework", id, { done: Boolean(done), doneAt: done ? new Date().toISOString() : null });
    },
    deleteHomework: function (id) { return removeFrom("homework", id); },

    // ---- Exams and deadlines ----
    getExams: function () { return answer(store.exams); },
    addExam: function (item) { return addTo("exams", { name: item.name, date: item.date, subject: item.subject || null }, {}); },
    updateExam: function (id, changes) { return updateIn("exams", id, changes); },
    deleteExam: function (id) { return removeFrom("exams", id); },

    getDeadlines: function () { return answer(store.deadlines); },
    addDeadline: function (item) { return addTo("deadlines", { name: item.name, date: item.date }, {}); },
    updateDeadline: function (id, changes) { return updateIn("deadlines", id, changes); },
    deleteDeadline: function (id) { return removeFrom("deadlines", id); },

    // ---- Timer ----
    getTimerSettings: function () { return answer(store.timerSettings); },
    saveTimerSettings: function (settings) {
      store.timerSettings = Object.assign({}, store.timerSettings, settings);
      save();
      return answer(store.timerSettings);
    },
    getStudyLog: function () { return answer(store.studyLog); },
    getTimerState: function () { return answer(store.timerState); },
    saveTimerState: function (state) {
      store.timerState = state ? JSON.parse(JSON.stringify(state)) : null;
      save();
      return answer(store.timerState);
    },
    addStudySession: function (session) {
      return addTo("studyLog", session, { at: new Date().toISOString() });
    },

    // ---- Tonight, sleep, scores, mistakes, habits, goals ----
    // Everything the planner needs, in one go.
    getPlanner: function () {
      const out = {};
      ["prefs", "nights", "sleep", "scores", "mistakes", "habits", "habitLog", "goals", "report", "sent", "plan"].forEach(function (k) { out[k] = store[k]; });
      return answer(out);
    },
    savePrefs: function (changes) { Object.assign(store.prefs, changes); save(); return answer(store.prefs); },

    setDayType: function (day, dayType) { nightOf(day).dayType = dayType; save(); return answer(true); },
    // how: "none" (no homework) or "added". null asks again.
    setCheck: function (day, subject, how) {
      const n = nightOf(day);
      n.checks = n.checks || {};
      if (how) n.checks[subject] = how; else delete n.checks[subject];
      save(); return answer(true);
    },
    // info: { at (minutes), subject, title } or null to untick.
    setPlanDone: function (day, key, info) {
      const n = nightOf(day);
      n.done = n.done || {};
      if (info) n.done[key] = info; else delete n.done[key];
      save(); return answer(true);
    },
    saveSleep: function (day, changes) {
      if (changes) store.sleep[day] = Object.assign({}, changes.none ? {} : store.sleep[day], changes);
      else delete store.sleep[day];
      save(); return answer(store.sleep[day]);
    },

    addScore: function (x) { return addTo("scores", x, {}); },
    updateScore: function (id, changes) { return updateIn("scores", id, changes); },
    deleteScore: function (id) { return removeFrom("scores", id); },
    addMistake: function (x) { return addTo("mistakes", x, { level: 0, learned: false }); },
    updateMistake: function (id, changes) { return updateIn("mistakes", id, changes); },
    deleteMistake: function (id) { return removeFrom("mistakes", id); },

    // Adds a pasted plan. A step or date with the same name is updated, so
    // pasting twice makes no doubles, and a step you ticked stays ticked.
    savePlan: function (steps, dates) {
      steps.forEach(function (s) {
        const old = store.plan.find(function (x) { return x.name === s.name; });
        if (old) Object.assign(old, s, { done: old.done || s.done });
        else store.plan.push(Object.assign({ id: newId() }, s));
      });
      dates.forEach(function (x) {
        const old = store.deadlines.find(function (y) { return y.name === x.name; });
        if (old) { old.date = x.date; old.sample = false; }
        else store.deadlines.push({ id: newId(), name: x.name, date: x.date, sample: false });
      });
      save(); return answer(true);
    },
    updateStep: function (id, changes) { return updateIn("plan", id, changes); },
    clearPlan: function () { store.plan = []; save(); return answer(true); },

    addHabit: function (name) { return addTo("habits", { name: name }, {}); },
    deleteHabit: function (id) { return removeFrom("habits", id); },
    setHabit: function (day, id, on) {
      store.habitLog[day] = store.habitLog[day] || {};
      if (on) store.habitLog[day][id] = true; else delete store.habitLog[day][id];
      save(); return answer(true);
    },
    saveGoals: function (monday, list) { store.goals[monday] = list; save(); return answer(list); },

    // ---- Weekly report ----
    setReportTick: function (monday, key, on) {
      const r = reportOf(monday);
      if (on) r.ticks[key] = true; else delete r.ticks[key];
      save(); return answer(true);
    },
    addReportLine: function (monday, words) {
      const x = { id: newId(), text: words, done: false };
      reportOf(monday).extra.push(x);
      save(); return answer(x);
    },
    setReportLineDone: function (monday, id, done) {
      reportOf(monday).extra.forEach(function (x) { if (x.id === id) x.done = Boolean(done); });
      save(); return answer(true);
    },
    deleteReportLine: function (monday, id) {
      const r = reportOf(monday);
      r.extra = r.extra.filter(function (x) { return x.id !== id; });
      save(); return answer(true);
    },
    markSent: function (marks) { Object.assign(store.sent, marks); save(); return answer(true); },

    getExamples: function () { return answer(findExamples()); },
    removeExamples: function () {
      const found = findExamples();
      const ids = found.homework.concat(found.dates).map(function (x) { return x.id; });
      function keep(x) { return ids.indexOf(x.id) < 0; }
      store.homework = store.homework.filter(keep);
      store.exams = store.exams.filter(keep);
      store.deadlines = store.deadlines.filter(keep);
      save(); return answer(ids.length);
    },

    // ---- Backup ----
    // Makes the backup file's text and a file name like
    // "study-mate-backup-2026-12-17.json".
    exportBackup: function () {
      store.lastBackup = new Date().toISOString();
      save();
      return answer({
        filename: "study-mate-backup-" + dayFromToday(0) + ".json",
        text: JSON.stringify(store, null, 2),
      });
    },
    getLastBackup: function () { return answer(store.lastBackup); },

    // Returns a summary (how many items) so the app can ask "Replace your
    // data with this?" before anything changes.
    checkBackup: checkBackup,

    // Replaces ALL your data with the backup.
    importBackup: function (text) {
      return checkBackup(text).then(function () {
        // Keep what you had, in case the backup was the wrong file.
        try { window.localStorage.setItem(STORAGE_KEY + ".before-import", JSON.stringify(store)); } catch (err) { /* no room: go on */ }
        store = upgrade(JSON.parse(text));
        dropExampleHomework();
        save();
        return answer(true);
      });
    },

    // Throws away everything and goes back to the starter data.
    resetToStarter: function () {
      store = starterData();
      save();
      return answer(true);
    },
  };
})();
