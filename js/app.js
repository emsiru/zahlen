import * as c from './core.js';
import { CATS, catById, STATES, THEMES, BILL_PRESETS, CHECKLIST, PFAND, TRAVEL_CURS } from './data.js';
import { ICONS } from './icons.js';

const KEY = 'zahlen.v1', OLD_KEY = 'pfennig.v1', VERSION = '1.3';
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
const money = (cents, cur) => {
  const sign = cents < 0 ? '−' : '', n = (Math.abs(cents) / 100).toLocaleString('en-SG', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return sign + ({ EUR: '€', SGD: 'S$', GBP: '£' }[cur] || `${cur} `) + n;
};
const eur = v => money(v, 'EUR');
const eur0 = v => eur(Math.round(v / 100) * 100).replace('.00', '');
const home = v => `≈ ${money(Math.round(v * state.settings.rates[state.settings.home]), state.settings.home)}`;
const dt = (s, o) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12).toLocaleDateString('en-GB', o); };
const dayName = d => d === today() ? 'Today' : d === c.addDays(today(), -1) ? 'Yesterday' : d === c.addDays(today(), 1) ? 'Tomorrow' : dt(d, { weekday: 'short', day: 'numeric', month: 'short' });
const monthName = (ym, o = { month: 'long', year: 'numeric' }) => dt(`${ym}-01`, o);
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

/* ---------- ui state ---------- */
const ui = { tab: 'today', month: c.monthOf(today()), q: '', cat: '', sheet: null, arg: null, add: null, lastSafe: null };

/* ---------- shared pieces ---------- */
const row = (icon, title, sub, end, act, id = '') => `<button class="row" data-act="${act}" data-id="${esc(id)}">${icon ? `<span class="chip-ic">${ic(icon)}</span>` : ''}<span class="grow"><b>${esc(title)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span>${end === undefined ? ic('chevron-right', 'dim') : `<span class="end">${end}</span>`}</button>`;
const txRow = t => {
  const trip = state.trips.find(x => x.id === t.trip);
  const sub = [t.note ? catById(t.cat).name : '', t.method === 'cash' ? 'Cash' : '', t.split ? `Split of ${eur(t.amount)}` : '', trip?.name, t.orig ? money(t.orig.amount, t.orig.cur) : ''].filter(Boolean).join(' · ');
  return row(catById(t.cat).icon, t.note || catById(t.cat).name, sub, `<b class="num">${eur(c.mine(t))}</b>`, 'edit', t.id);
};
const empty = (icon, title, text, btn = '') => `<div class="empty">${ic(icon)}<b>${title}</b><p>${text}</p>${btn}</div>`;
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
    <h2 class="big num" id="safe" data-v="${Math.abs(value)}">${eur(Math.abs(value))}</h2>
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
  const s = state.settings, pf = PFAND.reduce((n, p) => n + p.value * state.pfand[p.id], 0);
  const stale = state.tx.length >= 10 && (!s.lastBackup || c.daysBetween(s.lastBackup, t) >= (installed ? 14 : 7));
  return `<header class="top"><div><small>${dt(t, { weekday: 'long', day: 'numeric', month: 'long' })}</small><h1>${s.city ? esc(s.city) : 'Today'}</h1></div><button class="round" data-act="open" data-id="settings" aria-label="Settings">${ic('settings')}</button></header>
  ${hero()}
  <form class="quick" data-form="quick"><input name="q" type="text" autocomplete="off" autocapitalize="off" enterkeyhint="done" aria-label="Quick add" placeholder="Try “rewe 23,40”"><button class="round solid" aria-label="Add from text">${ic('check')}</button></form>
  <div class="favs" role="group" aria-label="Favourites">${state.favs.map(f => `<button class="pill" data-act="fav" data-id="${f.id}">${ic(catById(f.cat).icon)}${esc(f.note)} <span class="num dim">${eur(f.amount)}</span></button>`).join('')}<button class="pill dim" data-act="open" data-id="favs">Edit</button></div>
  ${closureCard()}
  ${stale ? `<button class="notice" data-act="backup">${ic('download')}<span><b>Back up your expenses</b><small>They exist only on this phone. Save a copy to Files or iCloud.</small></span></button>` : ''}
  ${bills.length ? `<h2 class="h">Bills due</h2><div class="card">${bills.map(({ bill: b, due }) => `<div class="row static"><span class="chip-ic">${ic(catById(b.cat).icon)}</span><span class="grow"><b>${esc(b.name)}</b><small>${due < t ? 'Was due ' : 'Due '}${dayName(due).replace(/^(Today|Tomorrow|Yesterday)$/, m => m.toLowerCase())} · ${eur(b.amount)}</small></span><button class="pill" data-act="pay" data-id="${b.id}" data-due="${due}">Paid</button></div>`).join('')}</div>` : ''}
  <h2 class="h">Today’s expenses</h2>
  <div class="card">${list.length ? list.map(txRow).join('') : empty('receipt-text', 'Nothing logged today', 'Tap + or a favourite to add an expense.')}</div>
  ${pf ? `<button class="notice" data-act="open" data-id="pfand">${ic('milk')}<span><b>${eur(pf)} in Pfand to claim</b><small>Return your bottles at any supermarket machine.</small></span></button>` : ''}`;
}

