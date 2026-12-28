// Short scan of the visitor's own resume, shown once per resume before its results.
// Everything stays in the page. Click, Escape or Enter skips it.
export function playScan(lines, words) {
  const root = document.createElement('div');
  root.className = 'scan';
  root.setAttribute('aria-hidden', 'true');
  root.innerHTML = '<div class="scan-cam"><div class="sheet scan-sheet"><div class="sheet-text"></div><div class="dim"></div><div class="beam"><div class="fan"></div></div></div></div><div class="bar-top"></div><div class="bar-bottom"></div><p class="scan-count"><b>0</b> <span></span></p><p class="scan-skip">Click to skip</p>';
  const text = root.querySelector('.sheet-text');
  const escaped = words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).sort((a, b) => b.length - a.length);
  const find = escaped.length ? new RegExp(`(?<![\\w])(${escaped.join('|')})(?![\\w])`, 'gi') : /\d[\d,.]*%?/g;
  lines.slice(0, 48).forEach((l, i) => {
    const p = document.createElement('p');
    p.className = i === 0 ? 'name' : l.isHeading ? 'sec' : l.isBullet ? 'li' : '';
    let at = 0;
    for (const m of l.text.matchAll(find)) { // text nodes only, so resume text is never parsed as HTML
      const mark = document.createElement('mark');
      mark.textContent = m[0];
      p.append(l.text.slice(at, m.index), mark);
      at = m.index + m[0].length;
    }
    p.append(l.text.slice(at));
    text.append(p);
  });
  document.body.append(root);

  const T = 2300, H = 1200, scale = Math.min(innerHeight * 1.05 / H, innerWidth * 0.86 / 900);
  const cam = root.querySelector('.scan-cam'), beam = root.querySelector('.beam'), dim = root.querySelector('.dim');
  const marks = [...root.querySelectorAll('mark')].filter((m) => m.offsetTop < H - 30);
  const num = root.querySelector('.scan-count b');
  root.querySelector('.scan-count span').textContent = words.length ? 'skill mentions found' : 'numbers found';
  const shot = (y, z, rx, ry, rz) => ({ transform: `translate3d(0,${y * innerHeight}px,${z}px) rotateX(${rx}deg) rotateY(${ry}deg) rotateZ(${rz}deg) scale(${scale})` });
  const curve = 'cubic-bezier(.45,.05,.25,1)';
  root.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, fill: 'both' });
  cam.animate([shot(0.5, -500, 58, -18, -22), { ...shot(0.24, 260, 40, -8, -12), offset: 0.4 }, { ...shot(-0.1, 120, 14, 12, 3), offset: 0.82 }, shot(0, -40, 0, 0, 0)], { duration: T, easing: curve, fill: 'both' });
  const sweep = { duration: T * 0.72, delay: T * 0.12, easing: 'cubic-bezier(.4,0,.5,1)', fill: 'both' };
  beam.animate([{ transform: 'translateY(0)', opacity: 1 }, { transform: `translateY(${H}px)`, opacity: 1 }], sweep);
  dim.animate([{ transform: 'translateZ(1px) scaleY(1)' }, { transform: 'translateZ(1px) scaleY(0)' }], sweep);

  return new Promise((resolve) => {
    let over = false, raf = 0;
    const tick = () => {
      const y = new DOMMatrix(getComputedStyle(beam).transform).m42;
      let n = 0;
      for (const m of marks) { const on = y >= m.offsetTop; m.classList.toggle('on', on); n += on; }
      num.textContent = n;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const end = () => {
      if (over) return;
      over = true;
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      removeEventListener('keydown', key, true);
      root.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, fill: 'both' });
      setTimeout(() => root.remove(), 260);
      resolve();
    };
    const key = (e) => { if (['Escape', 'Enter', ' '].includes(e.key)) { e.preventDefault(); end(); } };
    const timer = setTimeout(end, T + 150); // a plain timer, so results always appear
    root.addEventListener('click', end);
    addEventListener('keydown', key, true);
  });
}
