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
    assert.ok(hw.length > 0);
    assert.ok(notebook["studymate.v1"], "saved to localStorage");
    const tt = await StudyData.getTimetable();
    assert.strictEqual(tt.length, 5);
    assert.strictEqual(tt[0][0].subject, "cs");
    const ts = await StudyData.getTimerSettings();
    assert.strictEqual(ts.focus, 25);
  });

  await test("starter homework due today uses the local (Ulaanbaatar) date", async () => {
    const { StudyData } = fakeBrowser();
    const hw = await StudyData.getHomework();
    const d = new Date();
    const today = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    assert.ok(hw.some((h) => h.due === today && h.title.startsWith("Exercise 4C")));
  });

  await test("changes survive closing and reopening the app", async () => {
    const first = fakeBrowser();
    const added = await first.StudyData.addHomework({ subject: "phys", title: "Test item", due: "2027-01-05", reminder: "19:30" });
    await first.StudyData.updateHomework(added.id, { title: "Renamed" });
    await first.StudyData.saveTimerSettings({ focus: 40 });
    // "Reopen": a new page that reads the same notebook.
    const second = fakeBrowser(first.notebook);
    const hw = await second.StudyData.getHomework();
    const found = hw.find((h) => h.id === added.id);
    assert.strictEqual(found.title, "Renamed");
    assert.strictEqual(found.reminder, "19:30");
    assert.strictEqual(found.due, "2027-01-05");
    assert.strictEqual((await second.StudyData.getTimerSettings()).focus, 40);
    assert.strictEqual((await second.StudyData.getTimerSettings()).shortBreak, 5);
  });

  await test("delete removes an item", async () => {
    const { StudyData } = fakeBrowser();
    const hw = await StudyData.getHomework();
    assert.strictEqual(await StudyData.deleteHomework(hw[0].id), true);
    assert.strictEqual((await StudyData.getHomework()).length, hw.length - 1);
  });

  await test("other files get copies, not the real data", async () => {
    const { StudyData } = fakeBrowser();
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
    assert.strictEqual(info.exams, 10);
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
    assert.ok((await StudyData.getHomework()).length > 0);
    assert.strictEqual(notebook["studymate.v1.broken"], "{not json");
  });

  await test("if the browser blocks storage, the app still works and says so", async () => {
    const window = { localStorage: { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); } } };
    vm.runInNewContext(source, { window, navigator: {}, console, Date, Math, JSON, Promise, Object, String, Array, Boolean, Number, Error });
    assert.strictEqual(window.StudyData.canSave(), false);
    assert.ok((await window.StudyData.getHomework()).length > 0);
  });

  console.log("\n" + passed + " checks passed.");
}

run().catch((err) => { console.error("FAILED:", err.message); process.exit(1); });