/* ---------- Activity ---------- */
function activityList() {
  const q = c.norm(ui.q);
  const list = state.tx.filter(t => c.monthOf(t.date) === ui.month && (!ui.cat || t.cat === ui.cat) && (!q || c.norm(`${t.note} ${catById(t.cat).name}`).includes(q))).sort(latest);
  if (!list.length) return `<div class="card">${empty('search', ui.q || ui.cat ? 'No matching expenses' : 'No expenses this month', ui.q || ui.cat ? 'Try another word or category.' : 'Expenses you add will appear here by day.')}</div>`;
  const days = Object.groupBy ? Object.groupBy(list, t => t.date) : list.reduce((o, t) => ((o[t.date] ||= []).push(t), o), {});
  return `<p class="total">${plural(list.length, 'expense')} · <b class="num">${eur(c.sum(list))}</b></p>` + Object.entries(days).map(([d, ts]) => `<h2 class="h split">${dayName(d)}<span class="num">${eur(c.sum(ts))}</span></h2><div class="card">${ts.map(txRow).join('')}</div>`).join('');
}
const monthNav = () => `<div class="month"><button class="round" data-act="month" data-id="-1" aria-label="Previous month">${ic('chevron-left')}</button><b aria-live="polite">${monthName(ui.month)}</b><button class="round" data-act="month" data-id="1" aria-label="Next month">${ic('chevron-right')}</button></div>`;
const viewActivity = () => `<header class="top"><h1>Activity</h1></header>${monthNav()}
  <div class="filters"><label class="search">${ic('search')}<input type="search" id="search" aria-label="Search expenses" placeholder="Search" value="${esc(ui.q)}"></label>
  <select id="catfilter" aria-label="Category"><option value="">All categories</option>${CATS.map(k => `<option value="${k.id}" ${ui.cat === k.id ? 'selected' : ''}>${k.name}</option>`).join('')}</select></div>
  <div id="list">${activityList()}</div>`;

