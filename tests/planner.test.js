/*
  tests/planner.test.js — checks the rules in js/planner.js and js/calendar.js.
  Run from the project folder:
    TZ=Asia/Ulaanbaatar node tests/planner.test.js
*/
const fs = require("fs");
const vm = require("vm");
const path = require("path");
const assert = require("assert");

const window = {};
const box = vm.createContext({ window });
["planner.js", "calendar.js"].forEach((f) => vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "js", f), "utf8"), box));
const P = window.Planner, C = window.StudyCalendar;

const L = (...ids) => ids.map((s) => (s ? { subject: s, room: "" } : null));
const timetable = [
  L("cs", "cs", "ms", "lit", "math", "math", "phys", "phys", "chem", "chem"),
  L("chem", "chem", "gp", "gp", "math", "math", "eng", "eng", "phys", "phys"),
  L("soc", "pe", "pe", "eng", "eng", "chem", "chem", "math", "math", "hsk"),
  L("math", "math", "chem", "chem", "gp", "gp", "phys", "phys", "mlang", "mlang"),
  L("math", "math", "cs", "cs", "eng", "eng", "phys", "phys", "hsk", "hsk"),
];
const ends = ["09:00", "09:45", "10:30", "11:15", "12:00", "13:30", "14:15", "15:00", "15:45", "16:30"];
const starts = ["08:15", "09:00", "09:45", "10:30", "11:15", "12:45", "13:30", "14:15", "15:00", "15:45"];
const periods = ends.map((end, i) => ({ start: starts[i], end }));
const prefs = { bed: "00:00", nap: 25, chores: 60, focus: ["phys", "math", "cs"], breakFrom: null, breakTo: null };
const base = (x) => Object.assign({ homework: [], exams: [], deadlines: [], scores: [], mistakes: [], studyLog: [], nights: {}, sleep: {}, habitLog: {}, prefs, timetable, periods }, x);
const hw = (id, subject, due, x) => Object.assign({ id, subject, title: id, due, minutes: 25, done: false }, x);
// Monday 11 January 2027
const at = (h, m, day = 11) => new Date(2027, 0, day, h, m || 0);
const items = (p) => p.slots.flatMap((s) => s.items);
let passed = 0;
function test(name, fn) { fn(); passed++; console.log("ok  " + name); }

