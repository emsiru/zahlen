import * as c from './core.js';
import { ICATS, DAILY_KEYWORDS, COLORS, CAT_ICONS, STATES, THEMES, BILL_PRESETS, CHECKLIST, PFAND, TRAVEL_CURS } from './data.js';
import { ICONS } from './icons.js';
import { calm, move, shake, before, after, ink, slosh, glow, dragLens, gesture, roll } from './motion.js';

const KEY = 'zahlen.v1', OLD_KEY = 'pfennig.v1', BANK_KEY = 'zahlen.bank', BUTTON_KEY = 'zahlen.button', VERSION = '2.3';
const $ = s => document.querySelector(s);
const main = $('#main'), sheet = $('#sheet'), toastEl = $('#toast');
const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[m]);
const ic = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ''}</svg>`;
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const today = () => c.iso(new Date());

const installed = navigator.standalone || matchMedia('(display-mode: standalone)').matches;

/* ---------- storage ---------- */
let state = load();
function load() {
  // The app used to be called Pfennig: carry its entries over once.
  const old = localStorage.getItem(OLD_KEY);
  if (old && !localStorage.getItem(KEY)) { try { localStorage.setItem(KEY, old); localStorage.removeItem(OLD_KEY); } catch { /* storage full: read the old copy below */ } }
  const raw = localStorage.getItem(KEY) || old;
  if (!raw) return c.freshState();
  try { return c.normaliseState(JSON.parse(raw)); }
  catch { localStorage.setItem(`${KEY}.damaged`, raw); return c.freshState(); }
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); return true; }
  catch { toast('Couldn’t save. Your phone may be out of storage.'); return false; }
}
const commit = () => { save(); render(); };
function setTheme() {
  applyTheme(state.settings);
  const x = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
  x.fillStyle = getComputedStyle(document.body).backgroundColor; x.fillRect(0, 0, 1, 1);
  const bar = `rgb(${[...x.getImageData(0, 0, 1, 1).data].slice(0, 3)})`;
  document.querySelectorAll('meta[name=theme-color]').forEach(m => { m.content = bar; });
}

/* ---------- formatting ---------- */
// Formatters are slow to create and used on every row, so each one is made once.
const figures = new Intl.NumberFormat('en-SG', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), dates = {};
const money = (cents, cur) => {
  const sign = cents < 0 ? '−' : '', n = figures.format(Math.abs(cents) / 100);
  return sign + ({ EUR: '€', SGD: 'S$', GBP: '£' }[cur] || `${cur} `) + n;
};
const eur = v => money(v, 'EUR');
const eur0 = v => eur(Math.round(v / 100) * 100).replace('.00', '');
const day$ = v => money(v, state.daily.cur);
const home = v => `≈ ${money(Math.round(v * state.settings.rates[state.settings.home]), state.settings.home)}`;
const dt = (s, o) => { const [y, m, d] = s.split('-').map(Number); return (dates[JSON.stringify(o)] ??= new Intl.DateTimeFormat('en-GB', o)).format(new Date(y, m - 1, d, 12)); };
const dayName = d => d === today() ? 'Today' : d === c.addDays(today(), -1) ? 'Yesterday' : d === c.addDays(today(), 1) ? 'Tomorrow' : dt(d, { weekday: 'short', day: 'numeric', month: 'short' });
const monthName = (ym, o = { month: 'long', year: 'numeric' }) => dt(`${ym}-01`, o);
const everyday = () => state.settings.use === 'everyday';
const plural = (n, w) => `${n} ${n === 1 ? w : w.endsWith('ry') ? `${w.slice(0, -1)}ies` : `${w}s`}`;

/* ---------- ui state ---------- */
const ui = { tab: state.settings.tab === 'daily' || state.settings.use === 'everyday' ? 'daily' : 'today', month: c.monthOf(today()), q: '', cat: '', slice: '', bankErr: {}, sheet: null, arg: null, add: null };

/* ---------- shared pieces ---------- */
const catById = id => c.catOf(state.settings, id), catName = id => esc(catById(id).name);
const shown = kind => c.shownCats(state.settings, kind);
// Categories to filter by: the ones in use, plus hidden ones that still have entries.
const filterCats = (kind, tx) => { const used = new Set(tx.map(t => t.cat)); return c.allCats(state.settings, kind).filter(k => k.on || used.has(k.id)); };
const options = list => list.map(k => `<option value="${k.id}" ${ui.cat === k.id ? 'selected' : ''}>${esc(k.name)}</option>`).join('');
const row = (icon, title, sub, end, act, id = '', tint = '') => `<button class="row" data-act="${act}" data-id="${esc(id)}">${icon ? `<span class="chip-ic ${tint && `tint k-${tint}`}">${ic(icon)}</span>` : ''}<span class="grow"><b>${esc(title)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span>${end === undefined ? ic('chevron-right', 'dim') : `<span class="end">${end}</span>`}</button>`;
const txRow = t => {
  const trip = state.trips.find(x => x.id === t.trip);
  const sub = [t.note ? catById(t.cat).name : '', t.method === 'cash' ? 'Cash' : '', t.split ? `Split of ${eur(t.amount)}` : '', trip?.name, t.orig ? money(t.orig.amount, t.orig.cur) : ''].filter(Boolean).join(' · ');
  return row(catById(t.cat).icon, t.note || catById(t.cat).name, sub, `<b class="num">${eur(c.mine(t))}</b>`, 'edit', t.id);
};
const favStrip = (list, act, fmt) => `<div class="favs" role="group" aria-label="Quick buttons">${list.map(f => `<button class="pill" data-act="${act}" data-id="${f.id}">${ic(catById(f.cat).icon)}${esc(f.note)}${f.amount ? ` <span class="num dim">${fmt(f.amount)}</span>` : ''}</button>`).join('')}<button class="pill" data-act="edit-favs" ${list.length ? 'aria-label="Edit quick buttons"' : ''}>${ic(list.length ? 'pencil' : 'plus')}${list.length ? '' : 'Add a quick button'}</button></div>`;
const empty = (icon, title, text, btn = '') => `<div class="empty">${ic(icon)}<b>${title}</b><p>${text}</p>${btn}</div>`;
const byDay = (list, rowOf, total) => Object.entries(Object.groupBy(list, t => t.date)).map(([d, ts]) => `<h2 class="h split">${dayName(d)}<span class="num">${total(ts)}</span></h2><div class="card" style="--n:${ts.length}">${ts.map(rowOf).join('')}</div>`).join('');
const backupNotice = () => {
  const last = state.settings.lastBackup, due = state.tx.length + state.daily.tx.length >= 10 && (!last || c.daysBetween(last, today()) >= (installed ? 14 : 7));
  return due ? `<button class="notice" data-act="backup">${ic('download')}<span><b>Back up your expenses</b><small>They exist only on this phone. Save a copy to Files or iCloud.</small></span></button>` : '';
};
const latest = (a, b) => b.date.localeCompare(a.date) || (b.at || 0) - (a.at || 0);

/* ---------- Today ---------- */
function hero() {
  const s = state.settings, t = today(), m = c.monthStats(state, c.monthOf(t), t), end = c.endDate(s);
  if (!s.start || t < s.start) {
    const days = s.start ? c.daysBetween(t, s.start) : 0, g = c.dailyGuide(state);
    return `<section class="hero" style="--level:100%"><div class="liquid"></div><div class="hero-in">
      <p>${s.start ? 'Your exchange starts in' : 'Your guide once you arrive'}</p>
      <h2 class="big">${s.start ? plural(days, 'day') : `${eur0(g.perDay)}<small> a day</small>`}</h2>
      <p>${s.start ? `About ${eur0(g.perDay)} a day` : `From ${eur0(s.budget)} a month`}${g.bills ? `, after ${eur0(g.bills)} of bills` : ''}</p>
      <div class="hero-foot"><button class="pill light" data-act="start-today">I’ve arrived</button><button class="pill clear" data-act="open" data-id="settings">${s.start ? 'Change dates' : 'Set dates'}</button></div></div></section>`;
  }
  if (t > end) return `<section class="hero" style="--level:0%"><div class="hero-in"><p>Exchange complete</p><h2 class="big num">${eur(c.forecast(state, t).spent)}</h2><p>spent of ${eur0(s.budget * s.months)}</p></div></section>`;
  const level = Math.max(0, Math.min(100, Math.round(m.left / s.budget * 100))), over = m.safe < 0;
  const label = !over ? 'Safe to spend today' : m.perDay < 0 ? 'Over this month’s budget by' : 'Over today’s amount by';
  const value = !over ? m.safe : m.perDay < 0 ? s.budget - m.spent - m.reserved : m.safe;
  return `<section class="hero ${over ? 'over' : ''}" style="--level:${level}%"><div class="liquid"></div><div class="hero-in">
    <p>${over ? ic('circle-alert') : ''}${label}</p>
    <h2 class="big num" id="safe">${eur(Math.abs(value))}</h2>
    <p class="num">${home(Math.abs(value))}</p>
    <dl class="hero-foot"><div><dt>Left this month</dt><dd class="num">${eur(m.left)}</dd></div><div><dt>Set aside for bills</dt><dd class="num">${eur(m.reserved)}</dd></div><div><dt>Days to go</dt><dd class="num">${m.daysLeft}</dd></div></dl></div></section>`;
}
function closureCard() {
  const t = today(), n = c.nextClosure(t, state.settings.region), away = c.daysBetween(t, n.start);
  if (away > 1) return '';
  const why = n.reasons.join(' and '), long = c.daysBetween(n.start, n.reopen);
  return `<button class="notice" data-act="open" data-id="closures">${ic('store')}<span><b>${away === 0 ? 'Shops are closed today' : `Shops close tomorrow${long > 1 ? ` for ${long} days` : ''}`}</b><small>${esc(why)}. ${away === 0 ? '' : 'Buy groceries today. '}Open again ${dt(n.reopen, { weekday: 'long' })}.</small></span></button>`;
}
function viewToday() {
  const t = today(), list = state.tx.filter(x => x.date === t).sort(latest);
  const bills = c.dueBills(state, `${c.monthOf(t)}-01`, c.addDays(t, 7));
  const s = state.settings;
  return `<header class="top"><div><small>${dt(t, { weekday: 'long', day: 'numeric', month: 'long' })}</small><h1>${s.city ? esc(s.city) : 'Today'}</h1></div><div class="acts">${refreshButton()}<button class="round" data-act="open" data-id="settings" aria-label="Settings">${ic('settings')}</button></div></header>
  ${hero()}
  ${savingsRow()}
  <form class="quick" data-form="quick"><input name="q" type="text" autocomplete="off" autocapitalize="off" enterkeyhint="done" aria-label="Quick add" placeholder="Try “rewe 23,40”"><button class="round solid" aria-label="Add from text">${ic('check')}</button></form>
  ${favStrip(state.favs, 'fav', eur)}
  ${closureCard()}
  ${bills.length ? `<h2 class="h">Bills due</h2><div class="card">${bills.map(({ bill: b, due }) => `<div class="row static"><span class="chip-ic">${ic(catById(b.cat).icon)}</span><span class="grow"><b>${esc(b.name)}</b><small>${due < t ? 'Was due ' : 'Due '}${dayName(due).replace(/^(Today|Tomorrow|Yesterday)$/, m => m.toLowerCase())} · ${eur(b.amount)}</small></span><button class="pill" data-act="pay" data-id="${b.id}" data-due="${due}">Paid</button></div>`).join('')}</div>` : ''}
  <h2 class="h">Today’s expenses</h2>
  <div class="card">${list.length ? list.map(txRow).join('') : empty('receipt-text', 'Nothing logged today', 'Tap + or a quick button to add an expense.')}</div>
  ${backupNotice()}`;
}

/* ---------- Activity ---------- */
function activityList() {
  const q = c.norm(ui.q);
  const list = state.tx.filter(t => c.monthOf(t.date) === ui.month && (!ui.cat || t.cat === ui.cat) && (!q || c.norm(`${t.note} ${catById(t.cat).name}`).includes(q))).sort(latest);
  if (!list.length) return `<div class="card">${empty('search', ui.q || ui.cat ? 'No matching expenses' : 'No expenses this month', ui.q || ui.cat ? 'Try another word or category.' : 'Expenses you add will appear here by day.')}</div>`;
  return `<p class="total">${plural(list.length, 'expense')} · <b class="num">${eur(c.sum(list))}</b></p>` + byDay(list, txRow, ts => eur(c.sum(ts)));
}
const monthNav = () => `<div class="month"><button class="round" data-act="month" data-id="-1" aria-label="Previous month">${ic('chevron-left')}</button><b aria-live="polite">${monthName(ui.month)}</b><button class="round" data-act="month" data-id="1" aria-label="Next month">${ic('chevron-right')}</button></div>`;
const viewActivity = () => `<header class="top"><h1>Activity</h1></header>${monthNav()}
  <div class="filters"><label class="search">${ic('search')}<input type="search" id="search" aria-label="Search expenses" placeholder="Search" value="${esc(ui.q)}"></label>
  <select id="catfilter" aria-label="Category"><option value="">All categories</option>${options(filterCats('exchange', state.tx))}</select></div>
  <div id="list">${activityList()}</div>`;

/* ---------- Insights ---------- */
function meter(spent, budget, fmt = eur) {
  const p = budget ? spent / budget : 0, k = p > 1 ? 'crit' : p > .85 ? 'warn' : '';
  return `<div class="meter ${k}" role="img" aria-label="${Math.round(p * 100)}% of budget used"><i style="width:${Math.min(100, Math.max(0, p * 100))}%"></i></div><p class="split dim"><span>${k === 'crit' ? `${ic('circle-alert')} ${fmt(spent - budget)} over` : `${fmt(budget - spent)} left`}</span><span class="num">${Math.round(p * 100)}% used</span></p>`;
}
function monthsChart() {
  const s = state.settings, first = s.start ? c.monthOf(s.start) : c.shiftMonth(c.monthOf(today()), -(s.months - 1)), last = s.start ? c.monthOf(c.endDate(s)) : c.monthOf(today());
  const ms = []; for (let m = first; m <= last && ms.length < 13; m = c.shiftMonth(m, 1)) ms.push(m);
  const vals = ms.map(m => Math.max(0, c.sum(state.tx.filter(t => c.monthOf(t.date) === m && c.inBudget(t))))), top = Math.max(s.budget, ...vals) * 1.12;
  return `<div class="cols">${ms.map((m, i) => `<button data-act="pick-month" data-id="${m}" class="${m === ui.month ? 'on' : ''}"><span class="plot"><em class="num">${vals[i] ? eur0(vals[i]) : ''}</em><i style="height:${vals[i] / top * 100}%"></i></span><small>${monthName(m, { month: 'short' })}</small></button>`).join('')}<div class="ref" style="--at:${s.budget / top}"></div></div><p class="dim note">Dashed line: ${eur0(s.budget)} monthly budget. Tap a month to view it.</p>`;
}
function forecastCard() {
  const f = c.forecast(state, today());
  const msg = { 'no-dates': ['Set your start date to see a forecast', 'It shows whether your money will last the whole stay.', '<button class="pill" data-act="open" data-id="settings">Set dates</button>'], before: ['Forecast starts after you arrive', `Your total for the stay is ${eur0(f.total)}.`], early: ['Gathering a week of spending', 'The forecast appears after 7 days in Germany.'] }[f.status];
  if (msg) return `<div class="card pad"><b>${msg[0]}</b><p class="dim">${msg[1]}</p>${msg[2] || ''}</div>`;
  const diff = f.total - f.projected;
  return `<div class="card pad"><p class="dim">${f.status === 'done' ? 'You spent' : `By ${dt(f.end, { day: 'numeric', month: 'long' })} you’ll have spent about`}</p><p class="stat num">${eur0(f.projected)}</p>${meter(f.projected, f.total)}
  <p>${diff >= 0 ? `That leaves about <b>${eur0(diff)}</b> of your ${eur0(f.total)}.` : `That’s about <b>${eur0(-diff)}</b> more than your ${eur0(f.total)}.`}${f.daily !== undefined ? ` You average ${eur(f.daily)} a day, not counting bills.` : ''}</p></div>`;
}
function viewInsights() {
  const m = c.monthStats(state, ui.month, today()), cats = c.byCategory(m.tx), max = cats[0]?.[1] || 1;
  return `<header class="top"><h1>Insights</h1></header>${monthNav()}
  <div class="card pad"><p class="dim">Spent from your budget</p><p class="stat num">${eur(m.spent)}</p>${meter(m.spent, state.settings.budget)}${m.outside ? `<p class="dim">Plus ${eur(m.outside)} outside the budget, such as rent.</p>` : ''}</div>
  <h2 class="h">By category</h2><div class="card bars">${cats.length ? cats.map(([id, v]) => `<button class="bar" data-act="see-cat" data-id="${id}">${ic(catById(id).icon)}<span class="grow"><span class="split"><span>${catName(id)}</span><b class="num">${eur(v)}</b></span><i style="width:${Math.max(1, v / max * 100)}%"></i></span></button>`).join('') : empty('chart-column', 'No spending this month', 'Your categories will be ranked here.')}</div>
  <h2 class="h">Whole exchange</h2>${forecastCard()}
  <h2 class="h">Month by month</h2><div class="card pad">${monthsChart()}</div>`;
}

/* ---------- Germany ---------- */
function viewGermany() {
  const pf = PFAND.reduce((n, p) => n + p.value * state.pfand[p.id], 0), done = CHECKLIST.filter(i => state.checklist[i.id]).length;
  const n = c.nextClosure(today(), state.settings.region), bal = Object.values(c.balances(state)).reduce((a, b) => a + b, 0);
  const billSum = state.bills.filter(b => b.every !== 'once').reduce((a, b) => a + b.amount, 0);
  return `<header class="top"><h1>Germany</h1></header>
  <div class="tiles"><button data-act="open" data-id="pfand">${ic('milk')}<small>Pfand to claim</small><b class="num">${eur(pf)}</b></button><button data-act="open" data-id="cash">${ic('banknote')}<small>Cash in wallet</small><b class="num">${eur(c.wallet(state))}</b></button></div>
  <div class="card">${row('repeat', 'Bills', billSum ? `${eur(billSum)} a month` : 'Rent, insurance, Deutschlandticket', undefined, 'open', 'bills')}
  ${row('list-checks', 'Arrival checklist', `${done} of ${CHECKLIST.length} done`, undefined, 'open', 'checklist')}
  ${row('store', 'Shop closures', `Next: ${dayName(n.start)}, ${n.reasons[0]}`, undefined, 'open', 'closures')}</div>
  <div class="card">${row('luggage', 'Trips', state.trips.length ? plural(state.trips.length, 'trip') : 'Weekend budgets, any currency', undefined, 'open', 'trips')}
  ${row('users', 'Shared costs', !state.people.length ? 'Split with flatmates and friends' : bal > 0 ? `You’re owed ${eur(bal)}` : bal < 0 ? `You owe ${eur(-bal)}` : 'All settled', undefined, 'open', 'people')}</div>
  <div class="card">${row('settings', 'Settings and backup', 'Budget, dates, currency, export', undefined, 'open', 'settings')}</div>`;
}

/* ---------- Everyday ---------- */
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const commuteText = k => { const ds = [1, 2, 3, 4, 5, 6, 0].filter(d => k.days.includes(d)), all = ds.join(''); return `${day$(k.fare * k.trips)} ${all === '12345' ? 'on weekdays' : all === '1234560' ? 'every day' : `on ${ds.map(d => DAYS[d]).join(', ')}`}`; };
const dailyRow = (t, when) => row(catById(t.cat).icon, t.note || catById(t.cat).name, [when === true ? dayName(t.date) : '', t.note ? catById(t.cat).name : '', t.auto ? 'Added automatically' : t.bank ? t.card || 'Card' : t.sub ? 'Subscription' : ''].filter(Boolean).join(' · '), `<b class="num">${c.isIncome(t) ? '+' : '−'}${day$(t.amount)}</b>`, 'edit-daily', t.id, catById(t.cat).color);
const autoRow = () => `<button class="row" role="switch" aria-checked="${state.daily.auto}" data-act="auto"><span class="chip-ic">${ic('sun')}</span><span class="grow"><b>Auto tracking</b><small>Bank emails and MRT &amp; bus fares</small></span><i class="switch"></i></button>`;
const useSeg = () => `<div class="seg" role="group" aria-label="App mode">${[['exchange', 'Exchange'], ['everyday', 'Everyday']].map(([id, n]) => `<button data-act="use" data-id="${id}" aria-pressed="${state.settings.use === id}">${n}</button>`).join('')}</div>`;
const usePanel = () => `<div class="card pad"><b>App mode</b>${useSeg()}<p class="dim small">Exchange shows everything. Everyday shows only your day-to-day money, with its own activity and insights. Both keep tracking subscriptions, and nothing is deleted when you switch.</p></div>`;
const subsText = () => { const n = c.subIdeas(state, today()).length, l = state.daily.subs; return n ? `${n} possible found. Tap to check.` : l.length ? `${day$(c.sum(l, b => b.amount))} a month` : 'Netflix, phone plan and other monthly costs'; };
// One line for everything that logs by itself; anything needing attention comes first.
const autoText = () => {
  const d = state.daily, n = c.subIdeas(state, today()).length;
  const cards = d.auto ? links() : [], bad = cards.find(l => ui.bankErr[l.id]);
  if (bad) return `${bad.name}: ${ui.bankErr[bad.id]}`;
  if (n) return `${plural(n, 'possible subscription')} found`;
  const on = [d.subs.length && plural(d.subs.length, 'subscription'), cards.length > 1 ? plural(cards.length, 'bank email') : cards[0]?.name, d.auto && d.commute.on && 'MRT & bus'].filter(Boolean);
  return on.length ? on.join(' · ') : 'Subscriptions, bank emails, MRT & bus';
};
// One connection per email account: { id, name, url, key, from, last }. Kept out of the saved data and its backups.
function links() {
  let v; try { v = JSON.parse(localStorage.getItem(BANK_KEY)); } catch { /* unreadable: treat as none */ }
  return Array.isArray(v) ? v : v?.url ? [{ id: 'first', name: 'Trust card', from: state.daily.bank.from || today(), last: 0, ...v }] : [];
}
const refreshButton = () => state.daily.auto && links().length ? `<button class="round" data-act="refresh" aria-label="Check for new payments">${ic('refresh-cw')}</button>` : '';
const saveLinks = l => l.length ? localStorage.setItem(BANK_KEY, JSON.stringify(l)) : localStorage.removeItem(BANK_KEY);
// The Home Screen button's own script: { url, key, last, seen }. Also kept out of backups.
const button = () => { try { const b = JSON.parse(localStorage.getItem(BUTTON_KEY)); return b?.url ? b : null; } catch { return null; } };
const saveButton = b => b ? localStorage.setItem(BUTTON_KEY, JSON.stringify(b)) : localStorage.removeItem(BUTTON_KEY);
const buttonIn = () => c.buttonCur(state, today()) === 'EUR' ? '€' : 'S$';
const buttonRow = () => row('smartphone', 'Home Screen button', !button() ? 'Add an expense without opening Zahlen' : ui.buttonErr || `Connected, adds in ${buttonIn()}`, undefined, 'open', 'button');
const bankText = l => ui.bankErr[l.id] || (l.last ? `Checked ${dayName(c.iso(new Date(l.last))).replace(/^(Today|Yesterday)$/, m => m.toLowerCase())} at ${new Date(l.last).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` : 'Not checked yet');
const cardsText = () => { const l = links(); return !l.length ? 'Add payments and income automatically' : l.length === 1 ? `${l[0].name} · ${bankText(l[0])}` : `${plural(l.length, 'account')} connected`; };
// Shown on Today until the exchange starts.
function savingsRow() {
  const v = c.tripSavings(state), s = state.settings;
  return v.started && (!s.start || today() < s.start) ? `<div class="card">${row('piggy-bank', v.total < 0 ? 'Behind on trip savings' : 'Saved for your trip', `${day$(v.total)} from your Everyday tab`, `<b class="num">${eur0(v.eur)}</b>`, 'go-daily')}</div>` : '';
}
function savingsCard() {
  const v = c.tripSavings(state), m = state.settings.months;
  if (!v.started) return `<div class="card">${empty('piggy-bank', 'See what you can save for your trip', 'Add your income. Your spending here is taken off, and what’s left is shown in euros too.', '<button class="pill solid" data-act="add-income">Add income</button>')}</div>`;
  // The liquid is this month's share still unspent, which is also written below it.
  const n = c.dailyStats(state, c.monthOf(today())), of = state.daily.budget || n.income, left = of ? Math.max(0, Math.min(100, Math.round((of - n.spent) / of * 100))) : null;
  return `<section class="hero ${v.total < 0 ? 'over' : ''}" style="--level:${left ?? 100}%"><div class="liquid"></div><div class="hero-in"><div class="lift"><p>${v.total < 0 ? 'You’ve spent more than you have by' : 'Saved for your trip'}</p><button class="pill clear" data-act="add-income">${ic('plus')}Income</button></div><h2 class="stat num">${day$(Math.abs(v.total))}</h2>
    <dl class="hero-foot">${v.total > 0 ? `<div><dt>In euros</dt><dd class="num">≈ ${eur0(v.eur)}</dd></div><div><dt>Extra a month</dt><dd class="num">${eur0(v.perMonth)}</dd></div>` : ''}${left === null ? '' : `<div><dt>${state.daily.budget ? 'Limit left' : 'Unspent this month'}</dt><dd class="num">${left}%</dd></div>`}</dl></div></section>`;
}
const dailyFind = () => { const q = c.norm(ui.q); return state.daily.tx.filter(t => c.monthOf(t.date) === ui.month && (!ui.cat || t.cat === ui.cat) && (!q || c.norm(`${t.note} ${catById(t.cat).name}`).includes(q))).sort(latest); };
const spentOf = ts => c.sum(ts.filter(t => !c.isIncome(t)));
const dayTotal = ts => { const n = spentOf(ts); return n ? day$(n) : ''; };
function dailyList() {
  const list = dailyFind(), out = spentOf(list), income = c.sum(list) - out, narrowed = ui.q || ui.cat;
  if (!list.length) return `<div class="card">${empty('search', narrowed ? 'No matching entries' : 'Nothing logged this month', narrowed ? 'Try another word or category.' : 'Entries you add will appear here by day.')}</div>`;
  return `<p class="total">${plural(list.length, 'entry')}${out ? ` · <b class="num">${day$(out)}</b> spent` : ''}${income ? ` · <b class="num">${day$(income)}</b> income` : ''}</p>` + byDay(list, dailyRow, dayTotal);
}
const viewDailyActivity = () => `<header class="top"><h1>Activity</h1></header>${monthNav()}
  <div class="filters"><label class="search">${ic('search')}<input type="search" id="search" aria-label="Search entries" placeholder="Search" value="${esc(ui.q)}"></label>
  <select id="catfilter" aria-label="Category"><option value="">All categories</option>${options([...filterCats('daily', state.daily.tx), ...ICATS])}</select></div>
  <div id="list">${dailyList()}</div>`;
// Slices keep the category order, so neighbouring colours stay easy to tell apart. The list below carries the exact figures.
function donut(cats, total) {
  const by = Object.fromEntries(cats), on = by[ui.slice] ? ui.slice : '', R = 40, pt = a => `${(50 + R * Math.sin(a)).toFixed(3)} ${(50 - R * Math.cos(a)).toFixed(3)}`; let at = 0;
  const parts = c.allCats(state.settings, 'daily').filter(k => by[k.id]).map(k => {
    const turn = by[k.id] / total * 2 * Math.PI, gap = cats.length > 1 ? Math.min(.05, turn * .4) : 0, a = at + gap / 2, b = at + turn - gap / 2; at += turn;
    const attrs = `class="k-${k.color} ${on ? on === k.id ? 'on' : 'off' : ''}" data-act="slice" data-id="${k.id}"`;
    return cats.length === 1 ? `<circle cx="50" cy="50" r="${R}" ${attrs}/>` : `<path pathLength="1" d="M${pt(a)}A${R} ${R} 0 ${b - a > Math.PI ? 1 : 0} 1 ${pt(b)}" ${attrs}/>`;
  }).join('');
  return `<div class="donut"><svg viewBox="0 0 100 100" role="img" aria-label="Spending by category. The figures are listed below.">${parts}</svg><div aria-live="polite"><small>${on ? catName(on) : 'Spent'}</small><b class="num">${day$(on ? by[on] : total)}</b>${on ? `<small>${pct(by[on], total)}</small>` : ''}</div></div>`;
}
const pct = (v, total) => v / total < .01 ? 'under 1%' : `${Math.round(v / total * 100)}%`;
function dailyMonths() {
  const ms = [...Array(6)].map((_, i) => c.shiftMonth(c.monthOf(today()), i - 5)), vals = ms.map(m => c.dailyStats(state, m).spent), lim = state.daily.budget, top = Math.max(lim, ...vals, 1) * 1.12;
  return `<div class="cols">${ms.map((m, i) => `<button data-act="pick-month" data-id="${m}" class="${m === ui.month ? 'on' : ''}"><span class="plot"><em class="num">${vals[i] ? day$(Math.round(vals[i] / 100) * 100).replace('.00', '') : ''}</em><i style="height:${vals[i] / top * 100}%"></i></span><small>${monthName(m, { month: 'short' })}</small></button>`).join('')}${lim ? `<div class="ref" style="--at:${lim / top}"></div>` : ''}</div><p class="dim note">${lim ? `Dashed line: ${day$(lim)} monthly limit. ` : ''}Tap a month to view it.</p>`;
}
function viewDailyInsights() {
  const m = c.dailyStats(state, ui.month), cats = c.byCategory(m.tx.filter(t => !c.isIncome(t)));
  return `<header class="top"><h1>Insights</h1></header>${monthNav()}
  <div class="card pad">${trio(m)}</div>
  <h2 class="h">By category</h2>${cats.length ? `<div class="card pad">${donut(cats, m.spent)}</div><div class="card">${cats.map(([id, v]) => `<button class="row slim" data-act="see-cat" data-id="${id}"><i class="key k-${catById(id).color}"></i><span class="grow">${catName(id)}</span><span class="end"><span class="pct num">${pct(v, m.spent)}</span><b class="num">${day$(v)}</b></span></button>`).join('')}</div>` : `<div class="card">${empty('chart-column', 'No spending this month', 'Your categories will be shown here.')}</div>`}
  <h2 class="h">Month by month</h2><div class="card pad">${dailyMonths()}</div>`;
}
const trio = m => `<dl class="trio"><div><dt>Income</dt><dd class="num">${day$(m.income)}</dd></div><div><dt>Spent</dt><dd class="num">${day$(m.spent)}</dd></div><div><dt>Left over</dt><dd class="num">${day$(m.left)}</dd></div></dl>${state.daily.budget ? meter(m.spent, state.daily.budget, day$) : ''}`;
// Everyday mode has separate Activity and Insights tabs, so its home screen shows only what's recent.
function recentDaily() {
  const list = state.daily.tx.filter(t => t.date <= today()).sort(latest).slice(0, 5);
  return list.length ? `<h2 class="h">Recent</h2><div class="card">${list.map(t => dailyRow(t, true)).join('')}<button class="more" data-tab="activity">See all activity</button></div>` : `<div class="card">${empty('wallet', 'Nothing logged yet', 'Tap + or a quick button to add everyday spending.')}</div>`;
}
const HOME_NAMES = { savings: ['Trip savings', 'What you’ve saved so far'], quick: ['Type to add', '“lunch 5.50”'], favs: ['Quick buttons', 'One tap logs an expense'], auto: ['Automatic', 'Subscriptions and bank emails'], month: ['This month', 'Income, spent and left over'], recent: ['Recent entries', 'The latest you logged'] };
function viewDaily() {
  const d = state.daily, m = c.dailyStats(state, everyday() ? c.monthOf(today()) : ui.month), cats = c.byCategory(m.tx.filter(t => !c.isIncome(t))), max = cats[0]?.[1] || 1;
  const parts = {
    savings: savingsCard,
    quick: () => `<form class="quick" data-form="dquick"><input name="q" type="text" autocomplete="off" autocapitalize="off" enterkeyhint="done" aria-label="Quick add" placeholder="Try “lunch 5.50”"><button class="round solid" aria-label="Add from text">${ic('check')}</button></form>`,
    favs: () => favStrip(d.favs, 'dfav', day$),
    auto: () => `<div class="card">${row('repeat', 'Automatic', autoText(), undefined, 'open', 'auto')}</div>`,
    month: () => `<div class="card pad monthcard">${everyday() ? `<b>${monthName(c.monthOf(today()))}</b>` : monthNav()}${trio(m)}</div>`,
    recent: () => everyday() ? recentDaily() : `${cats.length ? `<h2 class="h">By category</h2><div class="card bars">${(ui.allCats ? cats : cats.slice(0, 3)).map(([id, v]) => `<div class="bar">${ic(catById(id).icon)}<span class="grow"><span class="split"><span>${catName(id)}</span><b class="num">${day$(v)}</b></span><i style="width:${Math.max(1, v / max * 100)}%"></i></span></div>`).join('')}${cats.length > 3 ? `<button class="more" data-act="all-cats" aria-expanded="${!!ui.allCats}">${ui.allCats ? 'Show fewer' : `Show all ${cats.length}`}</button>` : ''}</div>` : ''}
  ${m.tx.length ? byDay([...m.tx].sort(latest), dailyRow, dayTotal) : `<div class="card">${empty('wallet', 'Nothing logged this month', 'Tap + or a quick button to add everyday spending.')}</div>`}`,
  };
  return `<header class="top"><div><small>${everyday() ? dt(today(), { weekday: 'long', day: 'numeric', month: 'long' }) : 'Separate from your exchange'}</small><h1>Everyday</h1></div><div class="acts">${refreshButton()}<button class="round" data-act="open" data-id="dsettings" aria-label="Everyday settings">${ic('settings')}</button></div></header>
  ${d.home.filter(x => x.on).map(x => parts[x.id]()).join('')}
  <button class="more" data-act="open" data-id="layout">Edit this screen</button>${backupNotice()}`;
}

/* ---------- sheets ---------- */
const head = (title, back) => `<div class="grab" aria-hidden="true"></div><header class="sheet-top">${back ? `<button class="round" data-act="open" data-id="${back}" aria-label="Back">${ic('chevron-left')}</button>` : '<span></span>'}<h2>${esc(title)}</h2><button class="round" data-act="close" aria-label="Close">${ic('x')}</button></header>`;
const field = (label, input, hint = '') => `<label class="field"><span>${label}</span>${input}${hint ? `<small>${hint}</small>` : ''}</label>`;
const inp = (name, val = '', attrs = '') => `<input name="${name}" value="${esc(val)}" ${attrs}>`;
const amt = (name, cents, attrs = '') => inp(name, cents ? (cents / 100).toFixed(2) : '', `inputmode="decimal" placeholder="0,00" autocomplete="off" ${attrs}`);
// A hidden category stays on offer where it's already chosen.
const choices = (kind, v) => c.allCats(state.settings, kind).filter(k => k.on || k.id === v);
const catSelect = (v, kind) => `<select name="cat">${choices(kind, v).map(k => `<option value="${k.id}" ${k.id === v ? 'selected' : ''}>${esc(k.name)}</option>`).join('')}</select>`;

const over = (icon, label, control, on) => `<label class="pill over ${on ? 'on' : ''}">${ic(icon)}${esc(label)}${control}</label>`;
const datePill = a => over('calendar-days', dayName(a.date), `<input type="date" data-add="date" value="${a.date}" aria-label="Date">`);
const keypad = dec => `<div class="keys">${['1', '2', '3', '4', '5', '6', '7', '8', '9', dec, '0', '⌫'].map(k => `<button data-act="key" data-id="${k}" aria-label="${k === '⌫' ? 'Delete' : k === dec ? 'Decimal point' : k}">${k === '⌫' ? ic('delete') : k}</button>`).join('')}</div>`;
const catGrid = (list, a) => `<div class="cats" role="group" aria-label="${a.id ? 'Category' : 'Tap a category to save'}">${list.map(k => `<button class="${a.cat === k.id ? 'on' : ''}" aria-pressed="${a.cat === k.id}" data-act="cat" data-id="${k.id}" title="${esc(k.name)}">${ic(k.icon)}<span>${esc(k.short || k.name)}</span></button>`).join('')}</div>`;
const editCats = `<button class="pill" data-act="add-cats">${ic('pencil')}Categories</button>`;
// Everyday amounts use a decimal point, as in Singapore.
const amtD = (name, cents, attrs = '') => amt(name, cents, attrs).replace('0,00', '0.00');
const SCOPES = {
  history: { title: 'Clear exchange history', ask: 'Clear your exchange history?', yes: 'Yes, clear it', what: () => `This deletes ${plural(state.tx.length, 'expense')}, plus your trips, cash, Pfand and shared costs. Your Everyday tab isn’t affected.` },
  daily: { title: 'Clear everyday history', ask: 'Clear your everyday history?', yes: 'Yes, clear it', what: () => `This deletes ${plural(state.daily.tx.length, 'everyday entry')}, including income, and your starting savings. Your exchange isn’t affected.` },
  all: { title: 'Erase everything', ask: 'Erase all your data?', yes: 'Yes, erase everything', what: () => `This deletes ${plural(state.tx.length, 'exchange expense')}, ${plural(state.daily.tx.length, 'everyday entry')}, and all your settings, bills and quick buttons.` },
};

const mover = (act, id, name, i, n) => `<span class="step">${[[-1, 'up'], [1, 'down']].map(([by, w]) => `<button class="round" data-act="${act}" data-id="${id}" data-n="${by}" aria-label="Move ${esc(name)} ${w}" ${(by < 0 ? i === 0 : i === n - 1) ? 'disabled' : ''}>${ic(`chevron-${w}`)}</button>`).join('')}</span>`;
const catLook = k => `<span class="chip-ic ${k.color ? `tint k-${k.color}` : ''}">${ic(k.icon)}</span>${esc(k.name || 'Name')}`;
const favLook = f => `${ic(catById(f.cat).icon)}${esc(f.note || 'Name')}${f.amount ? ` <span class="num dim">${ui.favDaily ? day$(f.amount) : eur(f.amount)}</span>` : ''}`;
const SHEETS = {
  dadd() {
    const a = ui.add, cents = c.parseAmount(a.str) || 0;
    return `${head(a.id ? 'Edit everyday entry' : 'New everyday entry')}
    <div class="seg" role="group" aria-label="Type">${[[false, 'Expense'], [true, 'Income']].map(([v, n]) => `<button data-act="add-type" data-id="${v ? 'in' : 'out'}" aria-pressed="${a.income === v}">${n}</button>`).join('')}</div>
    <div class="amount"><span class="cur">${esc(a.cur)}</span><output class="num ${cents ? '' : 'dim'}" id="amt" aria-live="polite">${esc(a.str || '0')}</output><small class="num" id="conv">≈ ${eur(c.toEur(cents, a.cur, state.settings.rates))}</small></div>
    <input class="notein" data-add="note" aria-label="Note" placeholder="Note, e.g. ${a.income ? 'December pay' : 'Chicken rice'}" value="${esc(a.note)}" autocomplete="off" enterkeyhint="done">
    <div class="opts">${datePill(a)}${a.income ? '' : editCats}</div>
    ${keypad('.')}${catGrid(a.income ? ICATS : choices('daily', a.cat), a)}
    ${a.cat ? '<button class="primary" data-act="save-tx">Save</button>' : `<p class="dim center">Tap a category${a.id ? '' : ' to save'}</p>`}
    ${a.id ? `<div class="two">${a.income ? '' : `<button class="secondary" data-act="make-fav">${ic('star')}Make a quick button</button>`}<button class="secondary danger" data-act="del-tx">${ic('trash-2')}Delete</button></div>` : ''}`;
  },
  commute() {
    const k = state.daily.commute;
    return `${head('MRT & bus auto-log', 'auto')}<p class="lead">Adds your usual fares on the days you travel, even if you don’t open the app for a while. Zahlen can’t see your bank or SimplyGo, so correct or delete an entry when your day was different.</p>
    <form data-form="commute" class="card pad">${field('Usual fare for one trip', amtD('fare', k.fare, 'required'))}${field('Trips a day', inp('trips', k.trips, 'type="number" inputmode="numeric" min="1" max="20" required'))}
    <fieldset><legend>Travel days</legend><div class="days">${[1, 2, 3, 4, 5, 6, 0].map(d => `<label><input type="checkbox" name="d${d}" ${k.days.includes(d) ? 'checked' : ''}>${DAYS[d]}</label>`).join('')}</div></fieldset>
    <button class="primary">${k.on ? 'Save changes' : 'Turn on'}</button></form>${k.on ? '<button class="secondary" data-act="commute-off">Turn off</button>' : ''}<p class="dim note">It pauses by itself during your exchange dates.</p>`;
  },
  bank() {
    const l = links(), form = `<form data-form="bank" class="card pad">${field('Name', inp('name', l.length ? '' : 'Trust card', 'required maxlength="24" placeholder="e.g. DBS"'))}${field('Script link', inp('url', '', 'type="url" required autocomplete="off" autocapitalize="off" placeholder="https://script.google.com/…/exec"'))}${field('Private key', inp('key', '', 'type="password" required autocomplete="off"'), 'Kept only on this phone, and left out of backups.')}${field('Add payments from', inp('from', today(), `type="date" required max="${today()}"`), 'Your script reads back to the start of last month.')}<button class="primary">Connect</button></form>
      <p class="dim note">Reads Trust card, DBS and PayLah! emails. Real MRT and bus fares replace the auto-log.</p>`;
    if (!l.length) return `${head('Bank emails', 'auto')}<p class="lead">Adds payments and income from your bank’s emails, using a private script in your own Google account.</p>${form}`;
    if (ui.arg === 'new') return `${head('Add an email account', 'bank')}<p class="lead">Set up the script in the Gmail account that gets the emails, then paste its link and key.</p>${form}`;
    return `${head('Bank emails', 'auto')}<div class="card" id="bankstate">${l.map(x => `<div class="row static"><span class="chip-ic">${ic('credit-card')}</span><span class="grow"><b>${esc(x.name)}</b><small>${esc(bankText(x))}</small></span><button class="round" data-act="bank-off" data-id="${esc(x.id)}" aria-label="Disconnect ${esc(x.name)}">${ic('x')}</button></div>`).join('')}</div>
    <button class="primary" data-act="bank-now">Check now</button><button class="secondary" data-act="bank-new">${ic('plus')}Add another email account</button>
    <p class="dim note">New payments and income are added when you open Zahlen, and every half a minute while it’s open. If you move money between your own accounts, check it isn’t counted. During your exchange, S$ payments such as subscriptions are still added; log other currencies yourself. A payment you delete stays deleted.</p>`;
  },
  button() {
    const b = button(), s = state.settings, top = head('Home Screen button', everyday() ? 'dsettings' : 'settings');
    if (!b) return `${top}<p class="lead">Add an expense from your Home Screen with an Apple Shortcut. Zahlen collects it the next time you open it.</p>
    <form data-form="button" class="card pad">${field('Script link', inp('url', '', 'type="url" required autocomplete="off" autocapitalize="off" placeholder="https://script.google.com/…/exec"'))}${field('Private key', inp('key', '', 'type="password" required autocomplete="off"'), 'Kept only on this phone, and left out of backups.')}<button class="primary">Connect</button></form>
    <p class="dim note">This uses its own small script, not the one that reads your bank emails.</p>`;
    return `${top}<div class="card pad"><b>${ui.buttonErr ? 'Not connected right now' : `Adds in ${buttonIn()} now`}</b><p class="dim small">${ui.buttonErr ? esc(ui.buttonErr) : s.use !== 'exchange' ? 'Everyday mode uses S$. In Exchange mode it changes to € once your exchange starts.' : !s.start ? 'It changes to € once your exchange starts. Set your start date in Settings.' : today() < s.start ? `It changes to € on ${dt(s.start, { day: 'numeric', month: 'long' })}, when your exchange starts.` : 'Your exchange has started. Everyday mode uses S$.'}</p></div>
    <button class="primary" data-act="button-now">Check now</button><button class="secondary" data-act="button-off">Disconnect</button><p class="dim note">Expenses you add with the button appear when you open Zahlen. If you change the app mode, the button follows.</p>`;
  },
  auto() {
    const d = state.daily;
    return `${head('Automatic')}<div class="card">${row('repeat', 'Subscriptions', subsText(), undefined, 'open', 'subs')}</div>
    <div class="card">${autoRow()}${!d.auto ? '' : row('credit-card', 'Bank emails', cardsText(), undefined, 'open', 'bank')}${!d.auto || (d.cardFares && links().length) ? '' : row('tram-front', 'MRT & bus auto-log', d.commute.on ? commuteText(d.commute) : 'Add your usual journeys automatically', undefined, 'open', 'commute')}</div>
    <p class="dim note">With auto tracking off, Zahlen works as normal and still adds your subscriptions.</p>`;
  },
  subs() {
    const l = state.daily.subs, ideas = c.subIdeas(state, today());
    return `${head('Subscriptions', 'auto')}<p class="lead">Added to Everyday on their day each month, even during your exchange and with auto tracking off.</p>${l.length ? `<div class="card">${l.map(b => row(catById(b.cat).icon, b.name, `Monthly on day ${b.day}`, `<b class="num">${day$(b.amount)}</b>`, 'sub', b.id)).join('')}</div>` : ''}${ideas.length ? `<h3>Possible subscriptions</h3><div class="card">${ideas.map(f => `<div class="row static"><span class="grow"><b>${esc(f.name)}</b><small>${esc(money(f.amount, f.cur))} · charged ${f.times} months running</small></span><button class="pill" data-act="idea" data-id="${esc(f.key)}" aria-label="Add ${esc(f.name)}">Add</button><button class="round" data-act="not-sub" data-id="${esc(f.key)}" aria-label="Dismiss ${esc(f.name)}">${ic('x')}</button></div>`).join('')}</div>` : ''}<button class="primary" data-act="sub">Add a subscription</button>${state.daily.auto && links().length ? `<button class="secondary" data-act="find-subs">${ic('search')}Search my payments</button>` : ''}<p class="dim note">If your bank reports the same charge within 3 days, it’s counted once.</p>`;
  },
  sub() {
    const b = ui.arg;
    return `${head(b.id ? 'Edit subscription' : 'New subscription', 'subs')}<form data-form="sub" class="card pad">${b.hint ? `<p class="dim">${esc(b.hint)}</p>` : ''}${field('Name', inp('name', b.name, 'required maxlength="40" placeholder="Netflix"'))}${field('Amount in S$', amtD('amount', b.amount, 'required'))}${field('Day of the month', inp('day', b.day || +today().slice(8), 'type="number" inputmode="numeric" min="1" max="31" required'))}${field('Category', catSelect(b.cat || 'd-bills', 'daily'))}<button class="primary">Save</button></form>
    ${b.id ? `<button class="secondary danger" data-act="del-sub" data-id="${b.id}">${ic('trash-2')}Delete subscription</button><p class="dim note">Past entries are kept.</p>` : ''}`;
  },
  dsettings() {
    const d = state.daily;
    return `${head('Everyday settings')}${usePanel()}<form data-form="dsettings" class="card pad">${field('Savings you already have for the trip', amtD('opening', d.opening), 'Optional. Added to what you save from here.')}${field('Monthly spending limit', amtD('budget', d.budget), 'Optional. Shows how much of it you’ve used.')}<button class="primary">Save</button></form>
    <div class="card">${row('repeat', 'Automatic', autoText(), undefined, 'open', 'auto')}${row('star', 'Quick buttons', plural(d.favs.length, 'button'), undefined, 'dfavs')}${row('layout-grid', 'Categories', 'Rename, recolour, hide or add your own', undefined, 'dcats')}${row('layout-list', 'Edit this screen', 'Choose what’s shown, and the order', undefined, 'open', 'layout')}${buttonRow()}${row('file-text', 'Export to spreadsheet', 'Everyday income and expenses', undefined, 'dcsv')}${row('settings', 'App settings', 'Colours, backup, reset', undefined, 'open', 'settings')}</div>`;
  },
  add() {
    const a = ui.add, s = state.settings, cents = c.parseAmount(a.str) || 0, e = c.toEur(cents, a.cur, s.rates), budget = a.budget ?? c.defaultInBudget(a.cat || 'other', a.date, s);
    const conv = a.cur === 'EUR' ? home(e) : `≈ ${eur(e)}`, trip = state.trips.find(t => t.id === a.trip);
    return `${head(a.id ? 'Edit expense' : 'New expense')}
    <div class="amount"><label class="cur">${a.cur}<select data-add="cur" aria-label="Currency">${TRAVEL_CURS.map(k => `<option ${k === a.cur ? 'selected' : ''}>${k}</option>`).join('')}</select></label><output class="num ${cents ? '' : 'dim'}" id="amt" aria-live="polite">${esc(a.str || '0')}</output><small class="num" id="conv">${conv}</small></div>
    <input class="notein" data-add="note" aria-label="Note" placeholder="Note, e.g. Rewe" value="${esc(a.note)}" autocomplete="off" enterkeyhint="done">
    <div class="opts">${datePill(a)}
      <button class="pill" data-act="add-method">${ic(a.method === 'cash' ? 'banknote' : 'credit-card')}${a.method === 'cash' ? 'Cash' : 'Card'}</button>
      <button class="pill ${budget ? 'on' : ''}" data-act="add-budget" aria-pressed="${budget}">${ic(budget ? 'check' : 'minus')}${budget ? 'In budget' : 'Outside budget'}</button>
      <button class="pill ${a.split ? 'on' : ''}" data-act="add-split" aria-pressed="${!!a.split}">${ic('users')}Split</button>
      ${state.trips.length ? over('luggage', trip ? trip.name : 'Trip', `<select data-add="trip" aria-label="Trip"><option value="">No trip</option>${state.trips.map(t => `<option value="${t.id}" ${t.id === a.trip ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select>`, trip) : ''}${editCats}</div>
    ${a.split ? `<div class="splitbox"><div class="wrap">${state.people.map(p => `<button class="pill ${a.split.with.includes(p) ? 'on' : ''}" aria-pressed="${a.split.with.includes(p)}" data-act="split-who" data-id="${esc(p)}">${esc(p)}</button>`).join('')}<button class="pill dim" data-act="split-new">${ic('plus')}Person</button></div>
      ${a.split.with.length ? `<label class="split">Paid by<select data-add="paidBy"><option value="me">Me</option>${a.split.with.map(p => `<option ${p === a.split.paidBy ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select></label><p class="dim">Your share: <b class="num" id="share">${eur(c.splitShare(e, a.split.with.length).mine)}</b></p>` : '<p class="dim">Choose who shared this with you.</p>'}</div>` : ''}
    ${keypad(',')}${catGrid(choices('exchange', a.cat), a)}
    ${a.id || a.cat ? '<button class="primary" data-act="save-tx">Save expense</button>' : '<p class="dim center">Tap a category to save</p>'}
    ${a.id ? `<div class="two"><button class="secondary" data-act="make-fav">${ic('star')}Make a quick button</button><button class="secondary danger" data-act="del-tx">${ic('trash-2')}Delete</button></div>` : ''}`;
  },
  pfand() {
    const total = PFAND.reduce((n, p) => n + p.value * state.pfand[p.id], 0);
    return `${head('Pfand')}<p class="lead">Deposit you’ve paid on bottles and cans. Take them to the machine in any supermarket.</p><p class="stat num center">${eur(total)}</p>
    <div class="card">${PFAND.map(p => `<div class="row static"><span class="grow"><b>${p.name}</b><small>${eur(p.value)} each</small></span><span class="step"><button class="round" data-act="pfand" data-id="${p.id}" data-n="-1" aria-label="Remove one ${p.name}">${ic('minus')}</button><b class="num" aria-live="polite">${state.pfand[p.id]}</b><button class="round" data-act="pfand" data-id="${p.id}" data-n="1" aria-label="Add one ${p.name}">${ic('plus')}</button></span></div>`).join('')}</div>
    <button class="primary" data-act="pfand-back" data-id="cash" ${total ? '' : 'disabled'}>Returned for cash</button><button class="secondary" data-act="pfand-back" data-id="voucher" ${total ? '' : 'disabled'}>Used the voucher at the till</button>
    <p class="dim note">Cash adds the refund to your budget and wallet. A voucher only clears the count, because your shopping total is already lower.</p>`;
  },
  cash() {
    return `${head('Cash')}<p class="stat num center">${eur(c.wallet(state))}</p><p class="lead center">Withdrawals go up, cash expenses go down.</p>
    <form data-form="atm" class="card pad"><b>Add a withdrawal</b>${field('Amount', amt('amount', 0, 'required'))}${field('ATM fee', amt('fee', 0), 'Logged as an expense under Admin & fees.')}<button class="primary">Add cash</button></form>
    <form data-form="count" class="card pad"><b>Correct the balance</b>${field('Cash you have now', amt('amount', 0, 'required'))}<button class="secondary">Update balance</button></form>`;
  },
  bills() {
    const unused = BILL_PRESETS.map((p, i) => [p, i]).filter(([p]) => !state.bills.some(b => b.name === p.name));
    return `${head('Bills')}<p class="lead">Upcoming bills are set aside before your daily amount is worked out.</p>
    ${state.bills.length ? `<div class="card">${state.bills.map(b => row(catById(b.cat).icon, b.name, b.every === 'once' ? `Once, ${dt(b.date, { day: 'numeric', month: 'short', year: 'numeric' })}` : `Monthly on day ${b.day}`, `<b class="num">${eur(b.amount)}</b>`, 'bill', b.id)).join('')}</div>` : ''}
    ${unused.length ? `<h3>Common in Germany</h3><div class="card">${unused.map(([p, i]) => row(catById(p.cat).icon, p.name, p.hint, ic('plus'), 'bill-preset', i)).join('')}</div>` : ''}
    <button class="secondary" data-act="bill">${ic('plus')}Add another bill</button><p class="dim note">Suggested amounts were checked in December 2026.</p>`;
  },
  bill() {
    const b = ui.arg;
    return `${head(b.id ? 'Edit bill' : 'New bill', 'bills')}<form data-form="bill" class="card pad">${b.hint ? `<p class="dim">${b.hint}</p>` : ''}${field('Name', inp('name', b.name, 'required maxlength="40"'))}${field('Amount in euros', amt('amount', b.amount, 'required'))}${field('Category', catSelect(b.cat || 'other', 'exchange'))}
    ${field('Repeats', `<select name="every"><option value="month">Every month</option><option value="once" ${b.every === 'once' ? 'selected' : ''}>Once</option></select>`)}
    ${field('Day of the month', inp('day', b.day || 1, 'type="number" inputmode="numeric" min="1" max="31"'), 'For monthly bills.')}${field('Due date', inp('date', b.date || today(), 'type="date"'), 'For one-off bills.')}<button class="primary">Save bill</button></form>
    ${b.id ? `<button class="secondary danger" data-act="del-bill" data-id="${b.id}">${ic('trash-2')}Delete bill</button>` : ''}`;
  },
  checklist() {
    const groups = [...new Set(CHECKLIST.map(i => i.group))];
    return `${head('Arrival checklist')}${groups.map(g => `<h3>${g}</h3><div class="card">${CHECKLIST.filter(i => i.group === g).map(i => `<div class="row static"><button class="check ${state.checklist[i.id] ? 'on' : ''}" role="checkbox" aria-checked="${!!state.checklist[i.id]}" aria-label="${esc(i.label)}" data-act="check" data-id="${i.id}">${ic('check')}</button><span class="grow"><b>${esc(i.label)}</b>${i.note ? `<small>${esc(i.note)}</small>` : ''}</span>${i.cat ? `<button class="pill" data-act="check-cost" data-id="${i.id}">Log cost</button>` : ''}</div>`).join('')}</div>`).join('')}<p class="dim note">General guidance only. Rules differ by city and visa type, so check with your university and local offices.</p>`;
  },
  closures() {
    const r = state.settings.region, n = c.nextClosure(today(), r);
    return `${head('Shop closures')}<p class="lead">Most shops close on Sundays and public holidays. Shops in larger train stations often stay open.</p>
    <div class="card pad"><b>${dayName(n.start)}${n.end !== n.start ? ` to ${dayName(n.end)}` : ''}</b><p class="dim">${esc(n.reasons.join(', '))}. Open again ${dayName(n.reopen).toLowerCase() === 'tomorrow' ? 'tomorrow' : dt(n.reopen, { weekday: 'long', day: 'numeric', month: 'long' })}.</p></div>
    ${field('Your state', `<select data-set="region">${Object.entries(STATES).map(([k, v]) => `<option value="${k}" ${k === r ? 'selected' : ''}>${v}</option>`).join('')}</select>`, r ? '' : 'Choose a state to include regional holidays.')}
    <h3>Public holidays</h3><div class="card">${c.upcomingHolidays(today(), r).map(([d, name]) => `<div class="row static"><span class="grow"><b>${name}</b><small>${dt(d, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</small></span></div>`).join('')}</div><p class="dim note">${r === 'BY' ? 'Shops in Bavaria close by 8 pm on other days. Assumption Day applies in Munich but not in every Bavarian town. ' : ''}Shops also close early on 24 December.</p>`;
  },
  trips() {
    return `${head('Trips')}${state.trips.length ? `<div class="card">${[...state.trips].sort((a, b) => b.start.localeCompare(a.start)).map(t => { const sp = c.sum(state.tx.filter(x => x.trip === t.id)); return row('luggage', t.name, `${dt(t.start, { day: 'numeric', month: 'short' })} to ${dt(t.end, { day: 'numeric', month: 'short' })}`, `<b class="num">${eur(sp)}</b>${t.budget ? `<small>of ${eur0(t.budget)}</small>` : ''}`, 'trip', t.id); }).join('')}</div>` : empty('luggage', 'No trips yet', 'Expenses you add during a trip’s dates join it automatically.')}<button class="primary" data-act="trip">Add a trip</button>`;
  },
  trip() {
    const t = ui.arg, list = t.id ? state.tx.filter(x => x.trip === t.id).sort(latest) : [];
    return `${head(t.id ? t.name : 'New trip', 'trips')}${t.id ? `<div class="card pad"><p class="stat num">${eur(c.sum(list))}</p>${t.budget ? meter(c.sum(list), t.budget) : ''}</div>` : ''}<form data-form="trip" class="card pad">${field('Name', inp('name', t.name, 'required maxlength="40" placeholder="Prague weekend"'))}${field('Trip budget in euros', amt('budget', t.budget), 'Optional. Trips still count towards your monthly budget.')}${field('First day', inp('start', t.start || today(), 'type="date" required'))}${field('Last day', inp('end', t.end || c.addDays(today(), 2), 'type="date" required'))}<button class="primary">Save trip</button></form>
    ${list.length ? `<h3>Expenses</h3><div class="card">${list.map(txRow).join('')}</div>` : ''}${t.id ? `<button class="secondary danger" data-act="del-trip" data-id="${t.id}">${ic('trash-2')}Delete trip</button>` : ''}`;
  },
  people() {
    const b = c.balances(state);
    return `${head('Shared costs')}<p class="lead">Turn on Split when adding an expense. Only your share counts towards your budget.</p>${state.people.length ? `<div class="card">${state.people.map(p => `<div class="row static"><span class="grow"><b>${esc(p)}</b><small>${b[p] > 0 ? `Owes you ${eur(b[p])}` : b[p] < 0 ? `You owe ${eur(-b[p])}` : 'Settled'}</small></span>${b[p] ? `<button class="pill" data-act="settle" data-id="${esc(p)}">Settle up</button>` : `<button class="round" data-act="del-person" data-id="${esc(p)}" aria-label="Remove ${esc(p)}">${ic('x')}</button>`}</div>`).join('')}</div>` : ''}
    <form data-form="person" class="inline">${inp('name', '', 'required maxlength="24" placeholder="Name" aria-label="Name" autocomplete="off"')}<button class="pill solid">Add person</button></form>`;
  },
  settle() {
    const p = ui.arg, b = c.balances(state)[p];
    return `${head('Settle up', 'people')}<p class="lead center">${b > 0 ? `${esc(p)} pays you` : `You pay ${esc(p)}`}</p><p class="stat num center">${eur(Math.abs(b))}</p><button class="primary" data-act="settled" data-id="card">Paid by transfer</button><button class="secondary" data-act="settled" data-id="cash">Paid in cash</button>`;
  },
  favs() {
    const d = ui.favDaily, list = (d ? state.daily : state).favs, fmt = d ? day$ : eur, ideas = c.favIdeas((d ? state.daily : state).tx, list);
    return `${head('Quick buttons')}<p class="lead">One tap on your home screen logs these for today. Tap one here to change it.</p>${list.length ? `<div class="card">${list.map((f, i) => `<div class="row static" data-id="${f.id}"><button class="open grow" data-act="edit-fav" data-id="${f.id}"><span class="chip-ic">${ic(catById(f.cat).icon)}</span><span class="grow"><b>${esc(f.note)}</b><small>${f.amount ? fmt(f.amount) : 'Asks for the amount'}${d ? '' : f.method === 'cash' ? ' · Cash' : ' · Card'}</small></span></button>${mover('fav-move', f.id, f.note, i, list.length)}</div>`).join('')}</div>` : empty('star', 'No quick buttons yet', 'Add the things you buy most.')}
    ${ideas.length ? `<h3>You log these often</h3><div class="card">${ideas.map((f, i) => row(catById(f.cat).icon, f.note, `${f.amount ? fmt(f.amount) : 'Amount varies'} · logged ${f.times} times`, ic('plus'), 'fav-idea', i)).join('')}</div>` : ''}
    <button class="primary" data-act="edit-fav">${ic('plus')}New quick button</button>`;
  },
  fav() {
    const f = ui.arg, d = ui.favDaily, list = choices(d ? 'daily' : 'exchange', f.cat), cat = f.cat || list[0].id;
    return `${head(f.id ? 'Edit quick button' : 'New quick button', 'favs')}<div class="preview" aria-hidden="true"><span class="pill" id="favlook">${favLook({ ...f, cat })}</span></div>
    <form data-form="fav" class="card pad">${field('Name', inp('note', f.note, `required maxlength="24" autocomplete="off" placeholder="${d ? 'Kopi' : 'Mensa'}"`))}${field('Amount', d ? amtD('amount', f.amount) : amt('amount', f.amount), 'Leave it empty if the price changes. You’ll type it each time.')}
    <fieldset><legend>Category</legend><div class="cats">${list.map(k => `<label><input type="radio" name="cat" value="${k.id}" ${k.id === cat ? 'checked' : ''}>${ic(k.icon)}<span>${esc(k.short || k.name)}</span></label>`).join('')}</div></fieldset>
    ${d ? '' : field('Paid with', `<select name="method"><option value="card">Card</option><option value="cash" ${f.method === 'cash' ? 'selected' : ''}>Cash</option></select>`)}<button class="primary">${f.id ? 'Save changes' : 'Add quick button'}</button></form>
    ${f.id ? `<button class="secondary danger" data-act="del-fav" data-id="${f.id}">${ic('trash-2')}Delete quick button</button>` : ''}`;
  },
  cats() {
    const kind = ui.catKind, list = c.allCats(state.settings, kind), used = {}; for (const t of kind === 'daily' ? state.daily.tx : state.tx) used[t.cat] = (used[t.cat] || 0) + 1;
    return `${head('Categories', ui.add ? ui.add.daily ? 'dadd' : 'add' : '')}<p class="lead">Make these yours. Tap one to change its name${kind === 'daily' ? ', icon or colour' : ' or icon'}, or to hide it.</p><div class="card">${list.map((k, i) => `<div class="row static ${k.on ? '' : 'faded'}" data-id="${k.id}"><button class="open grow" data-act="edit-cat" data-id="${k.id}"><span class="chip-ic ${k.color ? `tint k-${k.color}` : ''}">${ic(k.icon)}</span><span class="grow"><b>${esc(k.name)}</b><small>${[k.on ? '' : 'Hidden', used[k.id] ? plural(used[k.id], 'entry') : '', k.outside ? 'Outside the budget' : ''].filter(Boolean).join(' · ') || 'Not used yet'}</small></span></button>${mover('cat-move', k.id, k.name, i, list.length)}</div>`).join('')}</div>
    <button class="primary" data-act="edit-cat">${ic('plus')}New category</button>`;
  },
  cat() {
    const k = ui.arg, daily = ui.catKind === 'daily', icon = k.icon || 'star', color = k.color || 'blue', fixed = k.id === c.spare(ui.catKind), icons = CAT_ICONS.includes(icon) ? CAT_ICONS : [icon, ...CAT_ICONS];
    return `${head(k.id ? 'Edit category' : 'New category', 'cats')}<div class="preview" aria-hidden="true"><span class="pill" id="catlook">${catLook({ name: k.name, icon, color: daily ? color : '' })}</span></div>
    <form data-form="cat" class="card pad">${field('Name', inp('name', k.name, 'required maxlength="24" autocomplete="off" placeholder="Gym"'))}
    ${daily ? `<fieldset><legend>Colour</legend><div class="dots">${COLORS.map(([id, n]) => `<label class="k-${id}"><input type="radio" name="color" value="${id}" aria-label="${n}" ${id === color ? 'checked' : ''}><i>${ic('check')}</i></label>`).join('')}</div></fieldset>` : ''}
    <fieldset><legend>Icon</legend><div class="icons">${icons.map(n => `<label><input type="radio" name="icon" value="${n}" aria-label="${n.replace(/-/g, ' ').replace(/ \d$/, '')}" ${n === icon ? 'checked' : ''}>${ic(n)}</label>`).join('')}</div></fieldset>
    ${field('Shops and words that belong here', inp('words', k.words, `maxlength="200" autocomplete="off" autocapitalize="off" placeholder="${daily ? 'activesg, anytime fitness' : 'mcfit, urban sports'}"`), `Optional, separated by commas. New ${daily ? 'entries and bank payments' : 'entries'} with these words are filed here.`)}
    ${daily ? '' : `<label class="tick"><input type="checkbox" name="counts" ${k.outside ? '' : 'checked'}><span class="grow">Counts towards my monthly budget</span></label>`}${fixed ? '' : `<label class="tick"><input type="checkbox" name="on" ${k.on === false ? '' : 'checked'}><span class="grow">Show when adding</span></label>`}
    <button class="primary">${k.id ? 'Save changes' : 'Add category'}</button></form>
    ${k.own ? `<button class="secondary danger" data-act="del-cat" data-id="${k.id}">${ic('trash-2')}Delete category</button><p class="dim note">Its entries are kept and move to ${catName(c.spare(ui.catKind))}.</p>` : fixed ? '<p class="dim note">Entries without another category go here, so this one can’t be hidden.</p>' : ''}`;
  },
  layout() {
    const l = state.daily.home;
    return `${head('Edit this screen')}<p class="lead">Choose what your Everyday screen shows, and in what order.</p><div class="card">${l.map((x, i) => `<div class="row static" data-id="${x.id}"><button class="open grow" role="switch" aria-checked="${x.on}" data-act="home-show" data-id="${x.id}"><i class="switch"></i><span class="grow"><b>${HOME_NAMES[x.id][0]}</b><small>${HOME_NAMES[x.id][1]}</small></span></button>${mover('home-move', x.id, HOME_NAMES[x.id][0], i, l.length)}</div>`).join('')}</div>
    <div class="card">${row('star', 'Quick buttons', 'Add, edit and reorder', undefined, 'dfavs')}</div><button class="secondary" data-act="home-reset">Back to the original layout</button>`;
  },
  settings() {
    const s = state.settings;
    return `${head('Settings')}${usePanel()}<div class="card pad"><b>Colour</b><div class="swatches" role="group" aria-label="Colour">${THEMES.map(([id, n]) => `<button data-act="theme" data-id="${id}" data-theme="${id}" aria-pressed="${s.theme === id}"><i>${ic('check')}</i><span>${n}</span></button>`).join('')}</div>
    <div class="seg" role="group" aria-label="Light or dark">${[['auto', 'Automatic'], ['light', 'Light'], ['dark', 'Dark']].map(([id, n]) => `<button data-act="mode" data-id="${id}" aria-pressed="${s.mode === id}">${n}</button>`).join('')}</div></div>
    <form data-form="settings" class="card pad">${setupFields()}${field('Home currency', `<select name="home">${TRAVEL_CURS.slice(1).map(k => `<option ${k === s.home ? 'selected' : ''}>${k}</option>`).join('')}</select>`)}
    <div class="field"><label for="rate"><span>${s.home} for €1</span></label><div class="inline"><input id="rate" name="rate" value="${s.rates[s.home]}" inputmode="decimal" aria-describedby="ratenote"><button type="button" class="pill" data-act="rate-now">Update now</button></div><small id="ratenote">${rateNote()}</small></div><button class="primary">Save settings</button></form>
    ${everyday() ? '' : `<div class="card">${row('star', 'Quick buttons', plural(state.favs.length, 'button'), undefined, 'xfavs')}${row('layout-grid', 'Categories', 'Rename, hide or add your own', undefined, 'xcats')}${buttonRow()}</div>`}
    <h3>Your data</h3><div class="card">${row('download', 'Back up', s.lastBackup ? `Last saved ${dayName(s.lastBackup)}` : 'Not backed up yet', undefined, 'backup')}${row('upload', 'Restore a backup', 'Replaces what’s on this phone', undefined, 'restore')}${row('file-text', 'Export exchange expenses', 'CSV for Excel or Numbers', undefined, 'csv')}${row('file-text', 'Export everyday entries', 'CSV for Excel or Numbers', undefined, 'dcsv')}</div>
    <button class="secondary danger" data-act="open" data-id="reset">${ic('trash-2')}Reset</button><p class="dim note">Zahlen ${VERSION}. Expenses stay on this phone. The app goes online only to update itself and fetch exchange rates${links().length || button() ? ', and to fetch your payments from your own scripts' : ''}.</p>`;
  },
  reset() {
    return `${head('Reset', 'settings')}<p class="lead">Your data exists only on this device. Save a backup first if you might want it again.</p>
    <div class="card">${row('download', 'Back up first', state.settings.lastBackup ? `Last saved ${dayName(state.settings.lastBackup)}` : 'Not backed up yet', undefined, 'backup')}</div>
    <h3>Choose what to reset</h3><div class="card">${row('receipt-text', 'Clear exchange history', 'Deletes expenses, trips, cash, Pfand and shared costs. Keeps your settings, bills and quick buttons.', undefined, 'reset-ask', 'history')}${row('wallet', 'Clear everyday history', 'Deletes everyday expenses, income and starting savings. Keeps your subscriptions, auto tracking and quick buttons.', undefined, 'reset-ask', 'daily')}${row('trash-2', 'Erase everything', 'Deletes your settings, bills and quick buttons too, then starts from the welcome screen.', undefined, 'reset-ask', 'all')}</div>`;
  },
  // The two steps swap button positions, so tapping twice by accident lands on the safe choice.
  confirm() {
    const { scope, step } = ui.arg, x = SCOPES[scope];
    const go = `<button class="secondary danger" data-act="reset-go">${step === 1 ? 'Continue' : x.yes}</button>`, keep = `<button class="${step === 1 ? 'secondary' : 'primary'}" data-act="close">Keep my data</button>`;
    return `${head(x.title, 'reset')}<div class="card">${empty('circle-alert', step === 1 ? x.ask : 'Are you sure?', step === 1 ? x.what() : 'This is the last step. Without a backup, there’s no way to get this data back.')}<p class="dim center note steps">Step ${step} of 2</p></div>${step === 1 ? go + keep : keep + go}`;
  },
  welcome() {
    return `<div class="welcome"><img src="icons/icon-192.png" alt="" width="76" height="76"><h2>Welcome to Zahlen</h2><p>Your money in Germany, sorted. Everything here can be changed later.</p></div><form data-form="welcome" class="card pad">${setupFields()}${field('Monthly rent', amt('rent', 0), 'Optional. Tracked outside your budget.')}<fieldset><legend>Add my usual bills</legend>${['health', 'ticket'].map(k => BILL_PRESETS.find(p => p.key === k)).map(p => `<label class="tick"><input type="checkbox" name="bill-${p.key}" checked><span class="grow">${p.name}</span><b class="num">${eur(p.amount)}</b></label>`).join('')}<small>These come out of your budget. You can edit them under Germany, Bills.</small></fieldset><button class="primary">Get started</button></form>`;
  },
};
function setupFields() {
  const s = state.settings;
  return `${field('Monthly budget in euros', amt('budget', s.budget, 'required'), 'Your Expatrio payout, not counting rent.')}${field('Start date', inp('start', s.start, 'type="date"'), 'Summer semester 2027 begins 1 April, with lectures from 12 April to 16 July. Leave this empty if your dates aren’t confirmed.')}${field('Length of stay in months', inp('months', s.months, 'type="number" inputmode="numeric" min="1" max="24" required'))}${field('City', inp('city', s.city, 'maxlength="30" placeholder="Not decided yet"'))}${field('State', `<select name="region">${Object.entries(STATES).map(([k, v]) => `<option value="${k}" ${k === s.region ? 'selected' : ''}>${v}</option>`).join('')}</select>`, 'Sets your public holidays.')}`;
}

/* ---------- render ---------- */
const VIEWS = { today: viewToday, activity: viewActivity, insights: viewInsights, germany: viewGermany, daily: viewDaily }, DAILY_VIEWS = { activity: viewDailyActivity, insights: viewDailyInsights };
const onDaily = () => everyday() || ui.tab === 'daily';
// Slides the glass lens behind the current tab, stretching a little on the way.
function placeLens(glide) {
  const lens = $('.lens'), b = $('nav [aria-current]'), to = `${b.offsetLeft}px`, moved = lens.style.translate && lens.style.translate !== to;
  lens.classList.toggle('go', !!glide); lens.style.width = `${b.offsetWidth}px`; lens.style.translate = to;
  if (glide && moved) move(lens, { scale: ['1', '1.1 1.12', '1'] }, 480, { easing: 'ease-in-out' });
}
function render() {
  ui.stale = false; if (ui.enter) main.dataset.enter = ui.enter; else delete main.dataset.enter;
  document.documentElement.dataset.use = state.settings.use;
  const nav = $('nav'), dailyTab = $('nav [data-tab=daily]');
  for (const t of ['today', 'germany']) $(`nav [data-tab=${t}]`).hidden = everyday();
  if (everyday() !== (nav.firstElementChild === dailyTab)) nav[everyday() ? 'prepend' : 'append'](dailyTab);
  if (everyday() && /^(today|germany)$/.test(ui.tab)) ui.tab = 'daily';
  const was = ui.enter || !main.querySelector('.top') ? null : before(main);
  main.innerHTML = (everyday() && DAILY_VIEWS[ui.tab] || VIEWS[ui.tab])();
  main.style.setProperty('--dir', ui.dir || 1); ui.dir = 0; $('.edge b').textContent = main.querySelector('h1').textContent;
  if (was) after(main, was); else if (ui.enter === 'tab') { slosh($('.liquid')); const top = main.querySelector('.hero :is(#safe, .stat)'); if (top) roll(top, top.textContent.replace(/\d/g, '0')); }
  document.querySelectorAll('nav [data-tab]').forEach(b => b.dataset.tab === ui.tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  placeLens(ui.enter); ui.enter = '';
  if (ui.fresh) move(main.querySelector(`.row[data-id="${ui.fresh}"]`), { opacity: [0, 1], translate: ['0 -.8rem', '0 0'], background: ['var(--track)', 'var(--track)', 'transparent'] }, 900); ui.fresh = '';
  $('#new').setAttribute('aria-label', onDaily() ? 'Add everyday entry' : 'Add expense');
  if (ui.sheet && sheet.open) drawSheet(); // not while it slides away
}
function drawSheet(same = sheet.open && sheet.dataset.drawn === ui.sheet) {
  const y = sheet.scrollTop, was = same && before(sheet), h = sheet.offsetHeight; sheet.innerHTML = SHEETS[ui.sheet](); sheet.scrollTop = y; sheet.dataset.drawn = ui.sheet;
  if (was) { after(sheet, was); resize(h); }
}
// A taller sheet slides up from where it was, which the phone can draw without laying the page out again. A shorter one has to shrink.
function resize(from) { const to = sheet.offsetHeight; if (to !== from) move(sheet, to > from ? { translate: [`0 ${to - from}px`, '0 0'] } : { height: [`${from}px`, `${to}px`] }); }
function openSheet(name, arg = null) {
  const was = sheet.open && ui.sheet !== name ? sheet.offsetHeight : 0;
  ui.sheet = name; ui.arg = arg; sheet.dataset.name = name; drawSheet(false); sheet.scrollTop = 0;
  if (!sheet.open) { sheet.style.transform = ''; sheet.dataset.from = ui.from || ''; main.style.transformOrigin = `50% ${scrollY + innerHeight * .4}px`; root.classList.add('behind'); sheet.showModal(); }
  else if (was) { // one page of the sheet pushes the next, and the sheet grows or shrinks to fit
    resize(was);
    for (const el of sheet.querySelectorAll(':scope > :not(.grab,.sheet-top)')) move(el, { opacity: [0, 1], translate: [`${ui.back ? '-' : ''}2.5rem 0`, '0 0'] }, 400);
  }
  ui.back = false; ui.from = '';
  const icons = sheet.querySelector('.icons'); if (icons) icons.scrollLeft = icons.querySelector(':checked').parentElement.offsetLeft - icons.offsetWidth / 2;
  sheet.focus();
}
const root = document.documentElement;
function closeSheet() { if (ui.sheet === 'welcome') return; sheet.close(); }
sheet.addEventListener('close', () => { root.classList.remove('behind'); pull(0); if (sheet.dataset.from === 'new') move($('#new'), { scale: [1, 1, 1.16, 1] }, 620); ui.sheet = null; ui.add = null; if (ui.stale) render(); setTimeout(() => { if (!sheet.open) { sheet.innerHTML = ''; sheet.style.transform = ''; } }, 330); }); // emptied once it has slid away
sheet.addEventListener('cancel', e => { if (ui.sheet === 'welcome') e.preventDefault(); });

sheet.addEventListener('scroll', () => sheet.classList.toggle('scrolled', sheet.scrollTop > 6), { passive: true });
let toastTimer, undoFn;
function toast(msg, undo) {
  undoFn = undo; toastEl.innerHTML = `${undo ? ic('check', 'drawn') : ''}<span>${esc(msg)}</span>${undo ? '<button data-act="undo">Undo</button>' : ''}`;
  if (toastEl.showPopover) { if (toastEl.matches(':popover-open')) toastEl.hidePopover(); toastEl.showPopover(); }
  ink(toastEl.querySelector('.drawn path')); clearTimeout(toastTimer); toastTimer = setTimeout(hideToast, undo ? 6000 : 3500);
}
function hideToast() { if (toastEl.hidePopover && toastEl.matches(':popover-open')) toastEl.hidePopover(); }

/* ---------- expenses ---------- */
const activeTrip = d => state.trips.find(t => t.start <= d && d <= t.end)?.id || '';
function startAdd(o = {}) {
  const date = o.date || today();
  ui.add = { str: '', cur: 'EUR', cat: '', note: '', method: state.tx.at(-1)?.method || 'card', split: null, ...o, date, trip: o.trip ?? activeTrip(date) };
  openSheet('add');
}
function addTx(t, msg) {
  const x = { id: uid(), at: Date.now(), note: '', method: 'card', trip: activeTrip(t.date), autoBudget: t.budget === undefined, ...t };
  x.budget = t.budget ?? c.defaultInBudget(x.cat, x.date, state.settings);
  state.tx.push(x); ui.fresh = x.id; commit();
  toast(msg || `${eur(c.mine(x))} saved to ${catById(x.cat).name}`, () => { state.tx = state.tx.filter(y => y.id !== x.id); commit(); });
  return x;
}
function startDaily(o = {}) {
  ui.add = { daily: true, cur: state.daily.cur, str: '', cat: '', note: '', income: false, date: today(), ...o };
  openSheet('dadd');
}
function addDaily(t) {
  const x = { id: uid(), at: Date.now(), note: '', ...t }, d = state.daily;
  d.tx.push(x); ui.fresh = x.id; commit();
  toast(c.isIncome(x) ? `${day$(x.amount)} income added` : `${day$(x.amount)} saved to ${catById(x.cat).name}`, () => { state.daily.tx = state.daily.tx.filter(y => y.id !== x.id); commit(); });
}
function saveDaily() {
  const a = ui.add, amount = c.parseAmount(a.str), old = state.daily.tx.find(t => t.id === a.id);
  if (!amount) { shake($('#amt')); return toast('Enter an amount first'); }
  const t = { date: a.date, amount, cat: a.cat, note: a.note.trim() };
  sheet.close();
  if (!old) return addDaily(t);
  Object.assign(old, t, { auto: false }); commit(); toast('Entry updated');
}
const syncCommute = () => { const mark = () => state.daily.commute.last + state.daily.subs.map(b => b.last), before = mark(), n = c.runCommute(state, today()) + c.runSubs(state, today()); if (before !== mark()) save(); return n; };
function saveAdd() {
  if (ui.add.daily) return saveDaily();
  const a = ui.add, cents = c.parseAmount(a.str), old = state.tx.find(t => t.id === a.id), s = state.settings;
  if (!cents) { shake($('#amt')); return toast('Enter an amount first'); }
  if (a.split && !a.split.with.length) return toast('Choose who shared this, or turn off Split');
  const same = old?.orig && old.orig.cur === a.cur && old.orig.amount === cents; // keep the rate from the day it was logged
  const amount = same ? old.amount : c.toEur(cents, a.cur, s.rates), signed = old && old.amount < 0 ? -Math.abs(amount) : amount;
  const t = { date: a.date, amount: signed, cat: a.cat, note: a.note.trim(), method: a.method, trip: a.trip, budget: a.budget, orig: a.cur === 'EUR' ? undefined : { cur: a.cur, amount: cents } };
  if (a.split) t.split = { with: a.split.with, paidBy: a.split.with.includes(a.split.paidBy) ? a.split.paidBy : 'me', ...c.splitShare(signed, a.split.with.length) };
  sheet.close();
  if (!old) return addTx(t);
  Object.assign(old, t, { split: t.split, autoBudget: a.budget === undefined, budget: a.budget ?? c.defaultInBudget(a.cat, a.date, s) });
  commit(); toast('Expense updated');
}
function editTx(id) {
  const t = state.tx.find(x => x.id === id); if (!t) return;
  startAdd({ id, str: (Math.abs(t.orig?.amount ?? t.amount) / 100).toFixed(2).replace('.', ','), cur: t.orig?.cur || 'EUR', cat: t.cat, note: t.note, method: t.method, date: t.date, trip: t.trip || '', budget: t.autoBudget ? undefined : t.budget, split: t.split ? { with: [...t.split.with], paidBy: t.split.paidBy } : null });
}
function pressKey(k) {
  const a = ui.add; let s = a.str;
  if (k === '⌫') s = s.slice(0, -1);
  else if (/[.,]/.test(k)) { if (!/[.,]/.test(s)) s = (s || '0') + (a.daily ? '.' : ','); }
  else if (/[.,]\d\d$/.test(s) || (!/[.,]/.test(s) && s.length >= 6)) return void shake($('#amt'));
  else s = s === '0' ? k : s + k;
  const grew = s.length > a.str.length; a.str = s;
  const cents = c.parseAmount(s) || 0, e = c.toEur(cents, a.cur, state.settings.rates);
  $('#amt').innerHTML = s ? `${s.slice(0, -1)}<span>${s.at(-1)}</span>` : '0'; $('#amt').classList.toggle('dim', !cents);
  $('#conv').textContent = a.cur === 'EUR' ? home(e) : `≈ ${eur(e)}`;
  move(grew ? $('#amt span') : $('#amt'), grew ? { opacity: [0, 1], translate: ['0 .45em', '0 0'], scale: [.7, 1] } : { scale: [.96, 1] }, 420, { easing: 'lively' });
  if ($('#share')) $('#share').textContent = eur(c.splitShare(e, a.split.with.length).mine);
}

/* ---------- files ---------- */
async function shareFile(name, text, type) {
  const file = new File([text], name, { type });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return true; } catch (e) { if (e.name === 'AbortError') return false; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000); return true;
}
$('#file').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const next = c.normaliseState(JSON.parse(await f.text()));
    if (!confirm(`Replace everything on this phone with this backup? It has ${plural(next.tx.length, 'exchange expense')} and ${plural(next.daily.tx.length, 'everyday entry')}.`)) return;
    state = next; saveLinks(links().map(l => ({ ...l, last: 0 }))); syncCommute(); setTheme(); commit(); toast('Backup restored'); syncButton();
  } catch (err) { toast(err instanceof SyntaxError ? 'This file is not a Zahlen backup.' : err.message); }
});

/* ---------- actions ---------- */
const ACT = {
  open: (id, el) => { ui.back = el.ariaLabel === 'Back'; openSheet(id); }, close: closeSheet, new: () => { ui.from = 'new'; onDaily() ? startDaily() : startAdd(); }, edit: editTx,
  'edit-daily': id => { const t = state.daily.tx.find(x => x.id === id); if (t) startDaily({ id, str: (t.amount / 100).toFixed(2), cat: t.cat, note: t.note, date: t.date, income: c.isIncome(t) }); },
  'add-income': () => startDaily({ income: true }),
  'add-type': id => { const income = id === 'in'; if (income !== ui.add.income) Object.assign(ui.add, { income, cat: '' }); drawSheet(); },
  'all-cats': () => { ui.allCats = !ui.allCats; render(); main.querySelector('[data-act=all-cats]').focus(); },
  'go-daily': () => showTab('daily'),
  dfav: id => { const f = state.daily.favs.find(x => x.id === id); f.amount ? addDaily({ date: today(), amount: f.amount, cat: f.cat, note: f.note }) : startDaily({ cat: f.cat, note: f.note }); },
  dfavs: () => { ui.favDaily = true; openSheet('favs'); }, xfavs: () => { ui.favDaily = false; openSheet('favs'); }, 'edit-favs': () => ACT[onDaily() ? 'dfavs' : 'xfavs'](),
  'edit-fav': id => openSheet('fav', { ...favHome().favs.find(f => f.id === id) }),
  'fav-idea': i => { const f = favHome(); openSheet('fav', c.favIdeas(f.tx, f.favs)[i]); },
  'fav-move': (id, el) => { if (c.shift(favHome().favs, id, +el.dataset.n)) moved(id, el); },
  dcats: () => { ui.catKind = 'daily'; openSheet('cats'); }, xcats: () => { ui.catKind = 'exchange'; openSheet('cats'); }, 'add-cats': () => ACT[ui.add.daily ? 'dcats' : 'xcats'](),
  'edit-cat': id => openSheet('cat', id ? catById(id) : {}),
  'cat-move': (id, el) => { if (c.shift(state.settings.cats[ui.catKind], id, +el.dataset.n)) moved(id, el); },
  'del-cat': id => {
    const kind = ui.catKind, name = catById(id).name, at = state.settings.cats[kind].findIndex(x => x.id === id), was = state.settings.cats[kind][at], filed = () => kind === 'daily' ? [state.daily.tx, state.daily.favs, state.daily.subs].flat() : [state.tx, state.favs, state.bills].flat(), ids = new Set(filed().filter(t => t.cat === id).map(t => t.id));
    if (ui.add?.cat === id) ui.add.cat = ui.add.id ? c.spare(kind) : ''; if (ui.cat === id) ui.cat = ''; state = c.dropCat(state, kind, id); rebudget(); if (ui.add) { ui.back = true; openSheet('cats'); } else sheet.close(); commit(); // closed, so Undo can be tapped
    toast(`${name} deleted${ids.size ? `. Its entries are now in ${catById(c.spare(kind)).name}.` : ''}`, () => { state.settings.cats[kind].splice(at, 0, was); for (const t of filed()) if (ids.has(t.id)) t.cat = id; rebudget(); commit(); });
  },
  'home-move': (id, el) => { if (c.shift(state.daily.home, id, +el.dataset.n)) moved(id, el); },
  'home-show': id => { const x = state.daily.home.find(y => y.id === id); x.on = !x.on; commit(); sheet.querySelector(`[role=switch][data-id="${id}"]`).focus(); },
  'home-reset': () => { state.daily.home = c.HOME.map(id => ({ id, on: true })); commit(); toast('Original layout restored'); },
  dcsv: () => shareFile(`zahlen-everyday-${today()}.csv`, '\ufeff' + c.dailyCsv(state), 'text/csv'),
  auto: (_, el) => {
    const on = !state.daily.auto; c.setAuto(state, on, today()); if (on) saveLinks(links().map(l => ({ ...l, from: today(), last: 0 }))); syncCommute(); save();
    drawSheet(); ui.stale = true; sheet.querySelector('[data-act=auto]').focus();
    toast(on ? 'Auto tracking is on, starting today' : 'Auto tracking is off. Past entries are kept.'); if (on) syncBank().then(() => { if (ui.sheet === 'auto') drawSheet(); });
  },
  use: (id, el) => { state.settings.use = id; if (id === 'everyday') ui.tab = state.settings.tab = 'daily'; else ui.tab = state.settings.tab = 'today'; save(); ui.stale = true; pressOnly(el); syncButton(); },
  sub: id => openSheet('sub', state.daily.subs.find(b => b.id === id) || {}),
  idea: id => {
    const f = c.subIdeas(state, today()).find(x => x.key === id), s = state.settings, d = state.daily, known = f.cur === d.cur || f.cur === 'EUR' || s.rates[f.cur];
    openSheet('sub', { name: f.name, amount: f.cur === d.cur ? f.amount : known ? Math.round(c.toEur(f.amount, f.cur, s.rates) * s.rates[d.cur]) : 0, day: +f.last.slice(8), cat: c.guessCat(f.name, d.tx, DAILY_KEYWORDS, c.allCats(s, 'daily')) || 'd-bills', hint: f.cur === d.cur ? '' : `Charged as ${money(f.amount, f.cur)}. ${known ? 'Check the S$ amount.' : 'Enter roughly what that is in S$.'}` });
  },
  'not-sub': id => { state.daily.notSubs.push(id); commit(); },
  'find-subs': async (_, el) => {
    el.disabled = true; el.textContent = 'Searching…';
    const all = await Promise.all(links().map(l => askBank(l, Date.now() - 90 * 864e5))), r = all.find(x => !x.ok) || all[0]; if (all.some(x => x.ok)) { state.daily.found = []; all.forEach(x => x.ok && keepFound(x.items)); save(); ui.stale = true; }
    if (ui.sheet === 'subs') drawSheet();
    const n = c.subIdeas(state, today()).length; toast(!r.ok ? r.message : n ? `${plural(n, 'possible subscription')} found` : 'No new monthly charges found');
  },
  'del-sub': id => { state.daily.subs = state.daily.subs.filter(b => b.id !== id); openSheet('subs'); commit(); },
  refresh: () => refresh(),
  'bank-now': async (_, el) => { el.disabled = true; el.textContent = 'Checking…'; await syncBank(true); if (ui.sheet === 'bank') drawSheet(); },
  'button-now': async (_, el) => { el.disabled = true; el.textContent = 'Checking…'; await syncButton(true); if (ui.sheet === 'button') drawSheet(); },
  'button-off': () => { const old = button(); saveButton(null); ui.buttonErr = ''; sheet.close(); commit(); toast('Home Screen button disconnected', () => { saveButton(old); commit(); }); },
  'bank-new': () => openSheet('bank', 'new'),
  slice: id => { // changed in place, so the slices fade instead of being redrawn
    ui.slice = ui.slice === id ? '' : id; const tx = c.dailyStats(state, ui.month).tx.filter(t => !c.isIncome(t)), t = document.createElement('template'), box = $('.donut'), was = box.querySelector('b').textContent;
    t.innerHTML = donut(c.byCategory(tx), c.sum(tx)); box.querySelector('div').innerHTML = t.content.querySelector('div').innerHTML;
    box.querySelectorAll('[data-act=slice]').forEach(p => { p.classList.toggle('off', !!ui.slice && p.dataset.id !== ui.slice); p.classList.toggle('on', p.dataset.id === ui.slice); }); roll(box.querySelector('b'), was);
  },
  'bank-off': id => {
    const old = links(), x = old.find(l => l.id === id), fares = state.daily.cardFares; saveLinks(old.filter(l => l !== x)); if (!links().length) state.daily.cardFares = false;
    sheet.close(); commit(); toast(`${x.name} disconnected. Past entries are kept.`, () => { saveLinks(old); state.daily.cardFares = fares; commit(); });
  },
  'commute-off': () => { state.daily.commute.on = false; sheet.close(); commit(); toast('Auto-log is off. Past entries are kept.'); },
  undo: () => { hideToast(); undoFn?.(); undoFn = null; },
  month: n => { ui.dir = +n; ui.month = c.shiftMonth(ui.month, +n); ui.enter = 'month'; render(); },
  'pick-month': m => { ui.dir = m < ui.month ? -1 : 1; ui.month = m; ui.enter = 'month'; render(); },
  'see-cat': id => { ui.cat = id; ui.q = ''; ui.tab = 'activity'; ui.enter = 'tab'; render(); scrollTo(0, 0); },
  fav: id => { const f = state.favs.find(x => x.id === id); f.amount ? addTx({ date: today(), amount: f.amount, cat: f.cat, note: f.note, method: f.method }) : startAdd({ cat: f.cat, note: f.note, method: f.method }); },
  'start-today': () => { state.settings.start = today(); rebudget(); commit(); toast('Welcome to Germany. Your budget starts today.'); },
  pay: (id, el) => { const b = state.bills.find(x => x.id === id); if (!b.amount) return openSheet('bill', b); addTx({ date: today(), amount: b.amount, cat: b.cat, note: b.name, billId: b.id, billDue: el.dataset.due, trip: '' }, `${b.name} marked as paid`); },
  key: pressKey,
  cat: id => { const a = ui.add; a.cat = id; if (!a.id && c.parseAmount(a.str)) saveAdd(); else drawSheet(); },
  'save-tx': saveAdd,
  'add-method': () => { ui.add.method = ui.add.method === 'cash' ? 'card' : 'cash'; drawSheet(); },
  'add-budget': () => { const a = ui.add; a.budget = !(a.budget ?? c.defaultInBudget(a.cat || 'other', a.date, state.settings)); drawSheet(); },
  'add-split': () => { ui.add.split = ui.add.split ? null : { with: [], paidBy: 'me' }; drawSheet(); },
  'split-who': p => { const w = ui.add.split.with, i = w.indexOf(p); i < 0 ? w.push(p) : w.splice(i, 1); drawSheet(); },
  'split-new': () => { const n = prompt('Who are you splitting with?')?.trim().slice(0, 24); if (n) { addPerson(n); if (!ui.add.split.with.includes(n)) ui.add.split.with.push(n); drawSheet(); } },
  'del-tx': () => {
    if (ui.add.daily) { const t = state.daily.tx.find(x => x.id === ui.add.id); sheet.close(); state.daily.tx = state.daily.tx.filter(x => x !== t); commit(); return toast('Entry deleted', () => { state.daily.tx.push(t); commit(); }); }
    const t = state.tx.find(x => x.id === ui.add.id); sheet.close(); state.tx = state.tx.filter(x => x !== t); commit(); toast('Expense deleted', () => { state.tx.push(t); commit(); });
  },
  'make-fav': () => {
    if (ui.add.daily) { const t = state.daily.tx.find(x => x.id === ui.add.id); state.daily.favs.push({ id: uid(), note: t.note || catById(t.cat).name, amount: t.amount, cat: t.cat }); commit(); return toast('Added to your quick buttons'); }
    const t = state.tx.find(x => x.id === ui.add.id); if (t.amount <= 0) return; state.favs.push({ id: uid(), note: t.note || catById(t.cat).name, amount: c.mine(t), cat: t.cat, method: t.method }); commit(); toast('Added to your quick buttons');
  },
  'del-fav': id => { const b = favHome(), old = b.favs; b.favs = old.filter(f => f.id !== id); sheet.close(); commit(); toast('Quick button deleted', () => { b.favs = old; commit(); }); },
  pfand: (id, el) => { state.pfand[id] = Math.max(0, state.pfand[id] + +el.dataset.n); commit(); sheet.querySelector(`[data-id="${id}"][data-n="${el.dataset.n}"]`)?.focus(); },
  'pfand-back': how => {
    const old = { ...state.pfand }, total = PFAND.reduce((n, p) => n + p.value * old[p.id], 0);
    state.pfand = { single: 0, reuse: 0, beer: 0 }; sheet.close();
    if (how === 'cash') { const t = addTx({ date: today(), amount: -total, cat: 'groceries', note: 'Pfand refund', method: 'cash', trip: '' }, `${eur(total)} back in your pocket`); undoFn = () => { state.tx = state.tx.filter(x => x.id !== t.id); state.pfand = old; commit(); }; }
    else { commit(); toast('Pfand cleared', () => { state.pfand = old; commit(); }); }
  },
  bill: id => openSheet('bill', state.bills.find(b => b.id === id) || {}),
  'bill-preset': i => openSheet('bill', { ...BILL_PRESETS[i] }),
  'del-bill': id => { const b = state.bills.find(x => x.id === id); state.bills = state.bills.filter(x => x !== b); openSheet('bills'); commit(); },
  trip: id => openSheet('trip', state.trips.find(t => t.id === id) || {}),
  'del-trip': id => { if (!confirm('Delete this trip? Its expenses are kept.')) return; state.trips = state.trips.filter(t => t.id !== id); state.tx.forEach(t => { if (t.trip === id) t.trip = ''; }); openSheet('trips'); commit(); },
  check: id => { state.checklist[id] ? delete state.checklist[id] : state.checklist[id] = today(); commit(); sheet.querySelector(`.check[data-id="${id}"]`)?.focus(); },
  'check-cost': id => { const i = CHECKLIST.find(x => x.id === id); startAdd({ str: i.cost ? (i.cost / 100).toFixed(2).replace('.', ',') : '', cat: i.cat, note: i.label.slice(0, 40) }); },
  settle: p => openSheet('settle', p),
  settled: method => { const p = ui.arg; state.settlements.push({ id: uid(), person: p, amount: c.balances(state)[p], date: today(), method }); openSheet('people'); commit(); },
  'del-person': p => {
    if (state.tx.some(t => t.split && (t.split.paidBy === p || t.split.with.includes(p)))) return toast(`${p} is part of saved expenses and can’t be removed`);
    state.people = state.people.filter(x => x !== p); commit();
  },
  backup: async () => { const prev = state.settings.lastBackup; state.settings.lastBackup = today(); if (await shareFile(`zahlen-backup-${today()}.json`, JSON.stringify(state), 'application/json')) { commit(); toast('Backup created'); } else { state.settings.lastBackup = prev; } },
  csv: () => shareFile(`zahlen-${today()}.csv`, '\ufeff' + c.toCsv(state), 'text/csv'),
  restore: () => $('#file').click(),
  theme: (id, el) => { state.settings.theme = id; save(); setTheme(); pressOnly(el); },
  mode: (id, el) => { state.settings.mode = id; save(); setTheme(); pressOnly(el); },
  'reset-ask': scope => openSheet('confirm', { scope, step: 1 }),
  'reset-go': () => {
    const { scope, step } = ui.arg;
    if (step === 1) return openSheet('confirm', { scope, step: 2 });
    if (scope === 'all') { state = c.freshState(); localStorage.removeItem(`${KEY}.damaged`); localStorage.removeItem(OLD_KEY); localStorage.removeItem(BANK_KEY); saveButton(null); if (save()) location.reload(); return; }
    state = scope === 'daily' ? c.clearDaily(state, today()) : c.clearHistory(state, today()); Object.assign(ui, { month: c.monthOf(today()), q: '', cat: '' });
    sheet.close(); commit(); toast('History cleared. You’re starting fresh.');
  },
  'rate-now': async (_, el) => {
    if (!navigator.onLine) return toast('You’re offline. The last saved rate is still in use.');
    const box = $('#rate'); el.disabled = true;
    if (box) box.value = box.defaultValue; // an unsaved edit gives way to the live rate
    const ok = await fetchRates(true); el.disabled = false;
    toast(ok ? `€1 is now ${state.settings.home === 'SGD' ? 'S$' : `${state.settings.home} `}${state.settings.rates[state.settings.home]}` : 'Couldn’t get the rate. The last saved one is still in use.');
  },
};
// Settings may hold unsaved edits, so update the pressed state without redrawing the sheet.
const pressOnly = el => {
  const all = [...el.parentElement.children], old = all.find(b => b.getAttribute('aria-pressed') === 'true'); all.forEach(b => b.setAttribute('aria-pressed', b === el));
  if (old && old !== el && el.closest('.seg')) move(el, { translate: [`${old.offsetLeft - el.offsetLeft}px 0`, '0 0'] }, 450, { pseudoElement: '::before' });
};
const favHome = () => ui.favDaily ? state.daily : state;
// Keeps the focus on the arrow just pressed, or on the other one at the end of the list.
const moved = (id, el) => { commit(); const all = [...sheet.querySelectorAll(`[data-act=${el.dataset.act}][data-id="${id}"]`)]; (all.find(b => b.dataset.n === el.dataset.n && !b.disabled) || all.find(b => !b.disabled)).focus({ preventScroll: true }); };
const addPerson = n => { if (!state.people.includes(n) && n !== 'me') state.people.push(n); save(); };
const rebudget = () => state.tx.forEach(t => { if (t.autoBudget) t.budget = c.defaultInBudget(t.cat, t.date, state.settings); });

const amountOf = (d, k) => c.parseAmount(d[k] || '') || 0;
function applySetup(d) {
  const s = state.settings, budget = amountOf(d, 'budget');
  if (!budget) { toast('Enter a monthly budget'); return false; }
  Object.assign(s, { budget, start: d.start, months: Math.min(24, Math.max(1, +d.months || 5)), city: d.city.trim(), region: d.region });
  rebudget(); return true;
}
const FORM = {
  dquick: (d, form) => {
    if (!d.q.trim()) return startDaily();
    const p = c.parseDaily(d.q, today(), state), income = !!p.cat?.startsWith('i-'); form.reset(); document.activeElement?.blur();
    if (!p.amount || !p.cat) return startDaily({ str: p.amount ? (p.amount / 100).toFixed(2) : '', note: p.note, date: p.date, income });
    addDaily({ date: p.date, amount: p.amount, cat: p.cat, note: p.note });
  },
  commute: d => {
    const k = state.daily.commute, fare = amountOf(d, 'fare'), days = [0, 1, 2, 3, 4, 5, 6].filter(n => d[`d${n}`]);
    if (!fare) return toast('Enter your usual fare');
    if (!days.length) return toast('Choose at least one day');
    if (!k.on) k.last = c.addDays(today(), -1);
    Object.assign(k, { on: true, fare, days, trips: Math.min(20, Math.max(1, Math.round(+d.trips) || 1)) });
    const n = syncCommute(); sheet.close(); commit(); toast(n ? 'Auto-log is on. Today’s fare is added.' : 'Auto-log is on');
  },
  bank: async (d, form) => {
    const url = d.url.trim(), key = d.key.trim(), btn = form.querySelector('.primary'), name = d.name.trim() || 'Card';
    if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url)) return toast('That link should start with script.google.com and end in /exec');
    if (links().some(l => l.url === url)) return toast('That script is already connected');
    btn.disabled = true; btn.textContent = 'Connecting…';
    const r = await askBank({ url, key }, Date.now() - 90 * 864e5, () => { btn.textContent = 'Still reading your emails…'; }); // the full 90 days, to spot subscriptions
    if (!r.ok) { btn.disabled = false; btn.textContent = 'Connect'; return toast(r.message); }
    const now = Date.now(); saveLinks([...links(), { id: uid(), name, url, key, from: d.from, last: now }]); keepFound(r.items);
    const n = c.importBank(state, r.items, now, { from: d.from, name }); if (ui.sheet === 'bank') sheet.close(); commit(); const k = c.subIdeas(state, today()).length; toast(`Connected. ${bankSummary(n)}${k ? ` ${plural(k, 'possible subscription')} found.` : ''}`);
  },
  button: async (d, form) => {
    const url = d.url.trim(), btn = form.querySelector('.primary');
    if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url)) return toast('That link should start with script.google.com and end in /exec');
    if (links().some(l => l.url === url)) return toast('That’s your bank script. The button needs its own.');
    btn.disabled = true; btn.textContent = 'Connecting…';
    const b = { url, key: d.key.trim(), last: 0, seen: [] }, r = await askButton(b);
    if (!r.ok) { btn.disabled = false; btn.textContent = 'Connect'; return toast(r.message); }
    ui.buttonErr = ''; saveButton(b); keepButton(r.items); if (ui.sheet === 'button') drawSheet(); renderIfIdle(); toast(`Connected. The button adds in ${buttonIn()}.`);
  },
  sub: d => {
    const amount = amountOf(d, 'amount'), b = ui.arg; if (!amount) return toast('Enter an amount');
    const next = { name: d.name.trim(), amount, cat: d.cat, day: Math.min(31, Math.max(1, Math.round(+d.day) || 1)) };
    b.id ? Object.assign(b, next) : state.daily.subs.push({ id: uid(), last: c.addDays(today(), -1), ...next });
    const n = syncCommute(); openSheet('subs'); commit(); toast(n ? 'Saved. Today’s payment is added.' : 'Subscription saved');
  },
  dsettings: d => { Object.assign(state.daily, { opening: amountOf(d, 'opening'), budget: amountOf(d, 'budget') }); sheet.close(); commit(); toast('Settings saved'); },
  quick: (d, form) => {
    if (!d.q.trim()) return startAdd();
    const p = c.parseQuick(d.q, today(), state.tx, { cats: c.allCats(state.settings, 'exchange') }); form.reset(); document.activeElement?.blur();
    if (!p.amount || !p.cat) return startAdd({ str: p.amount ? (p.amount / 100).toFixed(2).replace('.', ',') : '', cur: p.cur, note: p.note, cat: '', date: p.date, ...(p.method && { method: p.method }) });
    const amount = c.toEur(p.amount, p.cur, state.settings.rates);
    addTx({ date: p.date, amount, cat: p.cat, note: p.note, method: p.method || state.tx.at(-1)?.method || 'card', orig: p.cur === 'EUR' ? undefined : { cur: p.cur, amount: p.amount } });
  },
  bill: d => {
    const once = d.every === 'once', b = ui.arg, amount = amountOf(d, 'amount');
    if (!amount) return toast('Enter an amount');
    if (once && !d.date) return toast('Choose a due date');
    const next = { name: d.name.trim(), amount, cat: d.cat, every: d.every, day: Math.min(31, Math.max(1, +d.day || 1)), date: d.date };
    b.id ? Object.assign(b, next) : state.bills.push({ id: uid(), from: today(), ...next });
    openSheet('bills'); commit();
  },
  trip: d => {
    if (d.end < d.start) return toast('The last day is before the first day');
    const next = { name: d.name.trim(), budget: amountOf(d, 'budget'), start: d.start, end: d.end };
    ui.arg.id ? Object.assign(ui.arg, next) : state.trips.push({ id: uid(), ...next });
    openSheet('trips'); commit();
  },
  person: d => { const n = d.name.trim(); if (n) { addPerson(n); commit(); } },
  atm: d => {
    const amount = amountOf(d, 'amount'), fee = amountOf(d, 'fee'); if (!amount) return toast('Enter an amount');
    state.cash.push({ id: uid(), date: today(), amount }); sheet.close();
    if (fee) addTx({ date: today(), amount: fee, cat: 'admin', note: 'ATM fee', method: 'card' }, `${eur(amount)} added, ${eur(fee)} fee logged`); else { commit(); toast(`${eur(amount)} added to your wallet`); }
  },
  count: d => { const n = c.parseAmount(d.amount); if (n === null) return toast('Enter an amount'); state.cash.push({ id: uid(), date: today(), amount: n - c.wallet(state), adjust: true }); commit(); toast('Balance updated'); },
  fav: d => {
    const f = ui.arg, list = favHome().favs, next = { note: d.note.trim(), amount: amountOf(d, 'amount'), cat: d.cat, method: d.method };
    if (!next.note) return toast('Enter a name');
    if (d.amount.trim() && !next.amount) return toast('Enter an amount, or leave it empty');
    f.id ? Object.assign(list.find(x => x.id === f.id), next) : list.push({ id: uid(), ...next });
    ui.back = true; openSheet('favs'); commit(); toast(f.id ? 'Quick button saved' : `${next.note} is on your home screen`);
  },
  cat: d => {
    const kind = ui.catKind, k = ui.arg, name = d.name.trim(), s = state.settings; if (!name) return toast('Enter a name');
    if (c.allCats(s, kind).some(x => x.id !== k.id && c.norm(x.name) === c.norm(name))) return toast(`You already have a category called ${name}`);
    const id = k.id || `${kind === 'daily' ? 'd' : 'e'}-${uid()}`, words = d.words.split(',').map(w => w.trim()).filter(Boolean).join(',');
    c.saveCat(s, kind, id, { name, icon: d.icon, words, ...(kind === 'daily' ? { color: d.color } : { outside: !d.counts }) });
    s.cats[kind].find(x => x.id === id).on = id === c.spare(kind) || !!d.on; rebudget();
    ui.back = true; if (ui.add && !k.id && d.on) { ui.add.cat = id; openSheet(ui.add.daily ? 'dadd' : 'add'); } else openSheet('cats'); // a new one is chosen straight away for the entry being added
    commit(); toast(k.id ? 'Category saved' : `${name} added`);
  },
  settings: (d, form) => {
    const edited = form.rate.value !== form.rate.defaultValue;
    if (!applySetup(d)) return;
    const s = state.settings, rate = Number(d.rate.replace(',', '.'));
    if (d.home === s.home && edited && rate > 0) { s.rates[s.home] = rate; s.manualRate = true; }
    if (d.home !== s.home) { s.home = d.home; s.manualRate = false; }
    sheet.close(); commit(); toast('Settings saved'); syncButton();
  },
  welcome: d => {
    if (!applySetup(d)) return;
    const rent = amountOf(d, 'rent'); if (rent) state.bills.push({ id: uid(), name: 'Rent (Miete)', amount: rent, cat: 'home', every: 'month', day: 1, from: today() });
    for (const p of BILL_PRESETS) if (d[`bill-${p.key}`]) state.bills.push({ id: uid(), name: p.name, amount: p.amount, cat: p.cat, every: 'month', day: p.day, from: today() });
    state.settings.ready = true; sheet.close(); commit(); navigator.storage?.persist?.();
  },
};

const order = t => [...document.querySelectorAll('nav [data-tab]:not([hidden])')].findIndex(b => b.dataset.tab === t);
function showTab(tab) {
  if (tab === ui.tab) scrollTo({ top: 0, behavior: 'smooth' });
  ui.dir = Math.sign(order(tab) - order(ui.tab)) || 1; gesture($(`nav [data-tab=${tab}]`));
  Object.assign(ui, { tab, q: '', cat: '', slice: '', month: c.monthOf(today()) });
  if (/^(today|daily)$/.test(tab)) { state.settings.tab = tab; save(); } // reopen where they left off
  ui.enter = 'tab'; render(); scrollTo(0, 0); shrink(false);
}
document.addEventListener('click', e => {
  const tab = e.target.closest('[data-tab]');
  if (tab) return showTab(tab.dataset.tab);
  if (e.target === sheet) { const r = sheet.getBoundingClientRect(); if (e.clientY < r.top || e.clientX < r.left || e.clientX > r.right) return closeSheet(); }
  const el = e.target.closest('[data-act]');
  if (el && !el.disabled) ACT[el.dataset.act]?.(el.dataset.id, el);
});
const relist = () => { const l = $('#list'), was = before(l); l.innerHTML = everyday() ? dailyList() : activityList(); after(l, was); };
document.addEventListener('submit', e => { e.preventDefault(); FORM[e.target.dataset.form]?.(Object.fromEntries(new FormData(e.target)), e.target); });
document.addEventListener('input', e => {
  if (e.target.id === 'search') { ui.q = e.target.value; relist(); }
  if (e.target.form?.dataset.form === 'fav') { const d = Object.fromEntries(new FormData(e.target.form)); $('#favlook').innerHTML = favLook({ ...d, amount: amountOf(d, 'amount') }); if (e.target.name === 'cat') move($('#favlook .ic'), { scale: [.5, 1], rotate: ['-25deg', '0deg'] }, 480, { easing: 'lively' }); }
  if (e.target.form?.dataset.form === 'cat') { $('#catlook').innerHTML = catLook(Object.fromEntries(new FormData(e.target.form))); if (e.target.type === 'radio') move($('#catlook .chip-ic'), { scale: [.6, 1] }, 480, { easing: 'lively' }); }
  if (e.target.dataset.add === 'note') ui.add.note = e.target.value;
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'catfilter') { ui.cat = t.value; relist(); }
  if (t.dataset.set === 'region') { state.settings.region = t.value; commit(); }
  const k = t.dataset.add;
  if (k && k !== 'note') {
    if (k === 'paidBy') ui.add.split.paidBy = t.value;
    else if (k !== 'date' || t.value) { ui.add[k] = t.value; if (k === 'date' && !ui.add.id) ui.add.trip = activeTrip(t.value); }
    drawSheet();
  }
});
document.addEventListener('keydown', e => {
  if (!/^d?add$/.test(ui.sheet) || /INPUT|SELECT/.test(e.target.tagName)) return;
  const k = e.key === 'Backspace' ? '⌫' : e.key;
  if (/^[\d.,⌫]$/.test(k)) { e.preventDefault(); pressKey(k); }
});

/* Swipe a sheet down to close it. The page behind comes forward with the finger, and a quick flick is enough. */
let drag = null;
// Set on the two things that move, not on the whole page, so nothing else is recalculated while the finger moves.
function pull(p) { main.style.scale = p && !calm() ? .95 + .05 * p : ''; p ? sheet.style.setProperty('--pull', p) : sheet.style.removeProperty('--pull'); }
sheet.addEventListener('touchstart', e => { drag = e.target.closest('.grab,.sheet-top') && ui.sheet !== 'welcome' ? { y: e.touches[0].clientY, h: sheet.offsetHeight, d: 0, v: 0, t: e.timeStamp } : null; for (const x of [sheet, root]) x.classList.toggle('drag', !!drag); }, { passive: true });
sheet.addEventListener('touchmove', e => {
  if (!drag) return;
  const d = e.touches[0].clientY - drag.y, ms = e.timeStamp - drag.t; if (ms > 0) drag.v = (d - drag.d) / ms;
  Object.assign(drag, { d, t: e.timeStamp }); sheet.style.transform = `translateY(${d < 0 ? -Math.sqrt(-d) : d}px)`; pull(Math.max(0, Math.min(1, d / drag.h)));
}, { passive: true });
const letGo = close => { for (const x of [sheet, root]) x.classList.remove('drag'); if (!drag) return; if (close && (drag.d > 110 || (drag.d > 20 && drag.v > .5))) closeSheet(); else { sheet.style.transform = ''; pull(0); } drag = null; };
sheet.addEventListener('touchend', () => letGo(true)); sheet.addEventListener('touchcancel', () => letGo(false));

/* Scrolling down shrinks the tab bar and brings a small title to the top. Light moves along the glass with the page. */
const dock = $('.dock'), edge = $('.edge'); let lastY = 0, turnY = 0, maxY = 0, lit = 0;
// The page height is noted when it changes, because asking for it while scrolling holds the scroll up.
const measure = () => { maxY = root.scrollHeight - innerHeight; }; new ResizeObserver(measure).observe(main); addEventListener('resize', measure);
const shrink = on => dock.classList.toggle('small', on);
addEventListener('scroll', () => {
  const y = Math.max(0, Math.min(scrollY, maxY)); // ignores the bounce at either end
  if ((y > lastY) !== (lastY > turnY)) turnY = lastY;
  if (y < 40 || turnY - y > 24) shrink(false); else if (y > 90 && y - turnY > 40) shrink(true);
  lastY = y; edge.classList.toggle('show', y > 46); const turn = Math.round(y / 60) * 7 % 360; if (turn !== lit) dock.style.setProperty('--a', `${140 + (lit = turn)}deg`);
}, { passive: true });
dragLens($('nav'), $('.lens'), tab => tab && tab !== ui.tab ? showTab(tab) : placeLens(true));
// Holding a quick button opens it for editing
let hold = 0, held = 0;
document.addEventListener('pointerdown', e => {
  const b = e.target.closest('.favs [data-act$=fav]'); clearTimeout(hold); if (!b) return;
  const { clientX: x, clientY: y } = e, stop = () => { clearTimeout(hold); for (const n of ['pointerup', 'pointercancel']) removeEventListener(n, stop); removeEventListener('pointermove', far); }, far = m => { if (Math.hypot(m.clientX - x, m.clientY - y) > 10) stop(); };
  hold = setTimeout(() => { stop(); held = performance.now(); ui.favDaily = b.dataset.act === 'dfav'; ACT['edit-fav'](b.dataset.id); const up = () => { held = performance.now(); for (const n of ['pointerup', 'pointercancel']) removeEventListener(n, up); }; for (const n of ['pointerup', 'pointercancel']) addEventListener(n, up); }, 480);
  for (const n of ['pointerup', 'pointercancel']) addEventListener(n, stop); addEventListener('pointermove', far);
}, { passive: true });
document.addEventListener('click', e => { if (performance.now() - held < 90) { e.stopPropagation(); e.preventDefault(); } }, true);
document.addEventListener('contextmenu', e => { if (e.target.closest('.favs')) e.preventDefault(); });
document.addEventListener('pointerdown', e => { glow(e); if (e.target.closest('.hero') && !e.target.closest('button')) slosh($('.liquid')); }, { passive: true });

/* ---------- exchange rates, updates, day changes ---------- */
const rateNote = () => {
  const r = state.settings;
  if (r.manualRate) return 'Set by you, so it doesn’t update. Your bank’s rate may differ.';
  const at = r.rateChecked > 0 ? new Date(r.rateChecked) : null;
  const when = at ? `, checked ${dayName(c.iso(at)).replace(/^(Today|Yesterday)$/, m => m.toLowerCase())} at ${at.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` : '';
  return `Rate from ${dt(r.rateDate, { day: 'numeric', month: 'long' })}${when}. Updates by itself while you’re online. Your bank’s rate may differ.`;
};
let fetching = null;
// Resolves to true once new rates are saved. Offline or on any error, the last saved rates stay in use.
function fetchRates(force) {
  if (!navigator.onLine || (!force && !c.ratesDue(state.settings, Date.now()))) return Promise.resolve(false);
  return fetching ||= loadRates(force).finally(() => { fetching = null; });
}
async function loadRates(force) {
  try {
    const r = await fetch(`https://api.frankfurter.dev/v2/rates?base=EUR&quotes=${TRAVEL_CURS.slice(1).join(',')}`, { cache: 'no-cache', signal: AbortSignal.timeout(10000) });
    if (!r.ok) return false;
    const list = (await r.json()).filter(x => TRAVEL_CURS.includes(x.quote) && x.rate > 0), s = state.settings;
    if (!list.some(x => x.quote === s.home) || (s.manualRate && !force)) return false;
    for (const x of list) s.rates[x.quote] = x.rate;
    s.rateDate = list.map(x => x.date).sort().pop(); s.rateChecked = Date.now(); s.manualRate = false; save();
    showRates();
    return true;
  } catch { return false; }
}
// Refresh what's on screen without wiping anything being typed.
function showRates() {
  ui.stale = true;
  const box = sheet.querySelector('[name=rate]');
  if (box) {
    if (box.value === box.defaultValue) box.value = box.defaultValue = state.settings.rates[state.settings.home];
    $('#ratenote').textContent = rateNote();
  }
  renderIfIdle();
}
function renderIfIdle() {
  ui.stale = true;
  if (!ui.sheet && !main.querySelector('[name=q]')?.value && !/INPUT|SELECT/.test(document.activeElement?.tagName)) render();
}
/* ---------- card payments ---------- */
const bankSummary = n => `${n.added ? `${plural(n.added, 'payment')} added.` : 'No new payments.'}${n.foreign ? ` ${plural(n.foreign, 'payment')} in other currencies must be added by hand.` : ''}`;
// A script reads up to 100 new emails at a time and says when there are more, so it's asked again until it's done.
async function askBank(link, since, onMore, tries = 6) {
  const r = await askOnce(link, since); if (!r.more) return r;
  if (tries < 2) return { message: 'There are many emails to read. Wait a minute, then check again to carry on.' };
  onMore?.(); await new Promise(f => setTimeout(f, 4000));
  return askBank(link, since, onMore, tries - 1);
}
async function askOnce({ url, key }, since) {
  if (!navigator.onLine) return { message: 'You’re offline. Try again when you’re connected.' };
  try {
    // Sent as plain text, because Google's scripts can't answer the check browsers make before sending JSON.
    const r = await fetch(url, { method: 'POST', body: JSON.stringify({ key, since }), credentials: 'omit', signal: AbortSignal.timeout(60000) }), j = await r.json();
    if (j.ok && Array.isArray(j.items)) return j;
    return { more: j.error === 'more', message: j.error === 'key' ? 'The private key doesn’t match' : 'Your script couldn’t read your emails. Wait a minute, then try again.' };
  } catch { return { message: 'Couldn’t reach your script. Check the link and that access is set to Anyone.' }; }
}
const keepFound = items => { const d = state.daily, had = new Set(d.found.map(f => f.key)); d.found.push(...c.findRecurring(items.filter(p => p.kind !== 'in').map(p => ({ ...p, note: c.shopName(p.shop) }))).filter(f => !had.has(f.key))); };
let bankBusy = null;
// Only one check runs at a time. If you ask during an automatic one, yours follows it, so there's always an answer.
function syncBank(force) {
  if (bankBusy) return force ? bankBusy.then(() => syncBank(true)) : bankBusy;
  const due = links().filter(l => { const age = Date.now() - l.last; return force || !(age >= 0 && age < 15e3); });
  if (!state.daily.auto || !due.length || (!force && !navigator.onLine)) return Promise.resolve();
  return bankBusy = checkBank(due, force).finally(() => { bankBusy = null; });
}
async function checkBank(due, force) {
  // Look back 3 days before the last check, in case an email arrived late.
  const got = await Promise.all(due.map(async l => [l, await askBank(l, l.last ? l.last - 3 * 864e5 : Date.parse(`${l.from}T00:00`), () => force && toast('Still reading your emails…'))]));
  if (!state.daily.auto) return;
  const n = { added: 0, foreign: 0 }, now = Date.now(), was = localStorage.getItem(KEY) + JSON.stringify(ui.bankErr); let bad = '';
  for (const [l, r] of got) {
    const live = links(), mine = live.find(x => x.id === l.id); if (!mine) continue; // disconnected meanwhile
    ui.bankErr[l.id] = r.ok ? '' : r.message;
    if (!r.ok) { bad ||= `${l.name}: ${r.message}`; continue; }
    const one = c.importBank(state, r.items, now, mine); n.added += one.added; n.foreign += one.foreign; mine.last = now; saveLinks(live);
  }
  save(); if (localStorage.getItem(KEY) + JSON.stringify(ui.bankErr) !== was) renderIfIdle(); // most checks find nothing, so the screen stays as it is
  if (n.added || n.foreign || (force && !bad)) toast(bankSummary(n)); else if (force) toast(bad);
}
/* ---------- Home Screen button ---------- */
// Tells the button's script which mode the app is in and which expenses are saved, and gets the new ones.
async function askButton({ url, key }, done = []) {
  if (!navigator.onLine) return { message: 'You’re offline. Try again when you’re connected.' };
  const mode = { use: state.settings.use, start: state.settings.start, tz: Intl.DateTimeFormat().resolvedOptions().timeZone };
  try {
    const r = await fetch(url, { method: 'POST', body: JSON.stringify({ key, sync: true, mode, done }), credentials: 'omit', signal: AbortSignal.timeout(30000) }), j = await r.json();
    return j.ok && Array.isArray(j.items) ? j : { message: j.error === 'key' ? 'The private key doesn’t match' : 'The script couldn’t answer. Try again in a minute.' };
  } catch { return { message: 'Couldn’t reach your script. Check the link and that access is set to Anyone.' }; }
}
// The script deletes an expense only after it's saved here, so none is lost if the connection drops.
function keepButton(items) {
  const b = button(), added = c.importQuick(state, items, b.seen), ids = items.map(p => p?.id).filter(id => typeof id === 'string');
  if (added.length && !save()) { state = load(); return []; }
  saveButton({ ...b, last: Date.now(), seen: [...new Set([...b.seen, ...ids])].slice(-300) }); if (ids.length) askButton(b, ids);
  return added;
}
let buttonBusy = null, buttonAgain = false;
function syncButton(force) {
  if (!button() || (!force && !navigator.onLine)) return;
  if (buttonBusy) { buttonAgain = true; return buttonBusy; } // the mode may have changed since that one was sent
  return buttonBusy = collect(force).finally(() => { buttonBusy = null; if (buttonAgain) { buttonAgain = false; syncButton(); } });
}
async function collect(force) {
  const b = button(), r = await askButton(b); if (button()?.url !== b.url) return; // disconnected meanwhile
  ui.buttonErr = r.ok ? '' : r.message; const added = r.ok ? keepButton(r.items) : [];
  if (added.length) { renderIfIdle(); toast(added.length === 1 ? `${money(added[0].amount, added[0].cur)} added from your Home Screen` : `${plural(added.length, 'expense')} added from your Home Screen`); }
  else if (force) toast(r.ok ? 'Nothing new to collect' : r.message);
}
/* ---------- checking for new payments by hand ---------- */
const spin = on => root.classList.toggle('checking', on);
let refreshing = null;
function refresh() {
  return refreshing ||= (async () => {
    spin(true); const least = new Promise(f => setTimeout(f, 700)); // long enough to be seen
    if (!navigator.onLine) toast('You’re offline. Try again when you’re connected.');
    else { syncButton(); const rates = fetchRates(); if (state.daily.auto && links().length) await syncBank(true); else { await rates; toast(links().length ? 'Auto tracking is off, so bank emails aren’t checked' : 'Up to date'); } }
    await least;
  })().finally(() => { refreshing = null; spin(false); });
}
// Pull down at the top of a screen. Only in the installed app, because Safari already reloads the page that way.
const puller = $('.pull'), FAR = 120; let tug = null;
const settle = y => { puller.classList.add('go'); puller.style.translate = `0 ${y}rem`; puller.style.opacity = y ? 1 : 0; puller.classList.remove('ready'); };
addEventListener('touchstart', e => { tug = installed && !ui.sheet && !refreshing && scrollY <= 0 && e.touches.length === 1 && !e.target.closest('.dock, #install, input, select') ? { x: e.touches[0].clientX, y: e.touches[0].clientY, d: 0, on: false } : null; }, { passive: true });
addEventListener('touchmove', e => {
  if (!tug) return;
  const d = tug.d = e.touches[0].clientY - tug.y;
  if (!tug.on) { if (Math.abs(e.touches[0].clientX - tug.x) > Math.max(8, d) || d < -8 || scrollY > 0) { tug = null; return; } if (d < 12) return; tug.on = true; puller.classList.remove('go'); }
  const p = Math.max(0, Math.min(1, d / FAR)); puller.style.translate = `0 ${p * 4.2 + Math.max(0, d - FAR) / 160}rem`; puller.style.opacity = p; puller.firstElementChild.style.rotate = `${p * 300}deg`; puller.classList.toggle('ready', p === 1);
}, { passive: true });
const release = go => { const t = tug; tug = null; if (!t?.on) return; if (go && t.d >= FAR) { settle(3.8); refresh().finally(() => settle(0)); } else settle(0); };
addEventListener('touchend', () => release(true)); addEventListener('touchcancel', () => release(false));
// While Zahlen is on screen, new payments are looked for every half a minute.
setInterval(() => { if (!document.hidden) syncBank(); }, 3e4);
setInterval(() => fetchRates(), 15 * 6e4);
addEventListener('online', () => { fetchRates(); syncBank(); syncButton(); });
// The refresh button turns while the check on opening runs, so it's clear when the figures are up to date.
const checkOnOpen = () => { if (!refreshing) { spin(true); syncBank().finally(() => { if (!refreshing) spin(false); }); } };
let shownDay = today();
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  const added = syncCommute();
  if (added || shownDay !== today()) { shownDay = today(); ui.month = c.monthOf(shownDay); render(); }
  fetchRates(); checkOnOpen(); syncButton();
});
addEventListener('storage', e => { if (e.key === KEY) { state = load(); setTheme(); render(); } });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', setTheme);

const iphone = /iPhone|iPad/.test(navigator.userAgent);
$('#new').innerHTML = ic('plus'); puller.innerHTML = ic('refresh-cw');
document.addEventListener('touchstart', () => {}, { passive: true }); // iPhones only show pressed states on pages that listen for touches
new ResizeObserver(() => placeLens()).observe($('nav'));
document.querySelectorAll('nav [data-icon]').forEach(b => b.insertAdjacentHTML('afterbegin', ic(b.dataset.icon)));
syncCommute();
setTheme();
ui.enter = 'tab'; render();
if (iphone && !installed && !state.settings.ready) $('#install').hidden = false;
else if (!state.settings.ready) openSheet('welcome');
$('#skip-install').addEventListener('click', () => { $('#install').hidden = true; openSheet('welcome'); });
fetchRates();
checkOnOpen(); syncButton();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
