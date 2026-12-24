/*
  quick-add.js — understands what you type in the quick-add box.

  You type something like "physics worksheet friday at 7pm" and this file
  works out:
    subject  -> Physics
    title    -> "Worksheet"
    due      -> the coming Friday, as "YYYY-MM-DD"
    time     -> "19:00" (used for the reminder)
  Nothing is saved here. app.js shows the guess, you can fix it, and only
  then is it saved through data.js.

  It is its own file so it can be tested on a computer (tests/quick-add.test.js).
*/

(function () {
  "use strict";

  const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

  // Words that point to a subject. The first match wins, so "Mongolian script"
  // is checked before plain "Mongolian".
  // "strip": if your text STARTS with one of these words, it is taken out of
  // the title, because the subject already says it ("physics worksheet" ->
  // subject Physics, title "Worksheet"). Codes like "HSK 4" are kept.
  // Mongolian words work too. (\b, "edge of a word", only understands English
  // letters, so the Mongolian words are written without it.)
  const SUBJECT_WORDS = [
    { id: "gp",    find: /\b(gp|global)\b/i,                                  strip: /^global perspectives?\b|^gp\b/i },
    { id: "ms",    find: /\b(script|bichig)\b|бичиг/i,                       strip: /^mongolian script\b|^script\b|^монгол бичиг(?=\s)/i },
    { id: "lit",   find: /\blit(erature)?\b|зохиол/i,                        strip: /^(mongolian )?literature\b|^lit\b|^(уран )?зохиол(?=\s)/i },
    { id: "mlang", find: /\bmongol(ian)?\b|\bmlang\b|монгол/i,                strip: /^mongolian( language)?\b|^mlang\b|^монгол( хэл)?(?=\s)/i },
    { id: "phys",  find: /\bphys(ics)?\b|физик/i,                             strip: /^physics\b|^phys\b|^физик(?=\s)/i },
    { id: "chem",  find: /\bchem(istry)?\b|хими/i,                            strip: /^chemistry\b|^chem\b|^хими(?=\s)/i },
    { id: "s1",    find: /\b(s1|stats?|statistics)\b/i,                       strip: /^statistics\b|^stats?\b/i },
    { id: "p1",    find: /\b(p1|pure|maths?)\b|математик/i,                   strip: /^pure maths?( 1)?\b|^maths?\b|^математик(?=\s)/i },
    { id: "cs",    find: /\b(cs|computer|pseudocode|programming|python)\b/i,  strip: /^computer science\b|^computer\b|^cs\b/i },
    { id: "hsk",   find: /\b(hsk|hskk|chinese|hanzi)\b|汉字|中文|хятад/i,      strip: /^chinese\b|^хятад( хэл)?(?=\s)/i },
    { id: "soc",   find: /\bsoc(ial)?\b|нийгэм/i,                             strip: /^social studies\b|^social\b|^soc\b|^нийгэм(?=\s)/i },
    { id: "eng",   find: /\beng(lish)?\b|англи/i,                             strip: /^english\b|^eng\b|^англи( хэл)?(?=\s)/i },
  ];

  // Monday first, like WEEKDAYS above.
  const MN_WEEKDAYS = ["даваа", "мягмар", "лхагва", "пүрэв", "баасан", "бямба", "ням"];

  function pad(n) { return String(n).padStart(2, "0"); }
  function iso(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function addDays(base, n) { const d = new Date(base); d.setDate(d.getDate() + n); return d; }

  // A day and month with no year: this year, or next year if it has passed.
  function monthDay(day, monthWord, today) {
    const month = MONTHS.indexOf(monthWord.slice(0, 3).toLowerCase());
    let d = new Date(today.getFullYear(), month, day);
    if (d.getMonth() !== month) return null;        // like 31 February
    if (d < today) d = new Date(today.getFullYear() + 1, month, day);
    return d;
  }

  // Each rule finds date words anywhere in the text and turns them into a day.
  const DATE_RULES = [
    { re: /(?:^|\s)өнөөдөр(?=\s)/i, day: function (m, t) { return t; } },
    { re: /(?:^|\s)маргааш(?=\s)/i, day: function (m, t) { return addDays(t, 1); } },
    { re: /(?:^|\s)нөгөөдөр(?=\s)/i, day: function (m, t) { return addDays(t, 2); } },
    {
      re: /(?:^|\s)(даваа|мягмар|лхагва|пүрэв|баасан|бямба|ням)(?:\s?гараг)?(?:т|д)?(?=\s)/i,
      day: function (m, t) { return addDays(t, (MN_WEEKDAYS.indexOf(m[1].toLowerCase()) - (t.getDay() + 6) % 7 + 7) % 7 || 7); },
    },
    { re: /\b(today|tonight)\b/i, day: function (m, t) { return t; } },
    { re: /\b(tomorrow|tmrw|tmr)\b/i, day: function (m, t) { return addDays(t, 1); } },
    { re: /\bin\s+(\d{1,2})\s+days?\b/i, day: function (m, t) { return addDays(t, Number(m[1])); } },
    { re: /\bnext\s+week\b/i, day: function (m, t) { return addDays(t, 7); } },
    { // "friday", "fri", "next friday": always the NEXT one, never today
      re: /\b(?:next\s+)?(mon(?:day)?|tue(?:s|sday)?|wed(?:nesday)?|thu(?:r|rs|rsday)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?)\b/i,
      day: function (m, t) {
        const target = WEEKDAYS.indexOf(m[1].slice(0, 3).toLowerCase());
        const todayIdx = (t.getDay() + 6) % 7;      // Monday = 0
        return addDays(t, (target - todayIdx + 7) % 7 || 7);
      },
    },
    { // "20 jan", "20 january"
      re: /\b(\d{1,2})\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/i,
      day: function (m, t) { return monthDay(Number(m[1]), m[2], t); },
    },
    { // "jan 20", "january 20"
      re: /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{1,2})\b/i,
      day: function (m, t) { return monthDay(Number(m[2]), m[1], t); },
    },
  ];

  // "at 7pm", "at 19:30", "7:30pm", "19:30", "7pm", "at 7" (7 alone means 7 in the evening)
  const TIME_RE = /\b(?:at\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?|(\d{1,2}):(\d{2})\s*(am|pm)?|(\d{1,2})\s*(am|pm))\b/i;

  function readTime(m) {
    let h = Number(m[1] || m[4] || m[7]);
    const min = Number(m[2] || m[5] || 0);
    const ampm = (m[3] || m[6] || m[8] || "").toLowerCase();
    if (ampm === "pm" && h < 12) h += 12;
    if (ampm === "am" && h === 12) h = 0;
    if (!ampm && m[1] && h < 8) h += 12;            // "at 7" -> 19:00
    if (h > 23 || min > 59) return null;
    return pad(h) + ":" + pad(min);
  }

  function guessSubject(text) {
    const hit = SUBJECT_WORDS.find(function (s) { return s.find.test(text); });
    return hit ? hit.id : null;
  }

  // today: a Date at local midnight (passed in so tests can choose the day).
  function read(text, today) {
    let rest = " " + String(text || "") + " ";
    let due = null, time = null;
    const said = [];

    for (let i = 0; i < DATE_RULES.length; i++) {
      const m = rest.match(DATE_RULES[i].re);
      if (!m) continue;
      const d = DATE_RULES[i].day(m, today);
      if (!d) continue;
      due = iso(d);
      said.push(m[0].trim());
      rest = rest.replace(m[0], " ");
      break;
    }

    const tm = rest.match(TIME_RE);
    if (tm) {
      time = readTime(tm);
      if (time) { said.push(tm[0].trim()); rest = rest.replace(tm[0], " "); }
    }

    // Tidy the title: drop little joining words left at the ends ("due", "by", "on").
    let title = rest.replace(/\s+/g, " ").trim()
      .replace(/\s+(due|by|for|on|at)$/i, "")
      .replace(/^(due|by|for|on)\s+/i, "")
      .replace(/[\s,;:\-]+$/, "")
      .trim();

    const subject = guessSubject(title);
    if (subject) {
      const rule = SUBJECT_WORDS.find(function (s) { return s.id === subject; });
      const stripped = title.replace(rule.strip, "").trim();
      if (stripped) title = stripped;
    }
    if (title) title = title.charAt(0).toUpperCase() + title.slice(1);

    return {
      title: title,
      subject: subject,
      due: due,
      time: time,                // "19:00" or null
      said: said.join(", "),     // the date and time words we understood
    };
  }

  window.QuickAdd = { read: read, guessSubject: guessSubject };
})();