test("Mongolian homework due tomorrow comes before everything else", () => {
  const p = P.plan(at(17, 5), base({ homework: [hw("a", "phys", "2027-01-12"), hw("b", "lit", "2027-01-12")] }));
  assert.strictEqual(p.next.item.homeworkId, "b");
  assert.strictEqual(P.toHHMM(p.next.slot.start), "18:40");
});
test("a library day starts at 16:40", () => {
  const p = P.plan(at(16, 30), base({ nights: { "2027-01-11": { dayType: "library" } }, homework: [hw("a", "lit", "2027-01-12")] }));
  assert.strictEqual(P.toHHMM(p.next.slot.start), "16:40");
});
test("no tiny leftovers: a job may use a few minutes of the break", () => {
  const p = P.plan(at(18, 45), base({ homework: [hw("a", "lit", "2027-01-12"), hw("b", "phys", "2027-01-12")] }));
  assert.strictEqual(items(p).filter((i) => i.homeworkId === "b").map((i) => i.minutes).join(), "25");
});
test("nothing is planned after bedtime, at any hour, on any kind of day", () => {
  const many = Array.from({ length: 12 }, (_, i) => hw("h" + i, "math", "2027-01-12", { minutes: 50 }));
  for (const day of [11, 16]) for (const type of ["home", "library"]) for (let m = 300; m < 1740; m += 7) {
    const now = at(0, m, day);
    const iso = P.clock(now).day;
    const p = P.plan(now, base({ homework: many.map((h) => ({ ...h, due: P.addDays(iso, 1) })), nights: { [iso]: { dayType: type } } }));
    p.slots.forEach((s) => {
      const used = s.items.reduce((n, i) => n + i.minutes, 0);
      assert.ok(Math.max(s.start, s.items.length ? p.min : 0) + used <= Math.min(s.end + 10, 1440), "fits in its block");
    });
    // Every minute of urgent work is either planned or listed as not fitting.
    const total = items(p).filter((i) => i.urgent).concat(p.wontFit).reduce((n, i) => n + i.minutes, 0);
    assert.strictEqual(total, 600);
  }
});
test("waking up at 23:10 with homework due still finds a place before bed", () => {
  const p = P.plan(at(23, 10), base({ homework: [hw("a", "ms", "2027-01-12")] }));
  assert.strictEqual(p.next.item.homeworkId, "a");
  assert.strictEqual(p.wontFit.length, 0);
});
test("at 01:20 it is still last night, and past bedtime", () => {
  const p = P.plan(at(1, 20, 12), base({ homework: [hw("a", "ms", "2027-01-12")] }));
  assert.strictEqual(p.day, "2027-01-11");
  assert.ok(p.pastBed);
  assert.strictEqual(p.next, null);
  assert.strictEqual(p.wontFit.length, 1);
});
test("a test in 2 days beats homework that can wait; sample dates never count", () => {
  const p = P.plan(at(18, 0), base({
    homework: [hw("a", "chem", "2027-01-14")],
    exams: [{ id: "t", name: "Physics test", subject: "phys", date: "2027-01-13" }, { id: "s", name: "Guess", subject: "math", date: "2027-01-12", sample: true }],
  }));
  assert.strictEqual(items(p)[0].key, "test:t");
  assert.ok(!items(p).some((i) => i.key === "test:s"));
});
test("the weakest subject is practised first, but not two nights in a row", () => {
  const scores = [{ subject: "math", got: 45, max: 100, date: "2027-01-05" }, { subject: "phys", got: 60, max: 100, date: "2027-01-05" }, { subject: "cs", got: 80, max: 100, date: "2027-01-05" }];
  assert.strictEqual(items(P.plan(at(18, 0), base({ scores })))[0].subject, "math");
  const nights = { "2027-01-10": { done: { x: { at: 1200, subject: "math" } } } };
  assert.strictEqual(items(P.plan(at(18, 0), base({ scores, nights })))[0].subject, "phys");
});
test("the evening ends: after three revision jobs nothing new appears", () => {
  const done = { a: { at: 1300, subject: "phys" }, b: { at: 1310, subject: "math" }, c: { at: 1320, subject: "cs" } };
  assert.strictEqual(P.plan(at(22, 1), base({ nights: { "2027-01-11": { done } } })).next, null);
});
test("a finished job earns the rest of its block as a break", () => {
  const p = P.plan(at(20, 30), base({ nights: { "2027-01-11": { done: { "practice:phys": { at: 1229, subject: "phys" } } } } }));
  assert.ok(p.current.resting);
  assert.strictEqual(P.toHHMM(p.next.slot.start), "21:00");
});
test("no school at weekends or in a holiday", () => {
  assert.strictEqual(P.plan(at(12, 0, 16), base()).dayType, "off");
  const d = base({ prefs: { ...prefs, breakFrom: "2027-01-10", breakTo: "2027-01-20" } });
  assert.strictEqual(P.plan(at(12, 0), d).dayType, "off");
  assert.strictEqual(P.nextLesson("lit", "2027-01-11", timetable, d.prefs), "2027-01-25");
});
test("homework is due at the next lesson by default", () => {
  assert.strictEqual(P.nextLesson("lit", "2027-01-11", timetable, prefs), "2027-01-18");
  assert.strictEqual(P.nextLesson("p1", "2027-01-11", timetable, prefs), "2027-01-12");
});
test("homework due today is shown before its lesson, not only in the evening", () => {
  const d = base({ homework: [hw("a", "p1", "2027-01-11"), hw("b", "ms", "2027-01-11"), hw("c", "lit", "2027-01-12")] });
  assert.strictEqual(P.dueNow(at(10, 0), d).map((x) => x.homework.id + x.lesson).join(), "a11:15,bnull");
  assert.strictEqual(P.dueNow(at(17, 0), d).length, 0);
});
test("the homework question asks about finished lessons, Mongolian first", () => {
  assert.strictEqual(P.homeworkCheck(at(11, 0), base()).join(), "ms,cs");
  assert.strictEqual(P.homeworkCheck(at(16, 40), base()).slice(0, 2).join(), "ms,lit");
  assert.strictEqual(P.homeworkCheck(at(16, 40), base({ nights: { "2027-01-11": { checks: { ms: "none", lit: "added", cs: "none", math: "none", phys: "none", chem: "none" } } } })).length, 0);
});
test("mistakes come back after 1, 3, 7, 14 and 30 days", () => {
  let m = { level: 0 }; const gaps = [];
  while (!m.learned) { m = P.reviewMistake(m, true, "2027-01-11"); if (!m.learned) gaps.push(P.daysBetween("2027-01-11", m.next)); }
  assert.strictEqual(gaps.join(), "3,7,14,30");
  assert.strictEqual(P.reviewMistake({ level: 3 }, false, "2027-01-11").next, "2027-01-12");
});
test("a test tomorrow is never dropped in silence", () => {
  const d = base({ homework: Array.from({ length: 8 }, (_, i) => hw("h" + i, "math", "2027-01-12", { minutes: 50 })), exams: [{ id: "t", name: "Physics test", subject: "phys", date: "2027-01-12" }] });
  assert.ok(P.plan(at(17, 0), d).wontFit.some((j) => j.key === "test:t"));
});
test("sleep: hours, bedtime and streaks", () => {
  assert.strictEqual(P.sleepHours({ bed: "23:45", wake: "06:45" }), 7);
  assert.ok(P.inBedOnTime({ bed: "00:10" }, prefs));
  assert.ok(!P.inBedOnTime({ bed: "02:00" }, prefs));
  const d = base({ sleep: { "2027-01-10": { bed: "23:50" }, "2027-01-09": { bed: "00:05" }, "2027-01-08": { none: true } } });
  assert.strictEqual(P.streak({ id: "sleep", auto: "sleep" }, "2027-01-11", d), 2);
});
test("the calendar file has alarms, safe text and short lines", () => {
  const d = base({ homework: [hw("a", "lit", "2027-01-13", { title: "Уран зохиолын хураангуй; бүлэг 4, 5 ба 6-г уншаад дүгнэлт бичих" })],
    exams: [{ id: "t", name: "Physics", date: "2027-01-20" }, { id: "s", name: "Guess", date: "2027-01-20", sample: true }] });
  const list = C.dated(d, { lit: "Literature" }, at(17));
  assert.strictEqual(list.map((e) => e.id).join(), "hw-a,date-t-7,date-t-3,date-t-1");
  const text = C.file(list.concat(C.routine(d, at(17))), at(17));
  text.split("\r\n").forEach((l) => assert.ok(Buffer.byteLength(l) <= 75));
  assert.ok(text.replace(/\r\n /g, "").includes("хураангуй\\; бүлэг 4\\, 5"));
  assert.ok(text.includes("DTSTART:20270112T184000"));
  assert.ok(text.includes("UNTIL=20270615T235959"));
  assert.strictEqual((text.match(/BEGIN:VALARM/g) || []).length, 6);
  const sent = {}; list.forEach((e) => { sent[e.id] = C.mark(e); });
  assert.strictEqual(C.unsent(list, sent).length, 0);
});

console.log("\n" + passed + " checks passed.");
