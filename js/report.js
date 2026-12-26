/*
  report.js — the weekly report: everything you want to finish this week as one
  long list, and crossing a line off should feel good.

  Where the lines come from:
    - homework due this week, and older homework that is still open
    - steps of your long plan that end this week. A step that goes on longer
      gets one line in EVERY week, so you cross off this week's part of it.
    - tests this week, and your goals from the Week screen
    - anything you type at the bottom of the list

  Every line owns one star at the top. Cross the line off (swipe across it, or
  tap it) and a spark flies up and lights that star.
*/

(function () {
  "use strict";

  const UI = window.StudyUI, P = window.Planner;
  const M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const D = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  function short(day) { const x = P.parse(day); return x.getDate() + " " + M[x.getMonth()]; }
  function named(day) { return D[P.weekday(day)] + " " + short(day); }

  // The list for the week that starts on "monday". Answers lines like
  // { key, kind, id, subject, title, meta, late, done }.
  function items(d, monday, today) {
    const sunday = P.addDays(monday, 6);
    const isNow = today >= monday && today <= sunday;
    const saved = d.report[monday] || {}, ticks = saved.ticks || {};
    const list = [];
    function inWeek(day) { return Boolean(day) && day >= monday && day <= sunday; }
    function doneIn(x) { return Boolean(x.done && x.doneAt) && inWeek(P.clock(new Date(x.doneAt)).day); }
    function add(kind, x, sort, title, meta, done, late) {
      list.push({ key: kind + ":" + x.id, kind: kind, id: x.id, subject: x.subject || null, title: title, meta: meta, done: Boolean(done), late: Boolean(late), sort: sort });
    }

    d.homework.forEach(function (h) {
      const old = isNow && !h.done && h.due < monday;
      if (!inWeek(h.due) && !doneIn(h) && !old) return;
      const late = !h.done && h.due < today;
      add("hw", h, h.due, h.title, (late ? "Was due " : "Due ") + named(h.due), h.done, late);
    });
    d.exams.forEach(function (e) {
      if (!e.sample && inWeek(e.date)) add("exam", e, e.date, e.name, "Test, " + named(e.date), ticks["exam:" + e.id] || e.scored);
    });
    d.plan.forEach(function (s) {
      if (s.start <= sunday && s.end > sunday) {
        const mine = ticks["part:" + s.id];
        if (!s.done || mine) add("part", s, sunday, s.name, "This week's part, goes on until " + short(s.end), mine);
        return;
      }
      if (!inWeek(s.end) && !doneIn(s) && !(isNow && !s.done && s.end < monday)) return;
      const late = !s.done && s.end < today;
      add("step", s, s.end, s.name, (late ? "Was planned for " : "Plan, ") + named(s.end), s.done, late);
    });
    // Oldest first. Things without a day go last, in the order you wrote them.
    list.forEach(function (x, i) { x.i = i; });
    list.sort(function (a, b) { return a.sort < b.sort ? -1 : a.sort > b.sort ? 1 : a.i - b.i; });
    (d.goals[monday] || []).forEach(function (g) { add("goal", g, "", g.text, "Goal for the week", g.done); });
    (saved.extra || []).forEach(function (x) { add("own", x, "", x.text, "", x.done); });
    return list;
  }

  function count(list) { return list.filter(function (x) { return x.done; }).length; }

  window.StudyReport = { items: items, count: count };
  if (!UI) return;                       // the tests only need items()

  const esc = UI.esc;
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---------------------------------------------------------------------------
  // Sparks: one see-through canvas over the whole screen. It only runs while
  // something is flying, so it does not use the battery.
  // ---------------------------------------------------------------------------
  let canvas = null, pen = null, sparks = [], comets = [], running = false, before = 0;

  function wake() {
    if (calm) return false;
    if (!canvas) {
      canvas = document.createElement("canvas");
      canvas.className = "sparks";
      canvas.setAttribute("aria-hidden", "true");
      document.body.appendChild(canvas);
      pen = canvas.getContext("2d");
    }
    const r = Math.min(2, window.devicePixelRatio || 1), w = Math.round(window.innerWidth * r), h = Math.round(window.innerHeight * r);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    pen.setTransform(r, 0, 0, r, 0, 0);
    if (!running) { running = true; before = performance.now(); requestAnimationFrame(frame); }
    return true;
  }

  // n sparks from one point. push: how fast they leave, up: how much they rise.
  function burst(x, y, n, push, up) {
    if (!wake()) return;
    for (let i = 0; i < n && sparks.length < 400; i++) {
      const a = Math.random() * Math.PI * 2, v = push * (0.3 + Math.random());
      sparks.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - up * Math.random(), age: 0, life: 260 + Math.random() * 420, size: 0.8 + Math.random() * 1.6 });
    }
  }

  // A spark that flies from the line up to its star, then calls "land".
  function comet(from, to, land) {
    if (!wake()) { land(); return; }
    const bend = (from.x > window.innerWidth / 2 ? -1 : 1) * 70;
    comets.push({ a: from, b: to, c: { x: (from.x + to.x) / 2 + bend, y: Math.max(from.y, to.y) - Math.abs(from.y - to.y) * 0.35 }, age: 0, life: 420 + Math.min(200, Math.abs(from.y - to.y) * 0.25), trail: [], land: land });
  }

  function frame(now) {
    const dt = Math.min(40, now - before);
    before = now;
    pen.clearRect(0, 0, window.innerWidth, window.innerHeight);
    pen.globalCompositeOperation = "lighter";
    pen.lineCap = "round";
    sparks = sparks.filter(function (s) {
      s.age += dt;
      if (s.age >= s.life) return false;
      s.vy += dt * 0.0006;                       // they fall a little, like real ones
      s.vx *= 0.985;
      const x = s.x, y = s.y, left = 1 - s.age / s.life;
      s.x += s.vx * dt; s.y += s.vy * dt;
      pen.strokeStyle = "rgba(255," + Math.round(120 + 115 * left) + "," + Math.round(50 + 130 * left * left) + "," + left.toFixed(2) + ")";
      pen.lineWidth = s.size;
      pen.beginPath(); pen.moveTo(x - s.vx * 14, y - s.vy * 14); pen.lineTo(s.x, s.y); pen.stroke();
      return true;
    });
    const landed = [];
    comets = comets.filter(function (c) {
      c.age += dt;
      const t = Math.min(1, c.age / c.life), e = t * t * (3 - 2 * t), u = 1 - e;
      const x = u * u * c.a.x + 2 * u * e * c.c.x + e * e * c.b.x, y = u * u * c.a.y + 2 * u * e * c.c.y + e * e * c.b.y;
      c.trail.push({ x: x, y: y });
      if (c.trail.length > 14) c.trail.shift();
      for (let i = 1; i < c.trail.length; i++) {
        pen.strokeStyle = "rgba(255,180,84," + (i / c.trail.length * 0.8).toFixed(2) + ")";
        pen.lineWidth = 0.5 + i / c.trail.length * 3;
        pen.beginPath(); pen.moveTo(c.trail[i - 1].x, c.trail[i - 1].y); pen.lineTo(c.trail[i].x, c.trail[i].y); pen.stroke();
      }
      pen.fillStyle = "#FFF1D6";
      pen.beginPath(); pen.arc(x, y, 2.6, 0, 7); pen.fill();
      if (t === 1) { landed.push(c); return false; }
      return true;
    });
    landed.forEach(function (c) { c.land(); });
    if (sparks.length || comets.length) { requestAnimationFrame(frame); return; }
    running = false;
    pen.clearRect(0, 0, window.innerWidth, window.innerHeight);
  }

  // ---------------------------------------------------------------------------
  // Sound, made by the browser itself. The notes climb as the list gets
  // shorter, so the last line of the week plays the highest one.
  // ---------------------------------------------------------------------------
  const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];      // five-note scale, two octaves
  let audio = null;

  function soundOn() { return UI.data().prefs.reportSound; }
  // Phones only allow sound after a touch, so this runs on every touch.
  function unlock() {
    if (!soundOn()) return;
    try {
      if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state !== "running") audio.resume().catch(function () {});
    } catch (err) { audio = null; }
  }
  function ready() { return Boolean(audio) && audio.state === "running" && soundOn(); }

  function bell(step, wait, loud) {
    if (!ready()) return;
    const t = audio.currentTime + wait, f = 523.25 * Math.pow(2, step / 12);
    [[1, loud], [2.76, loud * 0.22]].forEach(function (p) {
      const o = audio.createOscillator(), g = audio.createGain();
      o.frequency.value = f * p[0];
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(p[1], t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.8 / p[0]);
      o.connect(g).connect(audio.destination);
      o.start(t); o.stop(t + 0.9);
    });
  }
  // The pen on paper.
  function scratch(ms) {
    if (!ready()) return;
    const n = Math.floor(audio.sampleRate * ms / 1000), buffer = audio.createBuffer(1, n, audio.sampleRate), x = buffer.getChannelData(0);
    for (let i = 0; i < n; i++) x[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * i / n);
    const s = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain(), t = audio.currentTime;
    s.buffer = buffer;
    f.type = "bandpass"; f.Q.value = 1.4;
    f.frequency.setValueAtTime(1400, t); f.frequency.linearRampToValueAtTime(3800, t + ms / 1000);
    g.gain.value = 0.16;
    s.connect(f).connect(g).connect(audio.destination);
    s.start();
  }

  // ---------------------------------------------------------------------------
  // The line through the words. --p goes from 0 (nothing) to 1 (crossed off).
  // ---------------------------------------------------------------------------
  function setInk(ink, p) { ink.style.setProperty("--p", p.toFixed(4)); ink.p = p; }
  function inkAt(ink) { return ink.p === undefined ? Number(ink.style.getPropertyValue("--p")) || 0 : ink.p; }

  // Where the end of the line is on the screen, also when the words wrap.
  function tip(ink, p) {
    const rows = Array.from(ink.getClientRects());
    let left = rows.reduce(function (n, r) { return n + r.width; }, 0) * p;
    for (let i = 0; i < rows.length; i++) {
      if (left <= rows[i].width || i === rows.length - 1) return { x: rows[i].left + Math.min(left, rows[i].width), y: rows[i].top + rows[i].height * 0.56 };
      left -= rows[i].width;
    }
    return { x: 0, y: 0 };
  }

  // Runs the line from where it is now to "to". Answers when it gets there.
  function runInk(ink, to, ms) {
    const from = inkAt(ink), turn = ink.turn = (ink.turn || 0) + 1;
    return new Promise(function (done) {
      if (calm || from === to) { setInk(ink, to); done(); return; }
      let start = 0;
      requestAnimationFrame(function step(now) {
        if (ink.turn !== turn) return;             // you changed your mind halfway
        if (!start) start = now;
        const t = Math.min(1, (now - start) / ms), e = 1 - Math.pow(1 - t, 2.2);
        setInk(ink, from + (to - from) * e);
        if (to === 1 && t < 1) { const q = tip(ink, inkAt(ink)); burst(q.x, q.y, 3, 0.12, 0.06); }
        if (t < 1) requestAnimationFrame(step); else done();
      });
    });
  }

  // ---------------------------------------------------------------------------
  // The screen
  // ---------------------------------------------------------------------------
  let picked = null;                     // another week, or null for this one
  let saving = Promise.resolve();        // one save at a time, in order

  // Star i of n: from left to right, with a small repeatable wobble.
  function star(i, n) {
    function r(k) { const x = Math.sin((i + 1) * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); }
    return { x: (i + 0.5 + (r(1) - 0.5) * 0.6) / n * 100, y: 10 + r(2) * 80 };
  }

  function store(item, monday, done) {
    if (item.kind === "hw") return StudyData.setHomeworkDone(item.id, done);
    if (item.kind === "step") return StudyData.updateStep(item.id, { done: done, doneAt: done ? new Date().toISOString() : null });
    if (item.kind === "goal") return StudyData.getPlanner().then(function (x) {
      return StudyData.saveGoals(monday, (x.goals[monday] || []).map(function (g) { return g.id === item.id ? Object.assign({}, g, { done: done }) : g; }));
    });
    if (item.kind === "own") return StudyData.setReportLineDone(monday, item.id, done);
    return StudyData.setReportTick(monday, item.key, done);
  }

  function rowHtml(x) {
    const s = x.subject ? UI.subject(x.subject) : null;
    const meta = (s ? '<span class="dot"></span>' + esc(s.name) + " " : "") + (x.meta ? '<span class="' + (x.late ? "is-late" : "") + '">' + esc(x.meta) + "</span>" : "");
    return '<li class="line' + (x.done ? " is-done" : "") + '" style="--c:' + (s ? s.colour : "var(--ember)") + '" data-key="' + esc(x.key) + '">' +
      '<button type="button" class="line-tap" role="checkbox" aria-checked="' + x.done + '">' +
        '<span class="check-coin"><span class="check-front"></span><span class="check-back">' + UI.tickSvg + "</span></span>" +
        '<span class="line-text"><span class="ink" style="--p:' + (x.done ? 1 : 0) + '">' + esc(x.title) + "</span>" + (meta ? '<span class="line-meta">' + meta + "</span>" : "") + "</span>" +
      "</button>" +
      (x.kind === "own" ? '<button type="button" class="x-btn" data-drop="' + esc(x.id) + '" aria-label="Remove: ' + esc(x.title) + '">\u00D7</button>' : "") + "</li>";
  }

  UI.screens.report = function () {
    const d = UI.data(), app = UI.app, today = P.clock(new Date()).day, thisMonday = P.mondayOf(today);
    const monday = picked || thisMonday, next = P.addDays(monday, 7);
    const list = items(d, monday, today), n = list.length;
    const nextCount = n ? 0 : items(d, next, today).length;

    app.innerHTML =
      '<div class="view report">' +
        '<header class="view-head week-head"><div><h1 class="view-title">Weekly report</h1><p class="view-sub">' + short(monday) + " to " + short(P.addDays(monday, 6)) + (monday === thisMonday ? ", this week" : "") + '</p></div>' +
          '<div class="week-nav"><button type="button" id="rPrev" aria-label="Week before">\u2190</button>' + (monday === thisMonday ? "" : '<button type="button" id="rNow">This week</button>') + '<button type="button" id="rNext" aria-label="Week after">\u2192</button></div></header>' +
        (n
          ? '<div class="tally" id="tally"><p class="tally-text" role="status"><b id="tallyNum"></b><span id="tallyOf"></span></p>' +
              '<div class="tally-sky" aria-hidden="true"><svg viewBox="0 0 100 100" preserveAspectRatio="none"><polyline pathLength="1" points="' + list.map(function (x, i) { const s = star(i, n); return s.x.toFixed(1) + "," + s.y.toFixed(1); }).join(" ") + '"/></svg>' +
                list.map(function (x, i) { const s = star(i, n); return '<i class="' + (x.done ? "is-lit" : "") + '" style="left:' + s.x.toFixed(1) + "%;top:" + s.y.toFixed(1) + '%"></i>'; }).join("") + "</div></div>" +
            (count(list) ? "" : '<p class="note">Swipe across a line to cross it off, or tap it.</p>') +
            '<ul class="lines">' + list.map(rowHtml).join("") + "</ul>"
          : '<div class="empty"><p class="empty-lead">Nothing on this list yet.</p><p>Homework, tests and plan steps for the week show up here by themselves. You can also write your own below.</p>' +
              (nextCount ? '<button type="button" class="btn quiet" id="rPeek">Next week has ' + UI.plural(nextCount, "thing") + "</button>" : "") + "</div>") +
        '<form class="inline-form" id="lineForm"><label class="visually-hidden" for="lineText">Add to the list</label><input id="lineText" autocomplete="off" maxlength="120" enterkeyhint="done" placeholder="Anything else to finish this week"><button class="mini-btn is-main" type="submit">Add</button></form>' +
        '<div class="report-foot"><p class="note">Changed your mind? Tap a line again to undo it.</p>' +
          '<button type="button" class="text-btn" id="rSound" aria-pressed="' + d.prefs.reportSound + '">Sound is ' + (d.prefs.reportSound ? "on" : "off") + "</button></div>" +
      "</div>";

    function on(id, fn) { const el = document.getElementById(id); if (el) el.addEventListener("click", fn); }
    function go(to, focus) {
      picked = to === thisMonday ? null : to;
      UI.redraw();
      window.scrollTo(0, 0);
      const el = document.getElementById(focus);
      if (el) el.focus({ preventScroll: true });
    }
    on("rPrev", function () { go(P.addDays(monday, -7), "rPrev"); });
    on("rNext", function () { go(next, "rNext"); });
    on("rNow", function () { go(thisMonday, "rNext"); });
    on("rPeek", function () { go(next, "rNext"); });
    on("rSound", function () { StudyData.savePrefs({ reportSound: !d.prefs.reportSound }).then(UI.reload).then(function () { document.getElementById("rSound").focus({ preventScroll: true }); }); });

    document.getElementById("lineForm").addEventListener("submit", function (e) {
      e.preventDefault();
      const box = document.getElementById("lineText"), words = box.value.trim();
      if (!words) return;
      box.value = "";
      saving = saving.then(function () { return StudyData.addReportLine(monday, words); }).then(UI.reload).then(function () {
        const again = document.getElementById("lineText");
        if (again) again.focus();
      });
    });
    app.querySelectorAll("[data-drop]").forEach(function (b) {
      b.addEventListener("click", function () { saving = saving.then(function () { return StudyData.deleteReportLine(monday, b.dataset.drop); }).then(UI.reload); });
    });

    if (!n) return;
    const tally = document.getElementById("tally"), stars = tally.querySelectorAll("i");
    function tell() {
      const k = count(list);
      document.getElementById("tallyNum").textContent = k;
      document.getElementById("tallyOf").textContent = k === n ? "All crossed off" : "of " + n + " crossed off";
      tally.classList.toggle("is-full", k === n);
    }
    tell();

    // The spark has arrived: light the star, count it, ring the bell.
    function land(i) {
      if (!list[i].done || !document.contains(tally)) return;
      stars[i].classList.add("is-lit");
      const r = stars[i].getBoundingClientRect(), k = count(list);
      burst(r.left + r.width / 2, r.top + r.height / 2, 10, 0.09, 0.02);
      tell();
      // The last star may still be in the air, so count stars, not lines.
      if (tally.querySelectorAll("i.is-lit").length < n) { bell(SCALE[Math.min(9, Math.floor(k / n * 10))], 0, 0.2); return; }
      [0, 4, 7, 12, 16, 24].forEach(function (s, j) { bell(s, j * 0.09, 0.2); });
      stars.forEach(function (el, j) {
        setTimeout(function () {
          if (!document.contains(el)) return;
          const q = el.getBoundingClientRect();
          burst(q.left + q.width / 2, q.top + q.height / 2, Math.max(4, Math.round(90 / n)), 0.16, 0.05);
        }, 120 + 700 * j / n);
      });
      if (navigator.vibrate) navigator.vibrate([15, 60, 15, 60, 30]);
    }

    function cross(row, i, speed) {
      const item = list[i], ink = row.querySelector(".ink"), done = !item.done;
      item.done = done;
      row.querySelector(".line-tap").setAttribute("aria-checked", String(done));
      saving = saving.then(function () { return store(item, monday, done); }).then(UI.refresh);
      if (!done) {
        row.classList.remove("is-done", "is-hit");
        stars[i].classList.remove("is-lit");
        tell();
        runInk(ink, 0, 180);
        return;
      }
      const width = Array.from(ink.getClientRects()).reduce(function (sum, r) { return sum + r.width; }, 0);
      const ms = speed || Math.min(480, 200 + width * 0.45);
      if (inkAt(ink) < 0.95) scratch(ms);
      runInk(ink, 1, ms).then(function () {
        if (!item.done) return;
        row.classList.add("is-done", "is-hit");
        if (navigator.vibrate) navigator.vibrate(12);
        const a = tip(ink, 1), b = stars[i].getBoundingClientRect();
        burst(a.x, a.y, 16, 0.2, 0.1);
        comet(a, { x: b.left + b.width / 2, y: b.top + b.height / 2 }, function () { land(i); });
      });
    }

    app.querySelectorAll(".line").forEach(function (row, i) {
      const btn = row.querySelector(".line-tap"), ink = row.querySelector(".ink");
      let from = null, dragging = false, swallow = false;
      row.addEventListener("animationend", function () { row.classList.remove("is-hit"); });

      btn.addEventListener("pointerdown", function (e) {
        unlock();
        swallow = false;
        // The very edge of an iPhone screen belongs to its own "back" swipe.
        from = list[i].done || e.button || e.clientX < 20 ? null : { x: e.clientX, y: e.clientY };
        dragging = false;
      });
      btn.addEventListener("pointermove", function (e) {
        if (!from) return;
        const dx = e.clientX - from.x, dy = e.clientY - from.y;
        if (!dragging) {
          if (Math.abs(dy) > 12 && Math.abs(dy) > dx) { from = null; return; }     // you are scrolling
          if (dx < 10 || dx < Math.abs(dy) * 1.3) return;
          dragging = swallow = true;
          ink.turn = (ink.turn || 0) + 1;
          try { btn.setPointerCapture(e.pointerId); } catch (err) { /* the finger is already up */ }
        }
        const p = Math.max(0, Math.min(1, (dx - 10) / (row.offsetWidth * 0.5)));
        if (p > inkAt(ink)) { const q = tip(ink, p); burst(q.x, q.y, 3, 0.12, 0.06); }
        setInk(ink, p);
        if (p === 1) { from = null; dragging = false; cross(row, i, 1); }
      });
      function letGo(e) {
        unlock();
        if (dragging) {
          if (e.type === "pointerup" && inkAt(ink) > 0.45) cross(row, i, 160);
          else runInk(ink, 0, 200);
        }
        from = null; dragging = false;
      }
      btn.addEventListener("pointerup", letGo);
      btn.addEventListener("pointercancel", letGo);
      btn.addEventListener("click", function (e) {
        // A swipe ends in a click too. Do not let it undo the line at once.
        if (swallow && e.detail) { swallow = false; return; }
        unlock();
        cross(row, i);
      });
    });
  };

  // The row on Today that opens this screen.
  UI.reportRowHtml = function () {
    const today = P.clock(new Date()).day, list = items(UI.data(), P.mondayOf(today), today);
    return '<a class="note-row" href="#report"><span><b>Weekly report</b> ' + (list.length ? count(list) + " of " + list.length + " crossed off" : "Write this week's list") + '</span><span class="note-go">Open</span></a>';
  };
})();
