/*
  tests/data.test.js — checks js/data.js on a computer, without a phone.

  Run it from the project folder with:
    TZ=Asia/Ulaanbaatar node tests/data.test.js
  "TZ=Asia/Ulaanbaatar" makes the computer pretend to be in Ulaanbaatar time.
*/
const fs = require("fs");
const vm = require("vm");
const assert = require("assert");
const path = require("path");

const source = fs.readFileSync(path.join(__dirname, "..", "js", "data.js"), "utf8");

// A pretend browser: a window with a localStorage notebook we can look inside.
function fakeBrowser(saved) {
  const notebook = Object.assign({}, saved);
  const window = {
    localStorage: {
      getItem: (k) => (k in notebook ? notebook[k] : null),
      setItem: (k, v) => { notebook[k] = String(v); },
    },
  };
  const context = { window, navigator: {}, console, Date, Math, JSON, Promise, Object, String, Array, Boolean, Number, Error };
  vm.runInNewContext(source, context);
  return { StudyData: window.StudyData, notebook };
}

async function run() {
  let passed = 0;
  async function test(name, fn) {
    await fn();
    passed++;
    console.log("ok  " + name);
  }

  await test("time zone is Ulaanbaatar (UTC+8)", async () => {
    assert.strictEqual(new Date(2026, 11, 17).getTimezoneOffset(), -480);
    assert.strictEqual(new Date(2027, 5, 17).getTimezoneOffset(), -480, "no summer time change");
  });

  await test("first open fills in starter data and saves it", async () => {
    const { StudyData, notebook } = fakeBrowser();
    const hw = await StudyData.getHomework();
    assert.strictEqual(hw.length, 0, "no invented homework");
    assert.ok(notebook["studymate.v1"], "saved to localStorage");
    const tt = await StudyData.getTimetable();
    assert.strictEqual(tt.length, 5);
    assert.strictEqual(tt[0][0].subject, "cs");
    const ts = await StudyData.getTimerSettings();
    assert.strictEqual(ts.focus, 25);
  });

  await test("a save from the old version keeps everything and gains the new parts", async () => {
    const made = new Date().toISOString();
    const old = JSON.parse(fakeBrowser().notebook["studymate.v1"]);
    ["prefs", "nights", "sleep", "scores", "mistakes", "habits", "habitLog", "goals", "sent"].forEach((k) => delete old[k]);
    old.homework = [
      { id: "s1", subject: "p1", title: "Exercise 4C, circular measure", due: "2026-12-18", done: false, created: made },
      { id: "s2", subject: "hsk", title: "HSK 4 lesson 7 vocabulary", due: "2026-12-21", done: false, created: made },
      { id: "mine", subject: "ms", title: "My own homework", due: "2027-01-12", done: false, created: made },
      { id: "again", subject: "p1", title: "Exercise 4C, circular measure", due: "2027-01-12", done: false, created: "2027-01-10T10:00:00.000Z" },
    ];
    old.exams = [{ id: "hsk4", name: "HSK 4", date: "2027-03-20", sample: true }, { id: "real", name: "Real", date: "2027-05-01", sample: false }];
    const { StudyData, notebook } = fakeBrowser({ "studymate.v1": JSON.stringify(old) });
    // Opening the app again and again must not remove anything more.
    const again = fakeBrowser(fakeBrowser(notebook).notebook);
    assert.strictEqual((await again.StudyData.getHomework()).map((h) => h.id).join(), "mine,again");
    // The two examples are gone by themselves; what you typed stays.
    assert.strictEqual((await StudyData.getHomework()).map((h) => h.id).join(), "mine,again");
    assert.strictEqual((await StudyData.getPlanner()).prefs.bed, "00:00");
    const found = await StudyData.getExamples();
    assert.strictEqual(found.homework.length, 0);
    assert.strictEqual(found.dates.length, 1);
    await StudyData.removeExamples();
    assert.strictEqual((await StudyData.getHomework()).map((h) => h.id).join(), "mine,again");
    assert.strictEqual((await StudyData.getExams())[0].id, "real");
  });

  await test("one mistyped year never costs you the rest of your data", async () => {
    const a = fakeBrowser();
    await a.StudyData.addHomework({ subject: "lit", title: "typed", due: "20277-01-05" });
    assert.strictEqual((await a.StudyData.getHomework())[0].due, "2027-01-05");
    // Even if a bad date is already in the save from the old version:
    const saved = JSON.parse(a.notebook["studymate.v1"]);
    saved.homework[0].due = "20277-01-05";
    saved.homework.push({ id: "x", subject: "phys", title: "other", due: "nonsense" });
    const hw = await fakeBrowser({ "studymate.v1": JSON.stringify(saved) }).StudyData.getHomework();
    assert.strictEqual(hw.map((h) => h.title).join(), "typed,other");
    assert.strictEqual(hw[0].due, "2027-01-05");
    assert.match(hw[1].due, /^\d{4}-\d{2}-\d{2}$/);
  });

  await test("a strange backup is made safe, and the old data is kept aside", async () => {
    const { StudyData, notebook } = fakeBrowser();
    await StudyData.addHomework({ subject: "lit", title: "before", due: "2027-01-05" });
    const x = JSON.parse(notebook["studymate.v1"]);
    const evil = "<img src=x onerror=alert(1)>";
    x.homework = [{ id: "a", subject: evil, title: 5, due: "2027-01-05", done: evil, reminder: 5, minutes: evil }, null, 7];
    x.timerSettings.focus = evil;
    x.nights = { "2027-01-04": null, bad: {} };
    x.goals = { "2027-01-04": [{ id: "g", text: "t", done: evil }] };
    x.timetable[0].push({ subject: evil }, "x", { subject: "lit" });
    x.timerState = { phase: evil };
    x.sleep = { "2027-01-04": { bed: evil, wake: "07:00" } };
    await StudyData.importBackup(JSON.stringify(x));
    const hw = await StudyData.getHomework(), p = await StudyData.getPlanner();
    assert.strictEqual(hw.length, 1);
    assert.strictEqual([hw[0].subject, hw[0].title, hw[0].done, hw[0].reminder, hw[0].minutes].join("|"), "|5|true||25");
    assert.strictEqual((await StudyData.getTimerSettings()).focus, 25);
    assert.strictEqual(await StudyData.getTimerState(), null);
    assert.strictEqual((await StudyData.getTimetable())[0].length, 10);
    assert.strictEqual(p.goals["2027-01-04"][0].done, true);
    assert.strictEqual(Object.keys(p.nights).length + (p.sleep["2027-01-04"].bed || ""), "0");
    assert.ok(notebook["studymate.v1.before-import"].includes("before"));
  });

  await test("homework you typed yourself is never called an example", async () => {
    const { StudyData } = fakeBrowser();
    await StudyData.addHomework({ subject: "phys", title: "Write up the resistivity practical", due: "2027-01-05" });
    assert.strictEqual((await StudyData.getExamples()).homework.length, 0);
  });

  await test("ticks, checks, sleep and habits are saved", async () => {
    const a = fakeBrowser();
    await a.StudyData.setCheck("2027-01-11", "lit", "none");
    await a.StudyData.setPlanDone("2027-01-11", "practice:phys", { at: 1200, subject: "phys" });
    await a.StudyData.saveSleep("2027-01-11", { bed: "23:50" });
    await a.StudyData.saveSleep("2027-01-11", { wake: "06:30" });
    await a.StudyData.setHabit("2027-01-11", "phone", true);
    const p = await fakeBrowser(a.notebook).StudyData.getPlanner();
    assert.strictEqual(p.nights["2027-01-11"].checks.lit, "none");
    assert.strictEqual(p.nights["2027-01-11"].done["practice:phys"].at, 1200);
    assert.strictEqual(p.sleep["2027-01-11"].bed + p.sleep["2027-01-11"].wake, "23:5006:30");
    assert.strictEqual(p.habitLog["2027-01-11"].phone, true);
  });

  await test("changes survive closing and reopening the app", async () => {
    const first = fakeBrowser();
    const added = await first.StudyData.addHomework({ subject: "phys", title: "Test item", due: "2027-01-05", reminder: "2027-01-04T19:30" });
    await first.StudyData.updateHomework(added.id, { title: "Renamed" });
    await first.StudyData.saveTimerSettings({ focus: 40 });
    // "Reopen": a new page that reads the same notebook.
    const second = fakeBrowser(first.notebook);
    const hw = await second.StudyData.getHomework();
    const found = hw.find((h) => h.id === added.id);
    assert.strictEqual(found.title, "Renamed");
    assert.strictEqual(found.reminder, "2027-01-04T19:30");
    assert.strictEqual(found.due, "2027-01-05");
    assert.strictEqual((await second.StudyData.getTimerSettings()).focus, 40);
    assert.strictEqual((await second.StudyData.getTimerSettings()).shortBreak, 5);
  });

  await test("delete removes an item", async () => {
    const { StudyData } = fakeBrowser();
    await StudyData.addHomework({ subject: "lit", title: "x", due: "2027-01-05" });
    const hw = await StudyData.getHomework();
    assert.strictEqual(await StudyData.deleteHomework(hw[0].id), true);
    assert.strictEqual((await StudyData.getHomework()).length, hw.length - 1);
  });

  await test("other files get copies, not the real data", async () => {
    const { StudyData } = fakeBrowser();
    await StudyData.addHomework({ subject: "lit", title: "x", due: "2027-01-05" });
    const hw = await StudyData.getHomework();
    hw[0].title = "changed by accident";
    assert.notStrictEqual((await StudyData.getHomework())[0].title, "changed by accident");
  });

  await test("backup export then import gives back the same data", async () => {
    const a = fakeBrowser();
    await a.StudyData.addExam({ name: "Real exam", date: "2027-05-01" });
    const backup = await a.StudyData.exportBackup();
    assert.match(backup.filename, /^study-mate-backup-\d{4}-\d{2}-\d{2}\.json$/);
    const b = fakeBrowser();
    const info = await b.StudyData.checkBackup(backup.text);
    assert.strictEqual(info.exams, 1);
    await b.StudyData.importBackup(backup.text);
    const exams = await b.StudyData.getExams();
    assert.ok(exams.some((e) => e.name === "Real exam"));
    assert.ok(await b.StudyData.getLastBackup());
  });

  await test("a wrong file is refused and nothing changes", async () => {
    const { StudyData } = fakeBrowser();
    const before = (await StudyData.getHomework()).length;
    await assert.rejects(StudyData.importBackup("hello"), /not a Study Mate backup/);
    await assert.rejects(StudyData.importBackup(JSON.stringify({ version: 1, periods: [], timetable: [] })), /cannot be used/);
    await assert.rejects(StudyData.importBackup(JSON.stringify({ version: 99 })), /newer version/);
    assert.strictEqual((await StudyData.getHomework()).length, before);
  });

  await test("damaged saved data is kept aside and the app still opens", async () => {
    const { StudyData, notebook } = fakeBrowser({ "studymate.v1": "{not json" });
    assert.ok((await StudyData.getTimetable()).length > 0);
    assert.strictEqual(notebook["studymate.v1.broken"], "{not json");
  });

  await test("if the browser blocks storage, the app still works and says so", async () => {
    const window = { localStorage: { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); } } };
    vm.runInNewContext(source, { window, navigator: {}, console, Date, Math, JSON, Promise, Object, String, Array, Boolean, Number, Error });
    assert.strictEqual(window.StudyData.canSave(), false);
    assert.ok((await window.StudyData.getTimetable()).length > 0);
  });

  console.log("\n" + passed + " checks passed.");
}

run().catch((err) => { console.error("FAILED:", err.message); process.exit(1); });
