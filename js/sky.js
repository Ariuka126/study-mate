/*
  sky.js — draws the picture at the top of Today: the steppe outside
  Ulaanbaatar, with your ger on it.

  It is not just decoration. It shows three things:
    - the real time: the sun and moon move, and the sky changes colour
    - your work: the ger's door glows until you say good night
    - your habits: every habit you keep lights one star for 30 days
*/

(function () {
  "use strict";

  // Sky colours through the day: [hours from sunset or sunrise, top, bottom].
  const NIGHT = ["#0A1222", "#16243C"], DUSK = ["#1B2A4A", "#C8643C"], DAY = ["#1B527D", "#4A7E9E"];

  function mix(a, b, t) {
    let out = "#";
    for (let i = 1; i < 7; i += 2) {
      const x = parseInt(a.substr(i, 2), 16), y = parseInt(b.substr(i, 2), 16);
      out += Math.round(x + (y - x) * t).toString(16).padStart(2, "0");
    }
    return out;
  }
  function blend(a, b, t) { t = Math.max(0, Math.min(1, t)); return [mix(a[0], b[0], t), mix(a[1], b[1], t)]; }

  // Sunrise and sunset in Ulaanbaatar, near enough for a picture.
  function sun(date) {
    const start = new Date(date.getFullYear(), 0, 1);
    const n = (date - start) / 86400000;
    const swing = Math.cos(((n + 10) / 365) * 2 * Math.PI) * 113;     // longest in June
    return { rise: 405 + swing, set: 1135 - swing };
  }

  function colours(min, s) {
    const m = min % 1440;
    const edge = 45;                       // dawn and dusk last about 45 minutes each side
    if (m < s.rise - edge || m > s.set + edge) return NIGHT;
    if (m < s.rise) return blend(NIGHT, DUSK, (m - s.rise + edge) / edge);
    if (m < s.rise + edge) return blend(DUSK, DAY, (m - s.rise) / edge);
    if (m < s.set - edge) return DAY;
    if (m < s.set) return blend(DAY, DUSK, (m - s.set + edge) / edge);
    return blend(DUSK, NIGHT, (m - s.set) / edge);
  }

  // The same star is always in the same place (a tiny repeatable "random").
  function spot(i) {
    function r(k) { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); }
    return { x: 700 + r(1) * 480, y: 14 + Math.pow(r(2), 1.3) * 215, r: 1.6 + r(3) * 1.6 };
  }

  // min: minutes since midnight (may be over 1440), stars: how many to light,
  // glow: is somebody still up?
  function draw(date, min, stars, glow) {
    const s = sun(date);
    const c = colours(min, s);
    const m = min % 1440;
    const isDay = m > s.rise && m < s.set;
    const nightLength = 1440 - s.set + s.rise;
    const t = isDay ? (m - s.rise) / (s.set - s.rise) : ((m - s.set + 1440) % 1440) / nightLength;
    const x = 740 + t * 400, y = 225 - Math.sin(t * Math.PI) * 165;
    const dark = c === NIGHT ? 1 : isDay ? 0 : 0.6;

    let sky = "";
    for (let i = 0; i < Math.min(stars, 120); i++) {
      const p = spot(i + 1);
      sky += '<circle cx="' + p.x.toFixed(0) + '" cy="' + p.y.toFixed(0) + '" r="' + p.r.toFixed(1) + '"/>';
    }
    const hill = [mix(c[1], "#3B5478", 0.45), mix(c[1], "#24364F", 0.7), mix(c[1], "#16233A", 0.88)];
    return (
      '<svg class="sky" viewBox="0 0 1200 420" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">' +
        '<defs><linearGradient id="skyG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + c[0] + '"/><stop offset=".8" stop-color="' + c[1] + '"/></linearGradient>' +
        '<radialGradient id="doorG"><stop offset="0" stop-color="#FFB454" stop-opacity=".55"/><stop offset="1" stop-color="#FFB454" stop-opacity="0"/></radialGradient></defs>' +
        '<rect width="1200" height="420" fill="url(#skyG)"/>' +
        '<g fill="#F5EBD8" opacity="' + dark + '">' + sky + "</g>" +
        (isDay
          ? '<circle cx="' + x.toFixed(0) + '" cy="' + y.toFixed(0) + '" r="26" fill="#FFE2A8"/>'
          : '<path transform="translate(' + x.toFixed(0) + " " + y.toFixed(0) + ')" d="M6 -22A22 22 0 1 0 22 8A17 17 0 0 1 6 -22Z" fill="#F5EBD8"/>') +
        '<path d="M0 300C140 250 230 285 340 262S560 218 690 262 900 290 1010 246 1140 250 1200 236V420H0Z" fill="' + hill[0] + '"/>' +
        '<path d="M0 340C190 300 330 338 520 320S880 296 1200 330V420H0Z" fill="' + hill[1] + '"/>' +
        '<path d="M0 384C260 352 560 372 800 358S1080 364 1200 372V420H0Z" fill="' + hill[2] + '"/>' +
        (glow ? '<circle cx="1000" cy="346" r="90" fill="url(#doorG)"/>' : "") +
        // The ger: wall, roof, crown, door, and smoke while somebody is up.
        '<path d="M940 366V332C960 312 984 302 1000 300C1016 302 1040 312 1060 332V366Z" fill="#E9DFCB"/>' +
        '<path d="M934 334C956 312 982 299 1000 298C1018 299 1044 312 1066 334C1030 327 970 327 934 334Z" fill="#CFC2A8"/>' +
        '<path d="M940 344H1060M940 356H1060" stroke="#A8997C" stroke-width="2"/>' +
        '<rect x="988" y="338" width="24" height="28" fill="' + (glow ? "#FFB454" : "#7A3B22") + '"/>' +
        '<path d="M996 298V286H1004V298Z" fill="#5B4A3A"/>' +
        (glow ? '<path class="smoke" d="M1000 284C992 270 1010 262 1002 246S1014 226 1006 210" fill="none" stroke="#F5EBD8" stroke-opacity=".35" stroke-width="4" stroke-linecap="round"/>' : "") +
      "</svg>"
    );
  }

  // The colour at the very top, so the page can continue the sky.
  function top(date, min) { return colours(min, sun(date))[0]; }

  window.StudySky = { draw: draw, top: top };
})();
