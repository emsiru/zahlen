// Movement that CSS can't start by itself. Everything here is skipped when the phone is set to reduce motion.
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const springs = {}, spring = n => springs[n] ??= getComputedStyle(document.documentElement).getPropertyValue(`--${n}`).trim() || 'ease-out';
export function move(el, frames, ms = 450, { easing = 'soft', ...o } = {}) {
  if (!el?.animate || calm()) return;
  // A spring over more than two steps would leave the iPhone's fast path, and the steps already shape the movement.
  const steps = Math.max(...Object.values(frames).map(f => f.length)), e = !/^(soft|lively)$/.test(easing) ? easing : steps > 2 ? 'ease-in-out' : spring(easing);
  try { return el.animate(frames, { duration: ms, easing: e, ...o }); } catch { return el.animate(frames, { duration: ms, easing: 'ease-out', ...o }); }
}
export const shake = el => move(el, { translate: ['0', '-.5rem', '.4rem', '-.25rem', '0'] }, 380, { easing: 'ease-in-out' });

/* Figures roll to their new value, digit by digit. The text stays right throughout, for screen readers. */
export function roll(el, from) {
  const to = el.textContent;
  if (from === to || el.children.length || calm()) return;
  const old = from.padStart(to.length).slice(-to.length), num = s => Number(s.replace(/[^\d.]/g, '')), up = num(to) >= num(from);
  el.innerHTML = [...to].map((ch, i) => /\d/.test(ch) && ch !== old[i] ? `<span class="roll"><i data-old="${/\d/.test(old[i]) ? old[i] : ''}">${ch}</i></span>` : ch).join('');
  const all = [...el.querySelectorAll('i')]; el.classList.toggle('down', !up);
  const done = all.map((i, n) => move(i, { translate: [`0 ${up ? 100 : -100}%`, '0 0'] }, 620, { delay: n * 28, fill: 'backwards' })?.finished);
  Promise.all(done).then(() => { if (el.isConnected && el.querySelector('.roll')) el.textContent = to; }, () => {});
}
const FIGURES = '#safe, .stat, .trio dd, .hero dd, .donut b, .tiles b, .step b';

