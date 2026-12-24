/*
  planner.js — decides what you should do tonight. No screen code here.

  THE RULES, in order:
    1. Homework that is late or due by tomorrow. Mongolian subjects go first,
       because those are the ones that get forgotten.
    2. Revision for a test in the next 2 days.
    3. Homework due in the next 3 days.
    4. Revision for a test in the next 7 days, then old mistakes that are due
       for another try, then practice in your weakest subject.

  The jobs are packed into the evening's study blocks. If you open the app
  late, the blocks that have already passed are gone and the plan is made
  again from what is left. Nothing is EVER planned after bedtime: jobs that
  do not fit are listed as "won't fit", so you can choose, not stay up.

  Times in this file are minutes since midnight: 18:40 is 1120.
  Midnight at the END of the day is 1440, and 00:30 after that is 1470.
*/

(function () {
  "use strict";

  const MONGOLIAN = ["mlang", "lit", "ms"];
  const MAX_REVISION = 3;          // revision blocks in one evening, at most

  // Different ideas for practice, so it is not the same sentence every day.
  const PRACTICE = {
    phys: ["10 multiple-choice questions, then mark them", "One structured question from a past paper", "Write this week's formulas from memory, then use each one"],
    math: ["10 questions from this week's topic", "One past-paper question against the clock", "Redo the hardest question from last lesson"],
    cs:   ["One past-paper theory question", "Trace table practice with one algorithm", "Write one algorithm in pseudocode from memory"],
    chem: ["10 multiple-choice questions, then mark them", "One calculation question from a past paper", "Write this topic's definitions from memory"],
    hsk:  ["Review 30 words", "One reading passage", "One listening section"],
  };
  const PRACTICE_ANY = ["Do some questions, then mark them", "Explain this week's topic out loud, then check your notes"];

  // ---- Dates (text like "2027-01-12") --------------------------------------
  function pad(n) { return String(n).padStart(2, "0"); }
  function iso(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function parse(s) { const p = s.split("-").map(Number); return new Date(p[0], p[1] - 1, p[2]); }
  function addDays(s, n) { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); }
  function daysBetween(a, b) { return Math.round((parse(b) - parse(a)) / 86400000); }
  function weekday(s) { return (parse(s).getDay() + 6) % 7; }        // Monday = 0
  function mondayOf(s) { return addDays(s, -weekday(s)); }
  function toMin(hhmm) { const p = hhmm.split(":").map(Number); return p[0] * 60 + p[1]; }
  function toHHMM(min) { const m = ((min % 1440) + 1440) % 1440; return pad(Math.floor(m / 60)) + ":" + pad(m % 60); }

  // After midnight it is still "last night" until 5 in the morning.
  function clock(now) {
    const m = now.getHours() * 60 + now.getMinutes();
    return m < 300 ? { day: addDays(iso(now), -1), min: m + 1440 } : { day: iso(now), min: m };
  }

  // Bedtime as minutes. "00:00" and "00:30" belong to the end of the day.
  function bedMinutes(prefs) { const m = toMin(prefs.bed); return m < 720 ? m + 1440 : m; }

  // Pure Maths and Statistics are both taught in your Maths lessons.
  function lessonSubject(id) { return id === "p1" || id === "s1" ? "math" : id; }

  function onBreak(day, prefs) {
    return Boolean(prefs.breakFrom && prefs.breakTo && day >= prefs.breakFrom && day <= prefs.breakTo);
  }

  function hasSchool(day, timetable, prefs) {
    const w = weekday(day);
    return w < 5 && !onBreak(day, prefs) && (timetable[w] || []).some(Boolean);
  }

  // The next date (after "from") that has a lesson in this subject, or null.
  function nextLesson(subject, from, timetable, prefs) {
    const want = lessonSubject(subject);
    for (let i = 1; i <= 60; i++) {
      const day = addDays(from, i);
      if (!hasSchool(day, timetable, prefs)) continue;
      if (timetable[weekday(day)].some(function (l) { return l && lessonSubject(l.subject) === want; })) return day;
    }
    return null;
  }

  // ---- The shape of the day -------------------------------------------------
  // dayType: "home" (straight home), "library" (stay until 6) or "off" (no school)
  function slots(dayType, prefs) {
    const bed = bedMinutes(prefs);
    const list = [];
    function add(kind, start, length, label) { list.push({ kind: kind, start: start, end: start + length, label: label }); return start + length; }
    let t, blocks = 3;

    if (dayType === "library") {
      add("study", toMin("16:40"), 40, "Library");
      add("study", toMin("17:25"), 35, "Library");
      t = add("rest", toMin("18:00"), 30, "Go home");
      if (prefs.chores) t = add("chores", t, prefs.chores, "House chores");
      t = add("rest", t, 30, "Dinner");
      blocks = 2;
    } else if (dayType === "off") {
      t = add("study", toMin("11:00"), 50) + 10;
      t = add("study", t, 50) + 10;
      t = add("rest", t, 60, "Lunch");
      if (prefs.chores) t = add("chores", t, prefs.chores, "House chores");
      t = Math.max(t, toMin("15:00"));
      t = add("study", t, 50) + 10;
      t = add("study", t, 50);
      add("free", t, toMin("19:30") - t, "Free time");
      t = add("rest", toMin("19:30"), 30, "Dinner");
      blocks = 2;
    } else {
      t = add("rest", toMin("17:00"), 10, "Water and a snack");
      if (prefs.nap) t = add("nap", t, prefs.nap, "Nap, with an alarm set first") + 5;
      if (prefs.chores) t = add("chores", t, prefs.chores, "House chores");
      t = add("study", t, 50);
      t = add("rest", t, 30, "Dinner");
    }
    for (let i = 0; i < blocks && t + 50 <= bed - 45; i++) t = add("study", t, 50) + 10;
    if (t < bed) add("free", t, bed - t, "Pack your bag, then free time");
    list.push({ kind: "sleep", start: bed, end: bed, label: "Sleep" });
    return list;
  }

  // ---- What there is to do --------------------------------------------------
  function homeworkJobs(day, homework) {
    return homework.filter(function (h) { return !h.done && daysBetween(day, h.due) <= 3; })
      .map(function (h) {
        const left = daysBetween(day, h.due);
        return {
          key: "hw:" + h.id, type: "homework", homeworkId: h.id, subject: h.subject, title: h.title,
          minutes: h.minutes || 25, urgent: left <= 1, left: left,
          why: left < 0 ? "Late" : left === 0 ? "Due today" : left === 1 ? "Due tomorrow" : "Due in " + left + " days",
        };
      })
      .sort(function (a, b) {
        if (a.urgent !== b.urgent) return a.urgent ? -1 : 1;
        const am = MONGOLIAN.indexOf(a.subject) >= 0, bm = MONGOLIAN.indexOf(b.subject) >= 0;
        if (a.urgent && am !== bm) return am ? -1 : 1;
        return a.left - b.left;
      });
  }

  // Your average in a subject, from the 5 newest scores. null if there are none.
  function average(scores, subject) {
    const mine = scores.filter(function (s) { return lessonSubject(s.subject) === lessonSubject(subject) && s.max > 0; })
      .sort(function (a, b) { return a.date < b.date ? 1 : -1; }).slice(0, 5);
    if (!mine.length) return null;
    return Math.round(mine.reduce(function (sum, s) { return sum + (s.got / s.max) * 100; }, 0) / mine.length);
  }

  function pick(list, day) { return list[Math.abs(daysBetween("2026-01-01", day)) % list.length]; }

  // The last day you studied each subject, from the timer and from ticks.
  function lastStudied(day, d) {
    const last = {};
    function saw(subject, when) {
      if (!subject || when >= day) return;
      const s = lessonSubject(subject);
      if (!last[s] || when > last[s]) last[s] = when;
    }
    d.studyLog.forEach(function (x) { saw(x.subject, iso(new Date(x.at))); });
    Object.keys(d.nights).forEach(function (n) {
      const done = d.nights[n].done || {};
      Object.keys(done).forEach(function (k) { saw(done[k].subject, n); });
    });
    return last;
  }

  function revisionJobs(day, d) {
    const jobs = [];
    const used = {};
    function add(job) {
      const s = lessonSubject(job.subject);
      if (used[s]) return;                    // one block per subject per evening
      used[s] = true;
      jobs.push(Object.assign({ type: "revision", minutes: 50, urgent: false }, job));
    }

    // Tests in the next 7 days, nearest first. Guessed "sample" dates never count.
    d.exams.filter(function (e) { const n = daysBetween(day, e.date); return !e.sample && e.subject && n >= 1 && n <= 7; })
      .sort(function (a, b) { return a.date < b.date ? -1 : 1; })
      .forEach(function (e) {
        const n = daysBetween(day, e.date);
        add({
          key: "test:" + e.id, subject: e.subject, testSoon: n <= 2,
          title: "Revise for " + e.name, why: n === 1 ? "Test tomorrow" : "Test in " + n + " days",
        });
      });

    // Mistakes whose next try is today or earlier.
    const due = {};
    d.mistakes.filter(function (m) { return !m.learned && m.next <= day; })
      .forEach(function (m) { const s = lessonSubject(m.subject); due[s] = (due[s] || 0) + 1; });
    Object.keys(due).sort(function (a, b) { return due[b] - due[a]; }).forEach(function (s) {
      add({ key: "mistakes:" + s, subject: s, minutes: 25, mistakes: true,
        title: "Try " + due[s] + " old " + (due[s] === 1 ? "mistake" : "mistakes") + " again", why: "From your mistake list" });
    });

    // Practice: the lowest average comes first, but not the same subject every night.
    const last = lastStudied(day, d);
    const focus = d.prefs.focus.slice();
    d.scores.forEach(function (x) { const s = lessonSubject(x.subject); if (focus.indexOf(s) < 0) focus.push(s); });
    focus.map(function (s, i) {
      const avg = average(d.scores, s);
      const ago = last[s] ? daysBetween(last[s], day) : 9;
      // Subjects you did not name as hard only come up when their scores drop.
      // A subject you already have homework in tonight can wait too.
      const busy = d.homework.some(function (h) { return !h.done && lessonSubject(h.subject) === s && daysBetween(day, h.due) <= 1; });
      const extra = (d.prefs.focus.indexOf(s) < 0 ? 20 : 0) + (busy ? 15 : 0);
      return { subject: s, avg: avg, rank: (avg === null ? 60 : avg) + (ago <= 1 ? 25 : ago === 2 ? 10 : 0) + extra + i / 10 };
    }).sort(function (a, b) { return a.rank - b.rank; }).forEach(function (x) {
      add({ key: "practice:" + x.subject, subject: x.subject, title: pick(PRACTICE[x.subject] || PRACTICE_ANY, day),
        why: x.avg === null ? "One of your hard subjects" : "Your average is " + x.avg + "%" });
    });
    return jobs;
  }

  // ---- Putting it together --------------------------------------------------
  // d: { homework, exams, scores, mistakes, studyLog, nights, prefs, timetable }
  function plan(now, d) {
    const c = clock(now);
    const bed = bedMinutes(d.prefs);
    const night = d.nights[c.day] || {};
    const school = hasSchool(c.day, d.timetable, d.prefs);
    const dayType = school ? (night.dayType === "library" ? "library" : "home") : "off";
    const done = night.done || {};
    const all = slots(dayType, d.prefs).map(function (s) {
      return Object.assign({ items: [], past: s.kind !== "sleep" && s.end <= c.min, now: s.start <= c.min && c.min < s.end }, s);
    });

    const hw = homeworkJobs(c.day, d.homework);
    const revDone = Object.keys(done).length;
    const rev = revisionJobs(c.day, d).filter(function (j) { return !done[j.key]; })
      .slice(0, Math.max(0, MAX_REVISION - revDone));
    const queue = hw.filter(function (j) { return j.urgent; })
      .concat(rev.filter(function (j) { return j.testSoon; }))
      .concat(hw.filter(function (j) { return !j.urgent; }))
      .concat(rev.filter(function (j) { return !j.testSoon; }));
    const urgentLeft = queue.filter(function (j) { return j.urgent; });

    // When did you last finish something? If it was in the current block, the
    // rest of that block is your break (unless something urgent is left).
    let lastTick = -1;
    Object.keys(done).forEach(function (k) { lastTick = Math.max(lastTick, done[k].at); });
    const doneHomework = d.homework.filter(function (h) { return h.done && h.doneAt && clock(new Date(h.doneAt)).day === c.day; });
    doneHomework.forEach(function (h) { lastTick = Math.max(lastTick, clock(new Date(h.doneAt)).min); });

    const open = all.filter(function (s) { return s.kind === "study" && !s.past; }).map(function (s) {
      s.resting = s.now && lastTick >= s.start && !urgentLeft.length;
      return { slot: s, room: s.resting ? 0 : s.end - Math.max(s.start, c.min) };
    });
    // The free time before bed can rescue urgent homework, but stops 15
    // minutes before bedtime.
    const last = all[all.length - 2];
    if (last && last.kind === "free" && !last.past) {
      open.push({ slot: last, room: bed - 15 - Math.max(last.start, c.min), urgentOnly: true });
    }

    const wontFit = [];
    queue.forEach(function (job) {
      let need = job.minutes;
      let part = false;
      for (let i = 0; i < open.length && need > 0; i++) {
        const o = open[i];
        if (o.urgentOnly && !job.urgent) continue;
        // Homework may be split over two blocks. Revision shrinks to fit (15 minutes or more).
        const least = job.type === "homework" ? Math.min(need, 10) : 15;
        if (o.room < least) continue;
        // Up to 10 minutes over is fine: that is what the break is for. It is
        // better than a tiny "rest of it" job later.
        const over = job.type === "homework" && need > o.room && need - o.room <= 10;
        const take = over ? need : Math.min(need, o.room);
        o.slot.items.push(Object.assign({}, job, { minutes: take, part: part }));
        o.room = Math.max(0, o.room - take);
        need = job.type === "homework" ? need - take : 0;
        part = true;
      }
      if ((job.urgent || job.testSoon) && need > 0 && !(job.type === "revision" && part)) wontFit.push(Object.assign({}, job, { minutes: need }));
    });

    // What to do next: the first thing in the first block that has something.
    let next = null;
    open.some(function (o) { if (o.slot.items.length) next = { slot: o.slot, item: o.slot.items[0] }; return next; });
    return {
      day: c.day, min: c.min, bed: bed, school: school, dayType: dayType, slots: all, next: next,
      current: all.find(function (s) { return s.now; }) || null,
      wontFit: wontFit, urgentLeft: urgentLeft, pastBed: c.min >= bed,
      doneCount: revDone + doneHomework.length,
    };
  }

  // During a school day: homework that is due TODAY and still open, with the
  // time of the lesson it is for. Tonight would be too late for it.
  function dueNow(now, d) {
    const c = clock(now);
    if (!hasSchool(c.day, d.timetable, d.prefs)) return [];
    const lessons = d.timetable[weekday(c.day)];
    let lastEnd = 0;
    lessons.forEach(function (l, i) { if (l && d.periods[i]) lastEnd = toMin(d.periods[i].end); });
    if (c.min >= lastEnd) return [];
    return d.homework.filter(function (h) { return !h.done && h.due === c.day; }).map(function (h) {
      let start = null;
      lessons.forEach(function (l, i) {
        if (start === null && l && lessonSubject(l.subject) === lessonSubject(h.subject) && toMin(d.periods[i].start) > c.min) start = d.periods[i].start;
      });
      return { homework: h, lesson: start };
    }).sort(function (a, b) { return (a.lesson || "99") < (b.lesson || "99") ? -1 : 1; });
  }

  // Which of today's finished subjects still need the "any homework?" question.
  function homeworkCheck(now, d) {
    const c = clock(now);
    if (!hasSchool(c.day, d.timetable, d.prefs)) return [];
    const checks = (d.nights[c.day] || {}).checks || {};
    const over = {};                    // subject -> is its LAST lesson today over?
    d.timetable[weekday(c.day)].forEach(function (l, i) {
      if (l && l.subject !== "pe" && d.periods[i]) over[l.subject] = toMin(d.periods[i].end) <= c.min;
    });
    function first(s) { return MONGOLIAN.indexOf(s) >= 0 ? 0 : 1; }
    return Object.keys(over).filter(function (s) { return over[s] && !checks[s]; })
      .sort(function (a, b) { return first(a) - first(b); });
  }

  // ---- Mistakes: right answers come back later and later --------------------
  const GAPS = [1, 3, 7, 14, 30];       // days until the next try
  function reviewMistake(m, right, day) {
    if (!right) return { level: 0, next: addDays(day, 1), learned: false };
    const level = (m.level || 0) + 1;
    if (level >= GAPS.length) return { level: level, next: day, learned: true };
    return { level: level, next: addDays(day, GAPS[level]), learned: false };
  }

  // ---- Sleep and habits -----------------------------------------------------
  function sleepHours(s) {
    if (!s || s.none || !s.bed || !s.wake) return null;
    return Math.round(((toMin(s.wake) - toMin(s.bed) + 1440) % 1440) / 6) / 10;
  }
  function inBedOnTime(s, prefs) {
    if (!s || s.none || !s.bed) return false;
    const m = toMin(s.bed);
    return (m < 720 ? m + 1440 : m) <= bedMinutes(prefs) + 15;      // 15 minutes of kindness
  }

  // Did you keep this habit on this day? true, false, or null (nothing to keep).
  function habitKept(habit, day, d) {
    if (habit.auto === "sleep") return inBedOnTime(d.sleep[day], d.prefs);
    if (habit.auto === "check") {
      if (!hasSchool(day, d.timetable, d.prefs)) return null;
      const checks = (d.nights[day] || {}).checks || {};
      return d.timetable[weekday(day)].every(function (l) { return !l || l.subject === "pe" || checks[l.subject]; });
    }
    return Boolean((d.habitLog[day] || {})[habit.id]);
  }

  // Days in a row, counting back. Today only counts once it is kept.
  function streak(habit, today, d) {
    let n = 0;
    for (let i = 0; i < 400; i++) {
      const kept = habitKept(habit, addDays(today, -i), d);
      if (kept) n++;
      else if (kept === null || i === 0) continue;
      else break;
    }
    return n;
  }

  window.Planner = {
    MONGOLIAN: MONGOLIAN, iso: iso, parse: parse, addDays: addDays, daysBetween: daysBetween, weekday: weekday,
    mondayOf: mondayOf, toMin: toMin, toHHMM: toHHMM, clock: clock, bedMinutes: bedMinutes, lessonSubject: lessonSubject,
    onBreak: onBreak, hasSchool: hasSchool, nextLesson: nextLesson, slots: slots, plan: plan, average: average,
    homeworkCheck: homeworkCheck, dueNow: dueNow, reviewMistake: reviewMistake, sleepHours: sleepHours, inBedOnTime: inBedOnTime,
    habitKept: habitKept, streak: streak,
  };
})();
