/*
  tests/plan.test.js — checks that a pasted plan is read and saved correctly.
  Run from the project folder:  node tests/plan.test.js
*/
const fs = require("fs"), vm = require("vm"), path = require("path"), assert = require("assert");
const saved = {};
function load() {
  const window = { localStorage: { getItem: (k) => (k in saved ? saved[k] : null), setItem: (k, v) => { saved[k] = v; }, removeItem: (k) => { delete saved[k]; } } };
  const box = vm.createContext({ window, console, navigator: {} });
  ["data.js", "planner.js", "plan.js"].forEach((f) => vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "js", f), "utf8"), box));
  return window;
}
const TEXT = `# Part one
2027-01-04 > 2027-06-30 | Choose a major | Look at 3 schools
2027-09-01 > 2027-12-15 | Big exam (estimate)
2026-11-07 > 2026-12-07 | Old step (done)
! 2027-01-05 | Registration closes (January)`;
(async () => {
  let w = load();
  const r = w.StudyPlan.parse(TEXT);
  assert.strictEqual(r.steps.length + "," + r.dates.length + "," + r.bad.length, "3,1,0");
  assert.strictEqual([r.steps[0].phase, r.steps[0].note, r.steps[1].name, r.steps[1].estimate, r.steps[2].done].join("|"), "Part one|Look at 3 schools|Big exam|true|true");
  assert.strictEqual(r.dates[0].name, "Registration closes (January)");
  assert.strictEqual(w.StudyPlan.parse("2027-02-30 > 2027-03-01 | x\n2027-05-01 > 2027-04-01 | y\nhello").bad.join(), "1,2,3");
  console.log("ok  the text is read, and bad lines are named");

  await w.StudyData.savePlan(r.steps, r.dates);
  let p = (await w.StudyData.getPlanner()).plan;
  await w.StudyData.updateStep(p[0].id, { done: true });
  w = load();                                              // close and open the app
  const again = w.StudyPlan.parse(TEXT.replace("2027-06-30", "2027-07-31").replace("2027-01-05", "2027-01-06"));
  await w.StudyData.savePlan(again.steps, again.dates);
  p = (await w.StudyData.getPlanner()).plan;
  const d = await w.StudyData.getDeadlines();
  assert.strictEqual([p.length, p[0].end, p[0].done, d.length, d[0].date].join(), "3,2027-07-31,true,1,2027-01-06");
  await w.StudyData.clearPlan();
  assert.strictEqual((await load().StudyData.getPlanner()).plan.length, 0);
  console.log("ok  pasting again updates without doubles, and ticks stay");
  console.log("\n2 checks passed.");
})().catch((e) => { console.error("FAILED:", e.message); process.exit(1); });
