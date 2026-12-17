/*
  data.js — the ONLY file that knows where your data lives.

  Every other file asks this file for data through the functions at the
  bottom (StudyData.getHomework(), StudyData.getExams(), and so on).
  Later we can make these functions read from a synced online database
  instead, and nothing else in the app has to change.

  Phase 1: everything here is realistic FAKE data, kept only in memory.
  If you reload the page, any homework you added disappears. Phase 2 will
  save it for real on your phone (in "local storage").

  Every function returns a Promise (a value that arrives "a moment later").
  A real database is always a moment away, so the rest of the app is
  already written to wait for answers.
*/

(function () {
  "use strict";

  // ---- Subjects -----------------------------------------------------------
  // colour: a soft colour used as a thin line beside the subject.
  // short: a short name used in the small weekly grid.
  // Your chosen AS subjects get a colour; whole-class lessons stay neutral.
  // script: the name in traditional Mongolian script (shown vertically).
  const subjects = [
    { id: "phys", name: "Physics",            short: "Phy",  colour: "#93C5FD" },
    { id: "chem", name: "Chemistry",          short: "Chem", colour: "#86EFAC" },
    { id: "math", name: "Maths",              short: "Math", colour: "#F9A8D4" },
    { id: "p1",   name: "Pure Maths 1",       short: "P1",   colour: "#F9A8D4" },
    { id: "s1",   name: "Statistics 1",       short: "S1",   colour: "#F0ABFC" },
    { id: "cs",   name: "Computer Science",   short: "CS",   colour: "#67E8F9" },
    { id: "gp",   name: "Global Perspectives",short: "GP",   colour: "#FDE68A" },
    { id: "ms",   name: "Mongolian script",   short: "Script", colour: "#C4B5FD",
      script: "\u182E\u1823\u1829\u182D\u1823\u182F \u182A\u1822\u1834\u1822\u182D" },
    { id: "mlang",name: "Mongolian language", short: "Mon",  colour: "#C4B5FD" },
    { id: "hsk",  name: "Chinese",            short: "Chi",  colour: "#FCA5A5" },
    { id: "eng",  name: "English",            short: "Eng",  colour: "#A5ADCB" },
    { id: "lit",  name: "Literature",         short: "Lit",  colour: "#A5ADCB" },
    { id: "soc",  name: "Social studies",     short: "Soc",  colour: "#A5ADCB" },
    { id: "pe",   name: "PE",                 short: "PE",   colour: "#A5ADCB" },
  ];

  // ---- The school day -------------------------------------------------------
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

  // ---- Weekly timetable -----------------------------------------------------
  // One row per school day (Monday to Friday), one entry per period above.
  // Read from the colour blocks: yellow = Computer Science (B12) on Monday and
  // Friday, Global Perspectives (GR2, room 407) on Tuesday and Thursday,
  // green = Chemistry (ChLab), blue = Physics group 1 (GR1 lab),
  // beige = Maths, purple = Chinese. null means a free period.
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

  // ---- After school ---------------------------------------------------------
  // Every school day after the last lesson you finish homework in the library.
  const afterSchool = { start: "16:30", place: "Library", label: "Homework time" };

  // ---- Homework -------------------------------------------------------------
  // dueIn: days from today (0 = today, 1 = tomorrow, -1 = yesterday).
  // Counting from today keeps the fake list looking fresh whenever you open it.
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
    { subject: "cs",   title: "Pseudocode: linear search",          dueIn: -2, done: true },
  ];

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

  let nextId = 1;
  const homework = homeworkSeed.map(function (h) {
    return {
      id: String(nextId++),
      subject: h.subject,
      title: h.title,
      due: dayFromToday(h.dueIn),
      done: Boolean(h.done),
    };
  });

  // ---- Exams ----------------------------------------------------------------
  // SAMPLE dates only. Replace them with your real dates later.
  const exams = [
    { id: "hsk4",   subject: "hsk",  name: "HSK 4",                     date: "2027-03-20" },
    { id: "csca",   subject: null,   name: "CSCA",                      date: "2027-04-17" },
    { id: "cs-1",   subject: "cs",   name: "Computer Science, Paper 1", date: "2027-05-10" },
    { id: "phys-1", subject: "phys", name: "Physics, Paper 1",          date: "2027-05-13" },
    { id: "p1-1",   subject: "p1",   name: "Pure Maths 1, Paper 1",     date: "2027-05-18" },
    { id: "chem-2", subject: "chem", name: "Chemistry, Paper 2",        date: "2027-05-21" },
    { id: "cs-2",   subject: "cs",   name: "Computer Science, Paper 2", date: "2027-05-25" },
    { id: "phys-2", subject: "phys", name: "Physics, Paper 2",          date: "2027-06-02" },
    { id: "s1-5",   subject: "s1",   name: "Statistics 1, Paper 5",     date: "2027-06-08" },
  ];

  // ---- Scholarship plan (China) ---------------------------------------------
  // SAMPLE dates only. Replace them with the real deadlines when you know them.
  const deadlines = [
    { id: "hit-email",  name: "Send the email to HIT",       date: "2027-01-08" },
    { id: "hskk",       name: "HSKK results come out",       date: "2027-01-22" },
    { id: "heu-open",   name: "HEU applications open",       date: "2027-02-01" },
    { id: "csca-reg",   name: "CSCA registration closes",    date: "2027-02-26" },
    { id: "hit-open",   name: "HIT applications open",       date: "2027-03-01" },
    { id: "heu-close",  name: "HEU applications close",      date: "2027-04-30" },
    { id: "hit-close",  name: "HIT applications close",      date: "2027-05-15" },
  ];

  // ---- Helpers --------------------------------------------------------------
  // Hand out copies, so other files can never change the data by accident.
  function answer(value) {
    return Promise.resolve(JSON.parse(JSON.stringify(value)));
  }

  // ---- The public "doorway" the rest of the app uses ------------------------
  window.StudyData = {
    getSubjects: function () { return answer(subjects); },
    getPeriods: function () { return answer(periods); },

    // Returns 5 days (Monday first); each day is a list of lessons or null.
    getTimetable: function () {
      return answer(week.map(function (day) {
        return day.map(function (subjectId) {
          return subjectId ? { subject: subjectId, room: rooms[subjectId] } : null;
        });
      }));
    },

    getAfterSchool: function () { return answer(afterSchool); },

    getHomework: function () { return answer(homework); },

    // Phase 1: kept in memory only (gone after a reload).
    addHomework: function (item) {
      const created = {
        id: String(nextId++),
        subject: item.subject,
        title: item.title,
        due: item.due,
        done: false,
      };
      homework.push(created);
      return answer(created);
    },

    setHomeworkDone: function (id, done) {
      const found = homework.find(function (h) { return h.id === id; });
      if (found) found.done = Boolean(done);
      return answer(found || null);
    },

    getExams: function () { return answer(exams); },
    getDeadlines: function () { return answer(deadlines); },
  };
})();
