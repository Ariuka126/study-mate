/*
  tests/quick-add.test.js — checks that quick add understands what you type.
  Run from the project folder:
    TZ=Asia/Ulaanbaatar node tests/quick-add.test.js
*/
const fs = require("fs");
const vm = require("vm");
const path = require("path");
const assert = require("assert");

const window = {};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "js", "quick-add.js"), "utf8"), { window });
const read = window.QuickAdd.read;

// Pretend today is Friday 18 December 2026 (local midnight, Ulaanbaatar).
const today = new Date(2026, 11, 18);

const cases = [
  ["physics worksheet friday",        { subject: "phys", title: "Worksheet", due: "2026-12-25", time: null }],
  ["Exercise 5B, friday",             { subject: null,   title: "Exercise 5B", due: "2026-12-25" }],
  ["chem enthalpy questions tomorrow",{ subject: "chem", title: "Enthalpy questions", due: "2026-12-19" }],
  ["monday stats permutations",       { subject: "s1",   title: "Permutations", due: "2026-12-21" }],
  ["mongolian script copy 20 words wed", { subject: "ms", title: "Copy 20 words", due: "2026-12-23" }],
  ["mongolian essay in 3 days",       { subject: "mlang", title: "Essay", due: "2026-12-21" }],
  ["HSK 4 lesson 7 vocab 5 jan at 7pm", { subject: "hsk", title: "HSK 4 lesson 7 vocab", due: "2027-01-05", time: "19:00" }],
  ["pure maths exercise 4C today 18:30", { subject: "p1", title: "Exercise 4C", due: "2026-12-18", time: "18:30" }],
  ["cs pseudocode linear search next week", { subject: "cs", title: "Pseudocode linear search", due: "2026-12-25" }],
  ["Chinese characters dec 1",        { subject: "hsk",  title: "Characters", due: "2027-12-01" }],
  ["physics past paper 22",           { subject: "phys", title: "Past paper 22", due: null }],
  ["gp research log thursday",       { subject: "gp",   title: "Research log", due: "2026-12-24" }],
  ["literature read chapter 4 tuesday", { subject: "lit", title: "Read chapter 4", due: "2026-12-22" }],
  ["mongolian literature essay",      { subject: "lit",   title: "Essay", due: null }],
  ["уран зохиол дүгнэлт бичих маргааш", { subject: "lit", title: "Дүгнэлт бичих", due: "2026-12-19" }],
  ["монгол бичиг 20 үг лхагва",       { subject: "ms",    title: "20 үг", due: "2026-12-23" }],
  ["монгол хэл дасгал 5 баасан гараг", { subject: "mlang", title: "Дасгал 5", due: "2026-12-25" }],
  ["нийгэм илтгэл",                   { subject: "soc",   title: "Илтгэл", due: null }],
  ["essay at 7",                      { subject: null,   title: "Essay", time: "19:00" }],
];

let passed = 0;
cases.forEach(([text, want]) => {
  const got = read(text, today);
  Object.keys(want).forEach((k) => assert.strictEqual(got[k], want[k], `"${text}": ${k} was ${JSON.stringify(got[k])}, wanted ${JSON.stringify(want[k])}`));
  passed++;
  console.log("ok  " + text + "  ->  " + JSON.stringify(got));
});
// Today is a Friday: "friday" must mean NEXT Friday, never today.
assert.strictEqual(read("x friday", today).due, "2026-12-25");
console.log("\n" + (passed + 1) + " checks passed.");