/* ---------- Insights ---------- */
function meter(spent, budget) {
  const p = budget ? spent / budget : 0, k = p > 1 ? 'crit' : p > .85 ? 'warn' : '';
  return `<div class="meter ${k}" role="img" aria-label="${Math.round(p * 100)}% of budget used"><i style="width:${Math.min(100, Math.max(0, p * 100))}%"></i></div><p class="split dim"><span>${k === 'crit' ? `${ic('circle-alert')} ${eur(spent - budget)} over` : `${eur(budget - spent)} left`}</span><span class="num">${Math.round(p * 100)}% used</span></p>`;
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
  <h2 class="h">By category</h2><div class="card bars">${cats.length ? cats.map(([id, v]) => `<button class="bar" data-act="see-cat" data-id="${id}">${ic(catById(id).icon)}<span class="grow"><span class="split"><span>${catById(id).name}</span><b class="num">${eur(v)}</b></span><i style="width:${Math.max(1, v / max * 100)}%"></i></span></button>`).join('') : empty('chart-column', 'No spending this month', 'Your categories will be ranked here.')}</div>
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

/* ---------- sheets ---------- */
const head = (title, back) => `<div class="grab" aria-hidden="true"></div><header class="sheet-top">${back ? `<button class="round" data-act="open" data-id="${back}" aria-label="Back">${ic('chevron-left')}</button>` : '<span></span>'}<h2>${esc(title)}</h2><button class="round" data-act="close" aria-label="Close">${ic('x')}</button></header>`;
const field = (label, input, hint = '') => `<label class="field"><span>${label}</span>${input}${hint ? `<small>${hint}</small>` : ''}</label>`;
const inp = (name, val = '', attrs = '') => `<input name="${name}" value="${esc(val)}" ${attrs}>`;
const amt = (name, cents, attrs = '') => inp(name, cents ? (cents / 100).toFixed(2) : '', `inputmode="decimal" placeholder="0,00" autocomplete="off" ${attrs}`);
const catSelect = v => `<select name="cat">${CATS.map(k => `<option value="${k.id}" ${k.id === v ? 'selected' : ''}>${k.name}</option>`).join('')}</select>`;

const SHEETS = {
  add() {
    const a = ui.add, s = state.settings, cents = c.parseAmount(a.str) || 0, e = c.toEur(cents, a.cur, s.rates), budget = a.budget ?? c.defaultInBudget(a.cat || 'other', a.date, s);
    const conv = a.cur === 'EUR' ? home(e) : `≈ ${eur(e)}`, trip = state.trips.find(t => t.id === a.trip);
    const over = (icon, label, control, on) => `<label class="pill over ${on ? 'on' : ''}">${ic(icon)}${esc(label)}${control}</label>`;
    return `${head(a.id ? 'Edit expense' : 'New expense')}
    <div class="amount"><label class="cur">${a.cur}<select data-add="cur" aria-label="Currency">${TRAVEL_CURS.map(k => `<option ${k === a.cur ? 'selected' : ''}>${k}</option>`).join('')}</select></label><output class="num ${cents ? '' : 'dim'}" id="amt" aria-live="polite">${esc(a.str || '0')}</output><small class="num" id="conv">${conv}</small></div>
    <input class="notein" data-add="note" aria-label="Note" placeholder="Note, e.g. Rewe" value="${esc(a.note)}" autocomplete="off" enterkeyhint="done">
    <div class="opts">${over('calendar-days', dayName(a.date), `<input type="date" data-add="date" value="${a.date}" aria-label="Date">`)}
      <button class="pill" data-act="add-method">${ic(a.method === 'cash' ? 'banknote' : 'credit-card')}${a.method === 'cash' ? 'Cash' : 'Card'}</button>
      <button class="pill ${budget ? 'on' : ''}" data-act="add-budget" aria-pressed="${budget}">${ic(budget ? 'check' : 'minus')}${budget ? 'In budget' : 'Outside budget'}</button>
      <button class="pill ${a.split ? 'on' : ''}" data-act="add-split" aria-pressed="${!!a.split}">${ic('users')}Split</button>
      ${state.trips.length ? over('luggage', trip ? trip.name : 'Trip', `<select data-add="trip" aria-label="Trip"><option value="">No trip</option>${state.trips.map(t => `<option value="${t.id}" ${t.id === a.trip ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select>`, trip) : ''}</div>
    ${a.split ? `<div class="splitbox"><div class="wrap">${state.people.map(p => `<button class="pill ${a.split.with.includes(p) ? 'on' : ''}" aria-pressed="${a.split.with.includes(p)}" data-act="split-who" data-id="${esc(p)}">${esc(p)}</button>`).join('')}<button class="pill dim" data-act="split-new">${ic('plus')}Person</button></div>
      ${a.split.with.length ? `<label class="split">Paid by<select data-add="paidBy"><option value="me">Me</option>${a.split.with.map(p => `<option ${p === a.split.paidBy ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select></label><p class="dim">Your share: <b class="num" id="share">${eur(c.splitShare(e, a.split.with.length).mine)}</b></p>` : '<p class="dim">Choose who shared this with you.</p>'}</div>` : ''}
    <div class="keys">${['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', '⌫'].map(k => `<button data-act="key" data-id="${k}" aria-label="${k === '⌫' ? 'Delete' : k === ',' ? 'Decimal comma' : k}">${k === '⌫' ? ic('delete') : k}</button>`).join('')}</div>
    <div class="cats" role="group" aria-label="${a.id ? 'Category' : 'Tap a category to save'}">${CATS.map(k => `<button class="${a.cat === k.id ? 'on' : ''}" aria-pressed="${a.cat === k.id}" data-act="cat" data-id="${k.id}" title="${k.name}">${ic(k.icon)}<span>${k.short || k.name}</span></button>`).join('')}</div>
    ${a.id || a.cat ? '<button class="primary" data-act="save-tx">Save expense</button>' : '<p class="dim center">Tap a category to save</p>'}
    ${a.id ? `<div class="two"><button class="secondary" data-act="make-fav">${ic('star')}Add to favourites</button><button class="secondary danger" data-act="del-tx">${ic('trash-2')}Delete</button></div>` : ''}`;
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
    return `${head(b.id ? 'Edit bill' : 'New bill', 'bills')}<form data-form="bill" class="card pad">${b.hint ? `<p class="dim">${b.hint}</p>` : ''}${field('Name', inp('name', b.name, 'required maxlength="40"'))}${field('Amount in euros', amt('amount', b.amount, 'required'))}${field('Category', catSelect(b.cat || 'other'))}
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
    return `${head('Favourites')}<p class="lead">One tap logs these for today.</p><div class="card">${state.favs.map(f => `<div class="row static"><span class="chip-ic">${ic(catById(f.cat).icon)}</span><span class="grow"><b>${esc(f.note)}</b><small>${eur(f.amount)} · ${f.method === 'cash' ? 'Cash' : 'Card'}</small></span><button class="round" data-act="del-fav" data-id="${f.id}" aria-label="Remove ${esc(f.note)}">${ic('x')}</button></div>`).join('')}</div>
    <form data-form="fav" class="card pad"><b>New favourite</b>${field('Name', inp('note', '', 'required maxlength="24"'))}${field('Amount', amt('amount', 0, 'required'))}${field('Category', catSelect('mensa'))}${field('Paid with', '<select name="method"><option value="card">Card</option><option value="cash">Cash</option></select>')}<button class="primary">Add favourite</button></form>`;
  },
  settings() {
    const s = state.settings;
    return `${head('Settings')}<div class="card pad"><b>Colour</b><div class="swatches" role="group" aria-label="Colour">${THEMES.map(([id, n]) => `<button data-act="theme" data-id="${id}" data-theme="${id}" aria-pressed="${s.theme === id}"><i>${ic('check')}</i><span>${n}</span></button>`).join('')}</div>
    <div class="seg" role="group" aria-label="Light or dark">${[['auto', 'Automatic'], ['light', 'Light'], ['dark', 'Dark']].map(([id, n]) => `<button data-act="mode" data-id="${id}" aria-pressed="${s.mode === id}">${n}</button>`).join('')}</div></div>
    <form data-form="settings" class="card pad">${setupFields()}${field('Home currency', `<select name="home">${TRAVEL_CURS.slice(1).map(k => `<option ${k === s.home ? 'selected' : ''}>${k}</option>`).join('')}</select>`)}
    <div class="field"><label for="rate"><span>${s.home} for €1</span></label><div class="inline"><input id="rate" name="rate" value="${s.rates[s.home]}" inputmode="decimal" aria-describedby="ratenote"><button type="button" class="pill" data-act="rate-now">Update now</button></div><small id="ratenote">${rateNote()}</small></div><button class="primary">Save settings</button></form>
    <h3>Your data</h3><div class="card">${row('download', 'Back up', s.lastBackup ? `Last saved ${dayName(s.lastBackup)}` : 'Not backed up yet', undefined, 'backup')}${row('upload', 'Restore a backup', 'Replaces what’s on this phone', undefined, 'restore')}${row('file-text', 'Export to spreadsheet', 'CSV for Excel or Numbers', undefined, 'csv')}</div>
    <button class="secondary danger" data-act="open" data-id="reset">${ic('trash-2')}Reset</button><p class="dim note">Zahlen ${VERSION}. Expenses stay on this phone. The app goes online only to update itself and fetch exchange rates.</p>`;
  },
  reset() {
    return `${head('Reset', 'settings')}<p class="lead">Your data exists only on this device. Save a backup first if you might want it again.</p>
    <div class="card">${row('download', 'Back up first', state.settings.lastBackup ? `Last saved ${dayName(state.settings.lastBackup)}` : 'Not backed up yet', undefined, 'backup')}</div>
    <h3>Choose what to reset</h3><div class="card">${row('receipt-text', 'Clear history', 'Deletes expenses, trips, cash, Pfand and shared costs. Keeps your settings, bills and favourites.', undefined, 'reset-ask', 'history')}${row('trash-2', 'Erase everything', 'Deletes your settings, bills and favourites too, then starts from the welcome screen.', undefined, 'reset-ask', 'all')}</div>`;
  },
  // The two steps swap button positions, so tapping twice by accident lands on the safe choice.
  confirm() {
    const { scope, step } = ui.arg, n = state.tx.length, all = scope === 'all';
    const go = `<button class="secondary danger" data-act="reset-go">${step === 1 ? 'Continue' : all ? 'Yes, erase everything' : 'Yes, clear history'}</button>`, keep = `<button class="${step === 1 ? 'secondary' : 'primary'}" data-act="close">Keep my data</button>`;
    return `${head(all ? 'Erase everything' : 'Clear history', 'reset')}<div class="card">${empty('circle-alert', step === 1 ? (all ? 'Erase all your data?' : 'Clear your history?') : 'Are you sure?', step === 1 ? `This deletes ${plural(n, 'expense')}${all ? ' and all your settings, bills and favourites' : ', plus your trips, cash, Pfand and shared costs'}.` : 'This is the last step. Without a backup, there’s no way to get this data back.')}<p class="dim center note steps">Step ${step} of 2</p></div>${step === 1 ? go + keep : keep + go}`;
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
const VIEWS = { today: viewToday, activity: viewActivity, insights: viewInsights, germany: viewGermany };
function render() {
  ui.stale = false;
  main.innerHTML = VIEWS[ui.tab]();
  document.querySelectorAll('nav [data-tab]').forEach(b => b.dataset.tab === ui.tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  const el = $('#safe');
  if (el) { const v = +el.dataset.v; if (ui.lastSafe !== null && ui.lastSafe !== v) tween(el, ui.lastSafe, v); ui.lastSafe = v; }
  if (ui.sheet) drawSheet();
}
function tween(el, from, to) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const t0 = performance.now(), step = now => { const p = Math.min(1, (now - t0) / 450); if (!el.isConnected) return; el.textContent = eur(Math.round(from + (to - from) * (1 - (1 - p) ** 3))); if (p < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
function drawSheet() { const y = sheet.scrollTop; sheet.innerHTML = SHEETS[ui.sheet](); sheet.scrollTop = y; }
function openSheet(name, arg = null) {
  ui.sheet = name; ui.arg = arg; sheet.dataset.name = name; drawSheet(); sheet.scrollTop = 0;
  if (!sheet.open) sheet.showModal();
  sheet.focus();
}
function closeSheet() { if (ui.sheet === 'welcome') return; sheet.close(); }
sheet.addEventListener('close', () => { ui.sheet = null; ui.add = null; sheet.innerHTML = ''; sheet.style.transform = ''; if (ui.stale) render(); });
sheet.addEventListener('cancel', e => { if (ui.sheet === 'welcome') e.preventDefault(); });

let toastTimer, undoFn;
function toast(msg, undo) {
  undoFn = undo; toastEl.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button data-act="undo">Undo</button>' : ''}`;
  if (toastEl.showPopover) { if (toastEl.matches(':popover-open')) toastEl.hidePopover(); toastEl.showPopover(); }
  clearTimeout(toastTimer); toastTimer = setTimeout(hideToast, undo ? 6000 : 3500);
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
  state.tx.push(x); commit();
  toast(msg || `${eur(c.mine(x))} saved to ${catById(x.cat).name}`, () => { state.tx = state.tx.filter(y => y.id !== x.id); commit(); });
  return x;
}
function saveAdd() {
  const a = ui.add, cents = c.parseAmount(a.str), old = state.tx.find(t => t.id === a.id), s = state.settings;
  if (!cents) return toast('Enter an amount first');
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
  else if (k === ',') { if (!s.includes(',')) s = (s || '0') + ','; }
  else if (/,\d\d$/.test(s) || (!s.includes(',') && s.length >= 6)) return;
  else s = s === '0' ? k : s + k;
  a.str = s;
  const cents = c.parseAmount(s) || 0, e = c.toEur(cents, a.cur, state.settings.rates);
  $('#amt').textContent = s || '0'; $('#amt').classList.toggle('dim', !cents);
  $('#conv').textContent = a.cur === 'EUR' ? home(e) : `≈ ${eur(e)}`;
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
    if (!confirm(`Replace everything on this phone with this backup? It has ${plural(next.tx.length, 'expense')}.`)) return;
    state = next; setTheme(); commit(); toast('Backup restored');
  } catch (err) { toast(err instanceof SyntaxError ? 'This file is not a Zahlen backup.' : err.message); }
});

/* ---------- actions ---------- */
const ACT = {
  open: id => openSheet(id), close: closeSheet, new: () => startAdd(), edit: editTx,
  undo: () => { hideToast(); undoFn?.(); undoFn = null; },
  month: n => { ui.month = c.shiftMonth(ui.month, +n); render(); },
  'pick-month': m => { ui.month = m; render(); },
  'see-cat': id => { ui.cat = id; ui.q = ''; ui.tab = 'activity'; render(); scrollTo(0, 0); },
  fav: id => { const f = state.favs.find(x => x.id === id); addTx({ date: today(), amount: f.amount, cat: f.cat, note: f.note, method: f.method }); },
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
  'del-tx': () => { const t = state.tx.find(x => x.id === ui.add.id); sheet.close(); state.tx = state.tx.filter(x => x !== t); commit(); toast('Expense deleted', () => { state.tx.push(t); commit(); }); },
  'make-fav': () => { const t = state.tx.find(x => x.id === ui.add.id); if (t.amount <= 0) return; state.favs.push({ id: uid(), note: t.note || catById(t.cat).name, amount: c.mine(t), cat: t.cat, method: t.method }); commit(); toast('Added to favourites'); },
  'del-fav': id => { state.favs = state.favs.filter(f => f.id !== id); commit(); },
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
    if (scope === 'all') { state = c.freshState(); localStorage.removeItem(`${KEY}.damaged`); localStorage.removeItem(OLD_KEY); if (save()) location.reload(); return; }
    state = c.clearHistory(state, today()); Object.assign(ui, { month: c.monthOf(today()), q: '', cat: '', lastSafe: null });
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
const pressOnly = el => [...el.parentElement.children].forEach(b => b.setAttribute('aria-pressed', b === el));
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
  quick: (d, form) => {
    if (!d.q.trim()) return startAdd();
    const p = c.parseQuick(d.q, today(), state.tx); form.reset(); document.activeElement?.blur();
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
  fav: d => { const amount = amountOf(d, 'amount'); if (!amount) return toast('Enter an amount'); state.favs.push({ id: uid(), note: d.note.trim(), amount, cat: d.cat, method: d.method }); commit(); },
  settings: (d, form) => {
    const edited = form.rate.value !== form.rate.defaultValue;
    if (!applySetup(d)) return;
    const s = state.settings, rate = Number(d.rate.replace(',', '.'));
    if (d.home === s.home && edited && rate > 0) { s.rates[s.home] = rate; s.manualRate = true; }
    if (d.home !== s.home) { s.home = d.home; s.manualRate = false; }
    sheet.close(); commit(); toast('Settings saved');
  },
  welcome: d => {
    if (!applySetup(d)) return;
    const rent = amountOf(d, 'rent'); if (rent) state.bills.push({ id: uid(), name: 'Rent (Miete)', amount: rent, cat: 'home', every: 'month', day: 1, from: today() });
    for (const p of BILL_PRESETS) if (d[`bill-${p.key}`]) state.bills.push({ id: uid(), name: p.name, amount: p.amount, cat: p.cat, every: 'month', day: p.day, from: today() });
    state.settings.ready = true; sheet.close(); commit(); navigator.storage?.persist?.();
  },
};

document.addEventListener('click', e => {
  const tab = e.target.closest('[data-tab]');
  if (tab) { ui.tab = tab.dataset.tab; if (ui.tab !== 'activity') ui.cat = ''; ui.q = ''; ui.month = c.monthOf(today()); render(); scrollTo(0, 0); return; }
  if (e.target === sheet) { const r = sheet.getBoundingClientRect(); if (e.clientY < r.top || e.clientX < r.left || e.clientX > r.right) return closeSheet(); }
  const el = e.target.closest('[data-act]');
  if (el && !el.disabled) ACT[el.dataset.act]?.(el.dataset.id, el);
});
document.addEventListener('submit', e => { e.preventDefault(); FORM[e.target.dataset.form]?.(Object.fromEntries(new FormData(e.target)), e.target); });
document.addEventListener('input', e => {
  if (e.target.id === 'search') { ui.q = e.target.value; $('#list').innerHTML = activityList(); }
  if (e.target.dataset.add === 'note') ui.add.note = e.target.value;
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'catfilter') { ui.cat = t.value; $('#list').innerHTML = activityList(); }
  if (t.dataset.set === 'region') { state.settings.region = t.value; commit(); }
  const k = t.dataset.add;
  if (k && k !== 'note') {
    if (k === 'paidBy') ui.add.split.paidBy = t.value;
    else if (k !== 'date' || t.value) { ui.add[k] = t.value; if (k === 'date' && !ui.add.id) ui.add.trip = activeTrip(t.value); }
    drawSheet();
  }
});
document.addEventListener('keydown', e => {
  if (ui.sheet !== 'add' || /INPUT|SELECT/.test(e.target.tagName)) return;
  const k = e.key === 'Backspace' ? '⌫' : e.key === '.' ? ',' : e.key;
  if (/^[\d,⌫]$/.test(k)) { e.preventDefault(); pressKey(k); }
});

/* swipe a sheet down to close it */
let drag = null;
sheet.addEventListener('touchstart', e => { drag = e.target.closest('.grab,.sheet-top') && ui.sheet !== 'welcome' ? { y: e.touches[0].clientY, d: 0 } : null; }, { passive: true });
sheet.addEventListener('touchmove', e => { if (drag) { drag.d = Math.max(0, e.touches[0].clientY - drag.y); sheet.style.transform = `translateY(${drag.d}px)`; } }, { passive: true });
sheet.addEventListener('touchend', () => { if (drag) { drag.d > 110 ? closeSheet() : sheet.style.transform = ''; drag = null; } });
sheet.addEventListener('touchcancel', () => { sheet.style.transform = ''; drag = null; });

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
  if (!ui.sheet && !main.querySelector('[name=q]')?.value && !/INPUT|SELECT/.test(document.activeElement?.tagName)) render();
}
setInterval(() => fetchRates(), 15 * 6e4);
addEventListener('online', () => fetchRates());
let shownDay = today();
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  if (shownDay !== today()) { shownDay = today(); ui.month = c.monthOf(shownDay); ui.lastSafe = null; render(); }
  fetchRates();
});
addEventListener('storage', e => { if (e.key === KEY) { state = load(); setTheme(); render(); } });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', setTheme);

const iphone = /iPhone|iPad/.test(navigator.userAgent);
$('#new').innerHTML = ic('plus');
document.querySelectorAll('nav [data-icon]').forEach(b => b.insertAdjacentHTML('afterbegin', ic(b.dataset.icon)));
setTheme();
render();
if (iphone && !installed && !state.settings.ready) $('#install').hidden = false;
else if (!state.settings.ready) openSheet('welcome');
$('#skip-install').addEventListener('click', () => { $('#install').hidden = true; openSheet('welcome'); });
fetchRates();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
