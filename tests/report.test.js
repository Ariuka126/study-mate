/*
  tests/report.test.js — checks what is on the weekly report, and that
  crossed-off lines are saved.
  Run from the project folder:  TZ=Asia/Ulaanbaatar node tests/report.test.js
*/
const fs = require("fs"), vm = require("vm"), path = require("path"), assert = require("assert");
const saved = {};
function load() {
  const window = { localStorage: { getItem: (k) => (k in saved ? saved[k] : null), setItem: (k, v) => { saved[k] = v; }, removeItem: (k) => { delete saved[k]; } } };
  const box = vm.createContext({ window, console, navigator: {} });
  ["data.js", "planner.js", "report.js"].forEach((f) => vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "js", f), "utf8"), box));
  return window;
}
const MON = "2027-01-11", TODAY = "2027-01-13";
const noon = (day) => new Date(day + "T12:00:00").toISOString();
const hw = (id, due, x) => Object.assign({ id, subject: "phys", title: id, due, done: false, doneAt: null }, x);
const step = (id, start, end, x) => Object.assign({ id, name: id, start, end, done: false, doneAt: null }, x);
const base = (x) => Object.assign({ homework: [], exams: [], plan: [], goals: {}, report: {} }, x);

(async () => {
  let R = load().StudyReport;
  const ids = (d, mon = MON, today = TODAY) => Array.from(R.items(base(d), mon, today), (x) => x.id + (x.done ? "+" : "") + (x.late ? "!" : "")).join(" ");

  const homework = [hw("now", "2027-01-15"), hw("late", "2027-01-08"), hw("early", "2027-01-20", { done: true, doneAt: noon("2027-01-12") }),
    hw("next", "2027-01-19"), hw("past", "2027-01-07", { done: true, doneAt: noon("2027-01-06") })];
  assert.strictEqual(ids({ homework }), "late! now early+");
  assert.strictEqual(ids({ homework }, "2027-01-18"), "next early+");
  console.log("ok  homework: this week, still open from before, and done this week");

  const plan = [step("long", "2027-01-04", "2027-03-19"), step("ends", "2027-01-04", "2027-01-15"), step("later", "2027-01-18", "2027-01-19"), step("missed", "2027-01-04", "2027-01-08")];
  assert.strictEqual(ids({ plan }), "missed! ends long");
  const ticked = { [MON]: { ticks: { "part:long": true }, extra: [{ id: "mine", text: "x", done: false }] } };
  assert.strictEqual(ids({ plan, report: ticked }), "missed! ends long+ mine");
  assert.strictEqual(ids({ plan, report: ticked }, "2027-01-18"), "later long");
  console.log("ok  a long step has a new line every week");

  assert.strictEqual(ids({ exams: [{ id: "real", name: "t", date: "2027-01-14" }, { id: "guess", name: "t", date: "2027-01-14", sample: true }], goals: { [MON]: [{ id: "g", text: "x", done: true }] } }), "real g+");
  console.log("ok  tests and goals are on the list, guessed dates are not");

  let w = load();
  const line = await w.StudyData.addReportLine(MON, "Clean my desk");
  await w.StudyData.setReportLineDone(MON, line.id, true);
  await w.StudyData.setReportTick(MON, "part:a", true);
  await w.StudyData.setReportTick(MON, "part:b", true);
  await w.StudyData.setReportTick(MON, "part:b", false);
  w = load();                                              // close and open the app
  const r = (await w.StudyData.getPlanner()).report[MON];
  assert.strictEqual(JSON.stringify(r), JSON.stringify({ ticks: { "part:a": true }, extra: [{ id: line.id, text: "Clean my desk", done: true }] }));
  const bad = JSON.parse((await w.StudyData.exportBackup()).text);
  bad.report = { [MON]: { ticks: 5, extra: "no" }, junk: {} };
  await w.StudyData.importBackup(JSON.stringify(bad));
  assert.strictEqual(JSON.stringify((await w.StudyData.getPlanner()).report), JSON.stringify({ [MON]: { ticks: {}, extra: [] } }));
  console.log("ok  crossed-off lines are saved, and a damaged backup is repaired");
  console.log("\n4 checks passed.");
})().catch((e) => { console.error("FAILED:", e.message); process.exit(1); });