/* Remembers how a screen looks before it's redrawn, then moves everything from there to its new place. */
export function before(root) {
  const cards = new Map(), marks = new Map(), nums = [...root.querySelectorAll(FIGURES)].map(e => e.textContent), short = isShort(root);
  if (short) for (const [key, card] of listed(root)) cards.set(key, new Map([...card.querySelectorAll('.row[data-id]')].map(r => [r.dataset.act + r.dataset.id, r.offsetTop])));
  for (const [key, el] of marked(root)) marks.set(key, on(el));
  return { cards, marks, nums, short, spots: new Map(short ? blocks(root).map(([key, e]) => [key, e.offsetTop]) : []), segs: [...root.querySelectorAll('.seg')].map(thumb), level: level(root) };
}
export function after(root, was) {
  if (calm()) return;
  const figs = [...root.querySelectorAll(FIGURES)]; if (figs.length === was.nums.length) figs.forEach((e, i) => roll(e, was.nums[i]));
  if (was.short && isShort(root)) { // longer lists change at once, to stay quick
    // Only positions move, never sizes: the phone's graphics chip can do that by itself. All measuring is done before anything starts.
    const at = root === document.querySelector('dialog') ? root.scrollTop : scrollY, seen = e => e.offsetTop < at + innerHeight + 200 && e.offsetTop + e.offsetHeight > at - 200;
    const shifts = blocks(root).filter(([, e]) => seen(e)).map(([key, e]) => [e, was.spots.has(key) ? was.spots.get(key) - e.offsetTop : null]);
    const rows = listed(root).filter(([key, card]) => was.cards.has(key) && seen(card)).flatMap(([key, card]) => [...card.querySelectorAll('.row[data-id]')].map(r => [r, was.cards.get(key).get(r.dataset.act + r.dataset.id), r.offsetTop]));
    for (const [e, d] of shifts) if (d === null) { if (was.spots.size) move(e, { opacity: [0, 1], scale: [.97, 1] }); } else if (d) move(e, { translate: [`0 ${d}px`, '0 0'] });
    for (const [r, y, now] of rows) {
      if (y === undefined) move(r, { opacity: [0, 1], scale: [.94, 1] }); else if (y !== now) move(r, { translate: [`0 ${y - now}px`, '0 0'] });
    }
  }
  for (const [key, el] of marked(root)) {
    const old = was.marks.get(key); if (old === undefined || old === on(el)) continue;
    const knob = el.querySelector('.switch');
    if (knob) { const x = ['translateX(0)', 'translateX(1.2rem)']; move(knob, { transform: old ? x.reverse() : x }, 450, { easing: 'lively', pseudoElement: '::before' }); move(knob, { opacity: [.55, 1] }, 250); }
    else if (!el.closest('.seg')) { move(el, { scale: [.88, 1] }, 500, { easing: 'lively' }); if (on(el)) ink(el.querySelector('.check .ic path, .ic path')); }
  }
  [...root.querySelectorAll('.seg')].forEach((s, i) => { const x = was.segs[i], now = thumb(s); if (x !== undefined && x !== now) move(s.querySelector('[aria-pressed=true]'), { translate: [`${x - now}px 0`, '0 0'] }, 450, { pseudoElement: '::before' }); });
  const liquid = root.querySelector('.liquid'), now = level(root); if (liquid && was.level !== undefined && was.level !== now) { move(liquid, { translate: [`0 ${100 - was.level}%`, `0 ${100 - now}%`] }, 900); slosh(liquid); }
}
const level = root => { const h = root.querySelector('.liquid')?.parentElement; return h ? parseFloat(h.style.getPropertyValue('--level')) : undefined; };
const isShort = root => root.querySelectorAll('.row').length < 120;
const on = el => (el.getAttribute('aria-checked') || el.getAttribute('aria-pressed')) === 'true';
const thumb = seg => seg.querySelector('[aria-pressed=true]')?.offsetLeft;
const marked = root => [...root.querySelectorAll('[aria-pressed][data-act], [aria-checked][data-act]')].map(e => [e.dataset.act + (e.dataset.id || ''), e]);
// Lists are told apart by the heading above them, or by their order.
const listed = root => { let n = 0; return [...root.querySelectorAll('.card')].filter(e => e.querySelector('.row')).map(e => [/^H\d$/.test(e.previousElementSibling?.tagName) ? e.previousElementSibling.firstChild.textContent : `#${n++}`, e]); };

// The headings and cards a page is made of, named so each can be found again after a redraw.
function blocks(root) {
  const n = {}, list = root.querySelector('#list'), all = [...root.children].flatMap(e => e === list ? [...list.children] : [e]).filter(e => !/grab|sheet-top/.test(e.className));
  return all.map((e, i) => { const h = /^H\d$/.test(e.tagName) ? e : /^H\d$/.test(all[i - 1]?.tagName) ? all[i - 1] : null, k = `${e.tagName}.${e.className}${h ? h.firstChild.textContent : ''}`; n[k] = (n[k] || 0) + 1; return [`${k}#${n[k]}`, e]; });
}

/* A tick is drawn like a pen stroke */
export const ink = path => move(path, { strokeDasharray: ['30', '30'], strokeDashoffset: ['30', '0'] }, 380, { easing: 'ease-out' });
/* The liquid in the main card rocks, then settles */
export const slosh = liquid => { if (liquid) move(liquid, { translate: ['0 0', '-12rem 0'], scale: ['1 1.9', '1 1.5', '1 .7', '1 1'] }, 2400, { easing: 'cubic-bezier(.2, .6, .3, 1)', pseudoElement: '::before' }); };

