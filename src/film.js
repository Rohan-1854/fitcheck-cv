// The opening film: one continuous camera move around a resume, scrubbed by scroll.
// Plain CSS 3D (no WebGL), so the text stays sharp and there is nothing heavy to download.
import { scoreResume } from './engine/scorer.js';
import { SAMPLE_RESUME, SAMPLE_JD } from './samples.js';

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a, b, p) => a + (b - a) * p;
const ease = (x) => { const p = clamp(x); return p * p * p * (p * (p * 6 - 15) + 10); };
const ramp = (x, a, b) => ease((x - a) / (b - a));

// Shots: x and y are fractions of the screen, z is a dolly in px, r* are degrees, k is lens scale.
const WIDE = [
  { x: 0.23, y: 0.12, z: 0, rx: 16, ry: -26, rz: 7, k: 1 },
  { x: 0.2, y: 0.3, z: 330, rx: 44, ry: -6, rz: -17, k: 1 },
  { x: 0.23, y: 0.06, z: 170, rx: 10, ry: 27, rz: -3, k: 1 },
  { x: 0.15, y: 0.03, z: -120, rx: 5, ry: 20, rz: 0, k: 1 },
  { x: 0.23, y: 0.07, z: 0, rx: 4, ry: -14, rz: -4, k: 1 },
];
const TALL = [
  { x: 0.04, y: 0.4, z: 0, rx: 18, ry: -20, rz: 6, k: 1 },
  { x: 0, y: 0.42, z: 170, rx: 44, ry: -4, rz: -14, k: 1 },
  { x: 0, y: 0.3, z: 40, rx: 10, ry: 20, rz: -3, k: 1.1 },
  { x: -0.1, y: 0.2, z: -60, rx: 5, ry: 18, rz: 0, k: 0.98 },
  { x: 0.02, y: 0.3, z: 0, rx: 4, ry: -12, rz: -4, k: 0.95 },
];
const PICKS = ['React', 'REST APIs', 'PostgreSQL', 'Docker', 'AWS'];
const FORM = { x: -420, y: -330, z: 180, ry: -26, row: 118, top: 150 };

function sheetHtml() {
  const html = esc(SAMPLE_RESUME), at = Math.max(0, html.indexOf('EXPERIENCE'));
  const head = html.slice(0, at);
  let rest = html.slice(at);
  for (const word of PICKS) rest = rest.replace(new RegExp(`\\b${word}\\b`), `<mark data-hit="${word}">${word}</mark>`);
  return (head + rest).split('\n').map((l, i) => {
    if (!l) return '';
    const cls = i === 0 ? 'name' : /^[A-Z]{4,}$/.test(l) ? 'sec' : l.startsWith('- ') ? 'li' : '';
    return `<p class="${cls}">${l.replace(/^- /, '')}</p>`;
  }).join('');
}

