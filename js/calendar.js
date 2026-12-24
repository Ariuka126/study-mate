/*
  calendar.js — turns homework and tests into a calendar file (.ics).

  WHY: a web app cannot ring when it is closed. Your phone's Calendar can.
  So Study Mate writes a small file, you open it, and Calendar rings for you.

  The file is plain text in the "iCalendar" format, which iPhone Calendar,
  Google Calendar and Outlook all understand.

  Times have no time zone written next to them. That means "18:40 wherever
  my phone is", which is what you want for homework.
*/

(function () {
  "use strict";

  const P = window.Planner;
  const EVENING = "18:40";                 // when homework and test alerts ring
  const DAYS = ["MO", "TU", "WE", "TH", "FR"];

  function stamp(day, hhmm) { return day.replace(/-/g, "") + "T" + hhmm.replace(":", "") + "00"; }
  // Commas, semicolons, backslashes and new lines need a \ in this format.
  function text(s) { return String(s).replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/([,;])/g, "\\$1"); }

  // Lines may be at most 75 bytes. Longer ones continue on the next line
  // after a space. Cyrillic letters are 2 bytes each, so count bytes.
  function fold(line) {
    let out = "", size = 0;
    Array.from(line).forEach(function (ch) {
      const code = ch.codePointAt(0);
      const bytes = code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
      if (size + bytes > 74) { out += "\r\n "; size = 1; }
      out += ch; size += bytes;
    });
    return out;
  }

  function event(e, madeAt) {
    const end = P.toHHMM(P.toMin(e.time) + 10);
    const endDay = P.toMin(e.time) + 10 >= 1440 ? P.addDays(e.day, 1) : e.day;
    const lines = [
      "BEGIN:VEVENT", "UID:" + e.id + "@study-mate", "DTSTAMP:" + madeAt,
      "DTSTART:" + stamp(e.day, e.time), "DTEND:" + stamp(endDay, end), "SUMMARY:" + text(e.title),
    ];
    if (e.repeat) lines.push("RRULE:" + e.repeat);
    lines.push("BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + text(e.title), "TRIGGER:PT0S", "END:VALARM", "END:VEVENT");
    return lines;
  }

  function file(events, now) {
    const madeAt = now.toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
    let lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Study Mate//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH"];
    events.forEach(function (e) { lines = lines.concat(event(e, madeAt)); });
    lines.push("END:VCALENDAR");
    return lines.map(fold).join("\r\n") + "\r\n";
  }

  // Alerts for homework, tests and deadlines that are still in the future.
  // names: { phys: "Physics", ... }
  function dated(d, names, now) {
    const today = P.iso(now);
    const time = P.toHHMM(now.getHours() * 60 + now.getMinutes());
    function future(e) { return e.day > today || (e.day === today && e.time > time); }
    const list = [];
    d.homework.forEach(function (h) {
      if (h.done) return;
      const name = names[h.subject] ? names[h.subject] + ": " : "";
      const e = { id: "hw-" + h.id, day: P.addDays(h.due, -1), time: EVENING, title: name + h.title + " (due tomorrow)" };
      if (h.reminder) {
        const p = h.reminder.split("T");
        e.day = p[0]; e.time = p[1].slice(0, 5); e.title = name + h.title + " (due " + h.due + ")";
      }
      if (future(e)) list.push(e);
    });
    d.exams.concat(d.deadlines).forEach(function (x) {
      if (x.sample) return;                  // never ring for a guessed date
      [7, 3, 1].forEach(function (n) {
        const e = { id: "date-" + x.id + "-" + n, day: P.addDays(x.date, -n), time: EVENING,
          title: x.name + (n === 1 ? " is tomorrow" : " in " + n + " days") };
        if (future(e)) list.push(e);
      });
    });
    return list;
  }

  // Only what changed since last time, so Calendar does not fill with doubles.
  // sent: { "hw-abc": "2027-01-12T18:40 title" }
  function unsent(events, sent) { return events.filter(function (e) { return sent[e.id] !== mark(e); }); }
  function mark(e) { return e.day + "T" + e.time + " " + e.title; }

  // The daily routine, repeating every week until the end of the school year.
  function routine(d, now) {
    let start = P.addDays(P.iso(now), 1);
    while (P.weekday(start) > 4 || P.onBreak(start, d.prefs)) start = P.addDays(start, 1);
    const y = Number(start.slice(0, 4)) + (start.slice(5) > "06-15" ? 1 : 0);
    const until = y + "0615T235959";
    const weekly = "FREQ=WEEKLY;UNTIL=" + until + ";BYDAY=" + DAYS.join(",");
    const wind = P.bedMinutes(d.prefs) - 30;
    return [
      { id: "routine-check", day: start, time: "16:35", repeat: weekly, title: "Any homework today? Mongolian subjects first" },
      { id: "routine-bed", day: wind >= 1440 ? P.addDays(start, 1) : start, time: P.toHHMM(wind), repeat: "FREQ=DAILY;UNTIL=" + until, title: "Pack your bag, phone away. Bed in 30 minutes" },
    ];
  }

  window.StudyCalendar = { file: file, dated: dated, unsent: unsent, mark: mark, routine: routine };
})();