/* Light spreads through a control from under the finger, as on iOS glass */
export function glow(e) {
  const el = e.target.closest('.round, .pill, .primary, .secondary, .keys button, .cats button, .tiles button, #new, button.row, .notice, .more, .bar');
  if (!el || el.disabled || calm()) return;
  const r = el.getBoundingClientRect(), i = document.createElement('i'); i.className = 'glow'; i.ariaHidden = 'true';
  i.style.background = `radial-gradient(circle ${Math.max(70, Math.min(r.width, 220))}px at ${e.clientX - r.left}px ${e.clientY - r.top}px, var(--shine), transparent)`;
  el.append(i); move(i, { opacity: [0, 1] }, 160, { easing: 'ease-out' });
  const end = () => { removeEventListener('pointerup', end); removeEventListener('pointercancel', end); const a = move(i, { opacity: [1, 0] }, 420, { easing: 'ease-out', fill: 'forwards' }); a ? a.finished.then(() => i.remove(), () => i.remove()) : i.remove(); };
  addEventListener('pointerup', end); addEventListener('pointercancel', end);
}

/* Hold the tab bar and slide: the lens lifts, follows the finger and stretches with its speed, then drops on a tab. */
export function dragLens(nav, lens, choose) {
  let drag = null, swallow = 0;
  // Everything is measured once as the drag starts. The lens follows at the same speed at 60 or 120 frames a second.
  const step = now => {
    if (!drag?.live) return;
    const { w, wide, tabs } = drag, near = x => tabs.reduce((a, b) => Math.abs(b.mid - x) < Math.abs(a.mid - x) ? b : a).el, frames = Math.min(4, (now - (drag.then ?? now - 16)) / 16.7); drag.then = now;
    const to = Math.max(4, Math.min(wide - w - 4, drag.x - w / 2)), v = calm() ? to - drag.at : (to - drag.at) * (1 - .68 ** frames); drag.at += v;
    const s = calm() ? 0 : Math.min(.28, Math.abs(v) / Math.max(.1, frames) / 45); lens.style.translate = `${drag.at}px`; lens.style.scale = `${1.08 + s} ${1.14 - s * .5}`;
    const b = near(drag.at + w / 2); if (b !== drag.over) { drag.over?.classList.remove('over'); b.classList.add('over'); drag.over = b; }
    requestAnimationFrame(step);
  };
  nav.addEventListener('pointerdown', e => { if (e.isPrimary && e.button === 0) drag = { x0: e.clientX, id: e.pointerId }; });
  nav.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    drag.box ??= nav.getBoundingClientRect(); drag.x = (e.clientX - drag.box.left) * nav.offsetWidth / drag.box.width; // the bar is drawn smaller after scrolling
    if (!drag.live && Math.abs(e.clientX - drag.x0) > 8) { Object.assign(drag, { live: true, at: parseFloat(lens.style.translate) || 0, w: lens.offsetWidth, wide: nav.clientWidth, tabs: [...nav.querySelectorAll('[data-tab]:not([hidden])')].map(el => ({ el, mid: el.offsetLeft + el.offsetWidth / 2 })) }); try { nav.setPointerCapture(e.pointerId); } catch { /* already lifted */ } nav.classList.add('held'); lens.classList.remove('go'); requestAnimationFrame(step); }
  });
  const drop = pick => () => {
    const d = drag; drag = null; if (!d?.live) return;
    swallow = performance.now(); nav.classList.remove('held'); d.over?.classList.remove('over'); lens.classList.add('go'); lens.style.scale = '';
    choose(pick && d.over ? d.over.dataset.tab : null);
  };
  nav.addEventListener('pointerup', drop(true)); nav.addEventListener('pointercancel', drop(false));
  nav.addEventListener('click', e => { if (performance.now() - swallow < 80) { e.stopPropagation(); swallow = 0; } }, true);
}

/* Each tab's icon has its own small gesture */
const GESTURE = { today: { rotate: ['0deg', '90deg'] }, activity: { translate: ['0 0', '0 -.3rem', '0 0'] }, insights: { scale: ['1 .45', '1 1.12', '1 1'] }, germany: { rotate: ['0deg', '-14deg', '9deg', '0deg'] }, daily: { rotate: ['0deg', '-12deg', '6deg', '0deg'], scale: [1, 1.14, 1] } };
export const gesture = b => move(b?.querySelector('.ic'), GESTURE[b.dataset.tab], 560);