export function startFilm() {
  const film = $('#film'), stage = $('.stage', film), world = $('.world', film), sheet = $('.sheet', film);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const result = scoreResume(SAMPLE_RESUME, SAMPLE_JD, {});
  const rows = PICKS.map((name) => result.skills.rows.find((r) => r.name === name)).filter(Boolean);

  $('.sheet-text', film).innerHTML = sheetHtml();
  $('.form', film).insertAdjacentHTML('beforeend', rows.map((r, i) => `<div class="form-row" style="top:${FORM.top + i * FORM.row}px"><span>${esc(r.credLabel)}</span><i><b></b></i></div>`).join(''));
  $('.chips3d', film).innerHTML = rows.map((r) => `<div class="chip3d">${esc(r.name)}</div>`).join('');

  // Dust at different depths: only the camera moves, so parallax is free.
  $('.motes', film).innerHTML = Array.from({ length: 26 }, (_, i) => {
    const r = (k) => ((Math.sin(i * 91.7 + k * 47.3) * 43758.5) % 1 + 1) % 1;
    return `<i style="width:${6 + r(1) * 14}px;opacity:${0.3 + r(2) * 0.6};transform:translate3d(${(r(3) - 0.62) * 2600}px,${(r(4) - 0.5) * 1700}px,${r(5) * 900 - 350}px)"></i>`;
  }).join('');
  for (const el of film.querySelectorAll('.beat h1, .beat h2')) el.innerHTML = el.textContent.split(' ').map((w) => `<span>${esc(w)}</span>`).join(' ');

  const chips = [...film.querySelectorAll('.chip3d')], bars = [...film.querySelectorAll('.form-row b')];
  const marks = rows.map((r) => $(`[data-hit="${r.name}"]`, film));
  const beats = [...film.querySelectorAll('.beat')], ticks = [...film.querySelectorAll('.ticks i')];
  const words = beats.map((el) => [...el.querySelectorAll('h1 span, h2 span')]), mattes = [...film.querySelectorAll('.bar-top, .bar-bottom')];
  const night = $('.night-sky', film), pool = $('.pool', film), dims = [...film.querySelectorAll('.extra .dim')], unread = $('.main-dim', film);
  const beam = $('.beam', film), form = $('.form', film), disc = $('.disc', film), discNum = $('.disc b', film), note = $('.fixnote', film);
  form.style.transform = `translate3d(${FORM.x}px,${FORM.y}px,${FORM.z}px) rotateY(${FORM.ry}deg)`;

  let W = 0, H = 0, S = 0.5, shots = WIDE, spots = [];
  function measure() {
    W = stage.clientWidth; H = stage.clientHeight;
    shots = W <= 760 ? TALL : WIDE;
    S = W <= 760 ? Math.min(W * 0.78 / 900, H * 0.62 / 1200) : Math.min(H * 0.98 / 1200, W * 0.36 / 900);
    spots = marks.map((m) => ({ x: m.offsetLeft - 450, y: m.offsetTop + m.offsetHeight / 2 - 600, h: (m.offsetTop + m.offsetHeight) / 1200 }));
  }

  let cur = 0, intro = 0, px = 0, py = 0, tx = 0, ty = 0, last = 0, raf = 0;
  const target = () => clamp(-film.getBoundingClientRect().top / Math.max(1, film.offsetHeight - H)) * 4;

  function draw() {
    const t = cur, i = Math.min(3, Math.floor(t)), p = ease((t - i - 0.12) / 0.76), a = shots[i], b = shots[i + 1];
    const v = (k) => mix(a[k], b[k], p);
    const open = 1 - ease(intro / 0.75); // opening crane: starts high, far and turned away
    world.style.transform = `translate3d(${v('x') * W}px,${(v('y') + open * 0.5) * H}px,${v('z') - open * 700}px) `
      + `rotateX(${v('rx') + open * 34 - py * 4}deg) rotateY(${v('ry') - open * 40 + px * 7}deg) rotateZ(${v('rz') + open * 12}deg) scale(${S * v('k')})`;

    const dark = ramp(t, 0.3, 0.8) - ramp(t, 3.35, 3.85);
    mattes.forEach((el) => { el.style.transform = `scaleY(${dark})`; });
    night.style.opacity = dark; pool.style.opacity = dark;
    stage.classList.toggle('night', dark > 0.5);

    const opening = clamp((intro - 0.35) / 0.65), scan = clamp((t - 0.55) / 1.05);
    const sweep = t < 0.5 ? opening : scan;
    beam.style.transform = `translate3d(0,${sweep * 1200}px,6px)`;
    beam.style.opacity = sweep > 0 && sweep < 1 ? Math.min(1, sweep * 12, (1 - sweep) * 12) : 0;
    dims.forEach((d) => { d.style.opacity = dark * 0.86; });
    unread.style.opacity = dark * 0.8;
    unread.style.transform = `translateZ(1px) scaleY(${1 - scan})`;
    marks.forEach((m, n) => m.classList.toggle('on', sweep >= spots[n].h));

    const lift = ramp(t, 1.45, 1.95), fly = clamp((t - 2.25) / 0.6), gone = ramp(t, 3.2, 3.5);
    const ang = (FORM.ry * Math.PI) / 180;
    chips.forEach((c, n) => {
      const f = ease(fly * 1.6 - n * 0.15), from = spots[n], dx = 36, up = lift * (120 + n * 26);
      const X = mix(from.x, FORM.x + dx * Math.cos(ang), f), Y = mix(from.y - lift * (n ? 14 : 90), FORM.y + FORM.top + 34 + n * FORM.row, f);
      const Z = mix(up, FORM.z - dx * Math.sin(ang) + 14, f) + Math.sin(f * Math.PI) * 170;
      c.style.transform = `translate3d(${X}px,${Y}px,${Z}px) translateY(-50%) rotateY(${FORM.ry * f}deg) scale(${mix(0.62 + lift * 0.5, 1.12, f)})`;
      c.style.opacity = ramp(t, 1.4, 1.55) * (1 - gone);
    });
    form.style.opacity = ramp(t, 2.15, 2.5) * (1 - gone);
    bars.forEach((x, n) => { x.style.transform = `scaleX(${rows[n].c * ramp(t, 2.62 + n * 0.05, 2.95 + n * 0.05)})`; });

    const end = ramp(t, 3.45, 3.95);
    disc.style.transform = `translate3d(${shots === TALL ? '-400px,-20px' : '-590px,130px'},170px) rotateY(10deg) scale(${0.4 + end * 0.6})`;
    disc.style.opacity = clamp(end * 3);
    discNum.textContent = Math.round(result.overall * end);
    note.style.transform = `translate3d(20px,${-330 + (1 - end) * 120}px,${120 + end * 90}px) rotateY(8deg)`;
    note.style.opacity = end;

    beats.forEach((el, n) => {
      const d = t - n, o = clamp((0.42 - Math.abs(d)) / 0.2) * (n ? 1 : ease((intro - 0.05) / 0.4));
      el.style.opacity = o;
      el.style.transform = `translate3d(0,${-d * 90 + (n ? 0 : (1 - ease(intro / 0.45)) * 40)}px,0)`;
      // Headlines assemble word by word on the way in.
      words[n].forEach((w, k) => {
        const late = n ? clamp((-d - 0.2 + k * 0.016) / 0.24) : 1 - ease((intro - 0.06 - k * 0.035) / 0.26);
        w.style.transform = `translate3d(0,${late * 70}px,0) rotate(${late * 7}deg)`;
        w.style.opacity = 1 - late;
      });
      el.style.visibility = o > 0.01 ? 'visible' : 'hidden';
    });
    ticks.forEach((k, n) => { k.style.transform = `scaleX(${clamp(t - n + 0.5)})`; });
  }

  function frame(now) {
    const dt = clamp((now - last) / 1000, 0, 0.05); last = now; // a frame's timestamp can predate wake()
    const goal = target(), soft = 1 - Math.exp(-dt * 7); // camera inertia
    cur = Math.abs(goal - cur) < 0.0005 ? goal : mix(cur, goal, soft);
    px = mix(px, tx, soft * 0.6); py = mix(py, ty, soft * 0.6);
    if (intro < 1) intro = goal > 0.3 ? 1 : Math.min(1, intro + dt / 3.6);
    draw();
    const moving = cur !== goal || intro < 1 || Math.abs(px - tx) + Math.abs(py - ty) > 0.002;
    raf = moving ? requestAnimationFrame(frame) : 0;
  }
  const wake = () => { if (!raf && !reduced.matches) { last = performance.now(); raf = requestAnimationFrame(frame); } };

  function setup() {
    document.documentElement.classList.toggle('still', reduced.matches);
    measure();
    if (reduced.matches) {
      cancelAnimationFrame(raf); raf = 0; cur = 0; intro = 1; px = py = 0; draw();
      [...beats, ...words.flat()].forEach((el) => el.removeAttribute('style'));
    } else wake();
  }
  addEventListener('scroll', () => { if (target() < 4 || cur < 4) wake(); }, { passive: true });
  addEventListener('resize', setup);
  reduced.addEventListener('change', setup);
  if (matchMedia('(hover: hover)').matches) stage.addEventListener('pointermove', (e) => { tx = e.clientX / W - 0.5; ty = e.clientY / H - 0.5; wake(); });
  document.fonts?.ready.then(setup);
  setup();
  draw();
  stage.classList.add('ready');
}
