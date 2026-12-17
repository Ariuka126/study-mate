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
  with "starter data": your real 11C timetable plus some sample homework and
  sample exam dates. Change or delete the samples whenever you like.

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
    { id: "lit",  name: "Literature",         short: "Lit",  colour: "#A5ADCB" },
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

  // Starter dates are guesses; "sample" shows a small label until you edit them.
  function markSamples(list) {
    return list.map(function (x) { return Object.assign({ sample: true }, x); });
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

    // SAMPLE homework. dueIn = days from the day you first open the app.
    const homeworkSeed = [
      { subject: "p1",   title: "Exercise 4C, circular measure",      dueIn: 0 },
      { subject: "phys", title: "Write up the resistivity practical", dueIn: -1 },
      { subject: "chem", title: "Enthalpy changes worksheet",         dueIn: 1 },
      { subject: "ms",   title: "Copy 20 words in Mongolian script",  dueIn: 1 },
      { subject: "phys", title: "Past paper 22, questions 1 to 4",    dueIn: 2 },
      { subject: "hsk",  title: "HSK 4 lesson 7 vocabulary",          dueIn: 3 },
      { subject: "s1",   title: "Permutations practice set",          dueIn: 4 },
      { subject: "cs",   title: "Trace table for bubble sort",        dueIn: 6, done: true },
      { subject: "chem", title: "Read chapter 9, reaction kinetics",  dueIn: 9 },
    ];

    return {
      version: DATA_VERSION,
      periods: periods,
      timetable: week.map(function (day) {
        return day.map(function (id) { return id ? { subject: id, room: rooms[id] } : null; });
      }),
      afterSchool: { start: "16:30", place: "Library", label: "Homework time" },
      homework: homeworkSeed.map(function (h) {
        return {
          id: newId(),
          subject: h.subject,
          title: h.title,
          due: dayFromToday(h.dueIn),
          reminder: null,          // optional reminder, like "2027-01-05T19:30"
          done: Boolean(h.done),
          created: new Date().toISOString(),
        };
      }),
      // SAMPLE exam dates (marked sample: true). Replace them with your real dates later.
      exams: markSamples([
        { id: "hsk4",   subject: "hsk",  name: "HSK 4",                     date: "2027-03-20" },
        { id: "csca",   subject: null,   name: "CSCA",                      date: "2027-04-17" },
        { id: "cs-1",   subject: "cs",   name: "Computer Science, Paper 1", date: "2027-05-10" },
        { id: "phys-1", subject: "phys", name: "Physics, Paper 1",          date: "2027-05-13" },
        { id: "p1-1",   subject: "p1",   name: "Pure Maths 1, Paper 1",     date: "2027-05-18" },
        { id: "chem-2", subject: "chem", name: "Chemistry, Paper 2",        date: "2027-05-21" },
        { id: "cs-2",   subject: "cs",   name: "Computer Science, Paper 2", date: "2027-05-25" },
        { id: "phys-2", subject: "phys", name: "Physics, Paper 2",          date: "2027-06-02" },
        { id: "s1-5",   subject: "s1",   name: "Statistics 1, Paper 5",     date: "2027-06-08" },
      ]),
      // SAMPLE scholarship deadlines (China). Replace with the real ones.
      // University application "windows" are an open date and a close date.
      deadlines: markSamples([
        { id: "hit-email",  name: "Send the email to HIT",       date: "2027-01-08" },
        { id: "hskk",       name: "HSKK results come out",       date: "2027-01-22" },
        { id: "heu-open",   name: "HEU applications open",       date: "2027-02-01" },
        { id: "csca-reg",   name: "CSCA registration closes",    date: "2027-02-26" },
        { id: "hit-open",   name: "HIT applications open",       date: "2027-03-01" },
        { id: "heu-close",  name: "HEU applications close",      date: "2027-04-30" },
        { id: "hit-close",  name: "HIT applications close",      date: "2027-05-15" },
      ]),
      // Pomodoro settings, in minutes. "sound" turns the end-of-session chime on.
      timerSettings: { focus: 25, shortBreak: 5, longBreak: 15, sound: true },
      // Finished focus sessions: { start, at, minutes, taskId, subject, title }.
      studyLog: [],
      // The Pomodoro clock itself, so it survives the app being closed.
      timerState: null,
      lastBackup: null,            // when you last exported a backup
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
    ["homework", "exams", "deadlines", "studyLog"].forEach(function (k) {
      if (!Array.isArray(d[k])) d[k] = [];
    });
    d.timerSettings = Object.assign({}, base.timerSettings, d.timerSettings);
    d.homework.forEach(function (h) { if (h.reminder === undefined) h.reminder = null; });
    if (d.lastBackup === undefined) d.lastBackup = null;
    if (d.timerState === undefined) d.timerState = null;
    d.version = DATA_VERSION;
    return d;
  }

  // Checks that something really is Study Mate data. Returns a short problem
  // description, or "" if it looks fine. Used for saves and for backups.
  const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
  const HHMM = /^\d{2}:\d{2}$/;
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
    const lists = { homework: "due", exams: "date", deadlines: "date" };
    for (const name in lists) {
      if (d[name] === undefined) continue;
      if (!Array.isArray(d[name])) return "the " + name + " list is broken";
      for (let i = 0; i < d[name].length; i++) {
        const item = d[name][i];
        if (!item || typeof item.id !== "string") return "an item in " + name + " has no id";
        if (!ISO_DATE.test(item[lists[name]])) return "a date in " + name + " is not like 2027-03-20";
      }
    }
    return "";
  }

  // Hand out copies, so other files can never change the data by accident.
  function answer(value) {
    return Promise.resolve(value === undefined ? null : JSON.parse(JSON.stringify(value)));
  }

  // Shared helpers for the lists (homework, exams, deadlines, study log).
  function addTo(listName, fields, defaults) {
    const item = Object.assign({ id: newId() }, defaults, fields);
    store[listName].push(item);
    save();
    return answer(item);
  }
  function updateIn(listName, id, changes) {
    const found = store[listName].find(function (x) { return x.id === id; });
    if (!found) return answer(null);
    Object.keys(changes).forEach(function (k) { if (k !== "id") found[k] = changes[k]; });
    save();
    return answer(found);
  }
  function removeFrom(listName, id) {
    const before = store[listName].length;
    store[listName] = store[listName].filter(function (x) { return x.id !== id; });
    save();
    return answer(store[listName].length < before);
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
        subject: item.subject, title: item.title, due: item.due, reminder: item.reminder || null,
      }, { done: false, created: new Date().toISOString() });
    },
    updateHomework: function (id, changes) { return updateIn("homework", id, changes); },
    setHomeworkDone: function (id, done) { return updateIn("homework", id, { done: Boolean(done) }); },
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
        store = upgrade(JSON.parse(text));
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
