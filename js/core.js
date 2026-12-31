// Pure logic: no DOM, no storage. All money is integer euro cents; all dates are 'YYYY-MM-DD'.
import { KEYWORDS, DAILY_KEYWORDS, DEFAULT_RATES, TRAVEL_CURS, CATS, DCATS, ICATS, COLORS } from './data.js';

export const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const toDate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const addDays = (s, n) => { const d = toDate(s); d.setDate(d.getDate() + n); return iso(d); };
export const daysBetween = (a, b) => Math.round((toDate(b) - toDate(a)) / 864e5);
export const weekday = s => toDate(s).getDay();
export const monthOf = s => s.slice(0, 7);
export const monthEnd = ym => { const [y, m] = ym.split('-').map(Number); return `${ym}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`; };
export const shiftMonth = (ym, n) => { const [y, m] = ym.split('-').map(Number); return iso(new Date(y, m - 1 + n, 1, 12)).slice(0, 7); };
export function addMonths(s, n) {
  const ym = shiftMonth(monthOf(s), n), end = monthEnd(ym), day = s.slice(8);
  return day > end.slice(8) ? end : `${ym}-${day}`;
}

/* ---------- categories ---------- */
// settings.cats holds each list in the person's own order: { id, on } plus only what they changed or, for their own categories, everything.
const BUILT_IN = { exchange: CATS, daily: DCATS };
export const kindOf = id => /^d-/.test(id) ? 'daily' : 'exchange';
export const spare = kind => kind === 'daily' ? 'd-other' : 'other'; // always there, so every entry has somewhere to go
const freshCats = () => ({ exchange: CATS.map(k => ({ id: k.id, on: true })), daily: DCATS.map(k => ({ id: k.id, on: true })) });
const dress = (kind, x) => { const b = BUILT_IN[kind].find(k => k.id === x.id); return b ? { ...b, ...x, ...(x.name && { short: '' }) } : { own: true, icon: 'tag', ...(kind === 'daily' && { color: 'grey' }), ...x }; };
export const allCats = (settings, kind) => settings.cats[kind].map(x => dress(kind, x));
export const shownCats = (settings, kind) => allCats(settings, kind).filter(k => k.on);
export function catOf(settings, id) {
  if (/^i-/.test(id)) return ICATS.find(k => k.id === id) || ICATS.at(-1);
  const kind = kindOf(id), l = settings.cats[kind];
  return dress(kind, l.find(x => x.id === id) || l.find(x => x.id === spare(kind)));
}
// Adds a category, or changes one. Built-in ones store only what differs, so later wording fixes still reach them.
export function saveCat(settings, kind, id, d) {
  const list = settings.cats[kind], x = list.find(y => y.id === id), b = BUILT_IN[kind].find(k => k.id === id);
  if (!x) { const at = list.findIndex(y => y.id === spare(kind)); list.splice(at < 0 ? list.length : at, 0, { id, on: true, ...d }); return; }
  for (const [k, v] of Object.entries(d)) if (b ? v === (b[k] ?? (typeof v === 'boolean' ? false : '')) : v === '') delete x[k]; else x[k] = v;
}
// Deletes one of the person's own categories. Everything filed under it moves to Other; nothing is lost.
export function dropCat(state, kind, id) {
  const to = spare(kind), d = state.daily, move = l => l.map(t => t.cat === id ? { ...t, cat: to } : t), cats = { ...state.settings.cats, [kind]: state.settings.cats[kind].filter(x => x.id !== id) }, settings = { ...state.settings, cats };
  return kind === 'daily' ? { ...state, settings, daily: { ...d, tx: move(d.tx), favs: move(d.favs), subs: move(d.subs) } }
    : { ...state, settings, tx: move(state.tx), favs: move(state.favs), bills: move(state.bills) };
}
const text = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
function cleanCats(raw) {
  const out = {};
  for (const [kind, base] of Object.entries(BUILT_IN)) {
    const own = new RegExp(`^${kind === 'daily' ? 'd' : 'e'}-[a-z0-9]+$`), seen = new Set(), list = [];
    for (const x of Array.isArray(raw?.[kind]) ? raw[kind] : []) {
      const b = base.find(k => k.id === x?.id), name = text(x?.name, 24).trim();
      if (!x || seen.has(x.id) || !(b || (typeof x.id === 'string' && x.id.length <= 40 && own.test(x.id) && name))) continue;
      seen.add(x.id);
      list.push({ id: x.id, on: x.on !== false || x.id === spare(kind), ...(name && { name }), ...(/^[a-z0-9-]{1,30}$/.test(text(x.icon, 40)) && { icon: x.icon }), ...(COLORS.some(k => k[0] === x.color) && { color: x.color }), ...(text(x.words, 200) && { words: text(x.words, 200) }), ...(typeof x.outside === 'boolean' && { outside: x.outside }) });
    }
    out[kind] = [...list, ...base.filter(k => !seen.has(k.id)).map(k => ({ id: k.id, on: true }))];
  }
  return out;
}

export const HOME = ['savings', 'quick', 'favs', 'auto', 'month', 'recent'];
export function freshState() {
  return {
    v: 1,
    settings: { budget: 99200, months: 5, start: '', region: 'BY', city: 'Munich', home: 'SGD', rates: { ...DEFAULT_RATES }, rateDate: '2026-12-29', manualRate: false, ready: false, lastBackup: '', since: '', theme: 'green', mode: 'auto', tab: 'today', use: 'exchange', cats: freshCats() },
    tx: [], bills: [], trips: [], people: [], settlements: [], cash: [], checklist: {},
    pfand: { single: 0, reuse: 0, beer: 0 },
    // Everyday tab. Amounts are cents of daily.cur, never euros.
    daily: {
      cur: 'SGD', budget: 0, opening: 0, tx: [],
      commute: { on: false, fare: 0, trips: 2, days: [1, 2, 3, 4, 5], last: '' },
      auto: true, subs: [], found: [], notSubs: [],
      cardFares: false, bank: { seen: [] }, // card payments; links and keys are stored apart, so backups never hold them
      home: HOME.map(id => ({ id, on: true })), // sections of the Everyday screen, in the order they're shown
      favs: [{ id: 'd1', note: 'Kopi', amount: 150, cat: 'd-drinks' }, { id: 'd2', note: 'Lunch', amount: 500, cat: 'd-food' }],
    },
    favs: [
      { id: 'f1', note: 'Mensa', amount: 350, cat: 'mensa', method: 'card' },
      { id: 'f2', note: 'Coffee', amount: 300, cat: 'bakery', method: 'card' },
      { id: 'f3', note: 'Brezel', amount: 150, cat: 'bakery', method: 'cash' },
      { id: 'f4', note: 'Döner', amount: 750, cat: 'eatout', method: 'cash' },
    ],
  };
}

// Throws with a readable message if a backup isn't usable; fills in anything missing.
export function normaliseState(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.tx) || !raw.settings) throw new Error('This file is not a Zahlen backup.');
  if (raw.v > 1) throw new Error('This backup was made by a newer version of Zahlen.');
  const f = freshState(), s = { ...f, ...raw };
  s.settings = { ...f.settings, ...raw.settings, rates: { ...f.settings.rates, ...raw.settings.rates }, cats: cleanCats(raw.settings.cats) };
  s.pfand = { ...f.pfand, ...raw.pfand };
  for (const k of ['bills', 'trips', 'people', 'settlements', 'cash', 'favs']) if (!Array.isArray(s[k])) s[k] = [];
  s.daily = { ...f.daily, ...raw.daily, commute: { ...f.daily.commute, ...raw.daily?.commute }, bank: { ...f.daily.bank, ...raw.daily?.bank } };
  const kept = (Array.isArray(s.daily.home) ? s.daily.home : []).filter((x, i, l) => HOME.includes(x?.id) && l.findIndex(y => y?.id === x.id) === i);
  s.daily.home = [...kept.map(x => ({ id: x.id, on: x.on !== false })), ...HOME.filter(id => !kept.some(x => x.id === id)).map(id => ({ id, on: true }))];
  if (!Array.isArray(s.daily.bank.seen)) s.daily.bank.seen = [];
  for (const k of ['tx', 'favs', 'subs', 'found', 'notSubs']) if (!Array.isArray(s.daily[k])) s.daily[k] = [];
  if (![...s.tx, ...s.daily.tx].every(t => t && Number.isFinite(t.amount) && /^\d{4}-\d\d-\d\d$/.test(t.date))) throw new Error('This backup contains damaged entries.');
  return s;
}

// Moves one item of a list up (-1) or down (1).
export function shift(list, id, by) {
  const i = list.findIndex(x => x.id === id), j = i + by; if (i < 0 || j < 0 || j >= list.length) return false;
  [list[i], list[j]] = [list[j], list[i]]; return true;
}
// Things typed in by hand three times or more, offered as quick buttons. The amount is left open if it varies.
export function favIdeas(tx, favs) {
  const own = tx.filter(t => t.note && t.amount > 0 && !t.auto && !t.bank && !t.sub && !t.billId && !t.split && !isIncome(t)), has = new Set(favs.map(f => norm(f.note)));
  return Object.values(Object.groupBy(own, t => norm(t.note))).filter(l => l.length > 2 && l[0].note.length <= 24 && !has.has(norm(l[0].note))).sort((a, b) => b.length - a.length).slice(0, 3)
    .map(l => { const t = l.reduce((a, b) => b.date >= a.date ? b : a); return { note: t.note, cat: t.cat, method: t.method, amount: l.every(x => x.amount === t.amount) ? t.amount : 0, times: l.length }; });
}

// Deletes what was recorded and keeps how the app is set up.
export function clearHistory(state, today) {
  const bills = state.bills.filter(b => b.every !== 'once' || !billPaid(state, b, b.date)).map(b => b.every === 'once' ? b : { ...b, from: today });
  return { ...state, bills, tx: [], trips: [], cash: [], settlements: [], pfand: { single: 0, reuse: 0, beer: 0 }, settings: { ...state.settings, since: today } };
}

export const clearDaily = (state, today) => ({ ...state, daily: { ...state.daily, tx: [], opening: 0, commute: { ...state.daily.commute, last: today } } });

/* ---------- parsing ---------- */
export const norm = s => s.toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

// "23,40" "23.40" "1.234,50" "1,234.50" "1.200" -> cents. null if it isn't a number.
export function parseAmount(str) {
  let s = String(str).replace(/[^\d.,]/g, '').replace(/[.,]+$/, '');
  if (!/\d/.test(s)) return null;
  const last = Math.max(s.lastIndexOf(','), s.lastIndexOf('.'));
  if (last >= 0) {
    const whole = s.slice(0, last), frac = s.slice(last + 1);
    s = frac.length === 3 && whole.replace(/[.,]/g, '') !== '0' ? (whole + frac).replace(/[.,]/g, '') : `${whole.replace(/[.,]/g, '')}.${frac}`;
  }
  const cents = Math.round(Number(s) * 100);
  return Number.isFinite(cents) ? cents : null;
}

export function guessCat(note, tx = [], words = KEYWORDS, cats = null) {
  const n = norm(note);
  if (!n) return null;
  const parts = n.split(/[\s,.;:/()*]+/).filter(Boolean), whole = ` ${parts.join(' ')} `, has = p => { const q = norm(p).split(/[\s,.;:/()*]+/).filter(Boolean).join(' '); return !!q && whole.includes(` ${q} `); };
  const ok = id => !cats || id.startsWith('i-') || cats.some(k => k.id === id && k.on); // never one that's hidden or gone
  // Words this person gave a category come first, then what they chose last time, then a category's own name, then the built-in list.
  const named = cats?.find(k => k.on && k.words?.split(',').some(has)); if (named) return named.id;
  for (let i = tx.length - 1; i >= 0; i--) if (tx[i].note && norm(tx[i].note) === n && ok(tx[i].cat)) return tx[i].cat;
  const same = cats?.find(k => k.on && (k.own || k.short === '') && has(k.name)); if (same) return same.id;
  for (const w of parts) for (const [cat, list] of Object.entries(words))
    if (ok(cat) && list.split(' ').some(k => k.endsWith('*') ? w.startsWith(k.slice(0, -1)) : w === k)) return cat;
  return null;
}

// "rewe 23,40", "döner 7 bar", "20chf lunch gestern" -> a draft expense
export function parseQuick(text, today, tx = [], { words: list = KEYWORDS, cur: base = 'EUR', cats = null } = {}) {
  const codes = TRAVEL_CURS.join('|');
  const isCur = t => TRAVEL_CURS.includes(t.toUpperCase());
  const tokens = text.replace(/S\$/gi, ' SGD ').replace(/\$/g, base === 'SGD' ? ' ' : '$').replace(/€/g, ' EUR ').replace(/£/g, ' GBP ')
    .replace(new RegExp(`(\\d)(${codes})\\b`, 'gi'), '$1 $2').replace(new RegExp(`\\b(${codes})(\\d)`, 'gi'), '$1 $2')
    .split(/\s+/).filter(Boolean);
  const nums = tokens.map((t, i) => [t, i]).filter(([t]) => /^\d[\d.,]*$/.test(t));
  // Prefer a price-like number, so "tram 12 3,50" is €3.50 on tram 12.
  const pick = nums.filter(([t]) => /[.,]\d{1,2}$/.test(t)).pop() || nums[nums.length - 1];
  const at = pick ? pick[1] : -1;
  let cur = base, method, date = today;
  const words = tokens.filter((t, i) => {
    if (i === at) return false;
    const w = norm(t);
    if (isCur(w)) { cur = w.toUpperCase(); return false; }
    if (/^euros?$/.test(w)) { cur = 'EUR'; return false; }
    // "bar" is German for cash, but only after the amount. Before it, it's a place to drink.
    if (w === 'cash' || w === 'bargeld' || (w === 'bar' && at >= 0 && i > at && tokens.filter(x => !isCur(x)).length > 2)) { method = 'cash'; return false; }
    if (w === 'card' || w === 'karte') { method = 'card'; return false; }
    if (w === 'yesterday' || w === 'gestern') { date = addDays(today, -1); return false; }
    if (w === 'today' || w === 'heute') return false;
    return true;
  });
  const note = words.join(' ');
  return { amount: pick ? parseAmount(pick[0]) : null, cur, note: note && note[0].toUpperCase() + note.slice(1), cat: guessCat(note, tx, list, cats), method, date };
}

// Rates are checked again after 4 hours, unless the person set their own. A clock moved backwards also counts as due.
export const RATE_HOURS = 4;
export const ratesDue = (s, now) => !s.manualRate && !(now - s.rateChecked >= 0 && now - s.rateChecked < RATE_HOURS * 36e5);

export const toEur = (cents, cur, rates) => cur === 'EUR' ? cents : Math.round(cents / rates[cur]);

/* ---------- holidays and shop closures ---------- */
export function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = b >> 2, e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = c >> 2, k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
  return `${y}-${String(Math.floor(n / 31)).padStart(2, '0')}-${String(n % 31 + 1).padStart(2, '0')}`;
}
export function holidays(y, region) {
  const e = easter(y), h = {}, add = (d, n, only) => { if (!only || only.split(' ').includes(region)) h[d] = n; };
  add(`${y}-01-01`, 'New Year’s Day');
  add(`${y}-01-06`, 'Epiphany', 'BW BY ST');
  add(`${y}-03-08`, 'Women’s Day', 'BE MV');
  add(addDays(e, -2), 'Good Friday');
  add(addDays(e, 1), 'Easter Monday');
  add(`${y}-05-01`, 'Labour Day');
  add(addDays(e, 39), 'Ascension Day');
  add(addDays(e, 50), 'Whit Monday');
  add(addDays(e, 60), 'Corpus Christi', 'BW BY HE NW RP SL');
  add(`${y}-08-15`, 'Assumption Day', 'BY SL');
  add(`${y}-09-20`, 'Children’s Day', 'TH');
  add(`${y}-10-03`, 'German Unity Day');
  add(`${y}-10-31`, 'Reformation Day', 'BB HB HH MV NI SH SN ST TH');
  add(`${y}-11-01`, 'All Saints’ Day', 'BW BY NW RP SL');
  let b = `${y}-11-22`; while (weekday(b) !== 3) b = addDays(b, -1);
  add(b, 'Repentance Day', 'SN');
  add(`${y}-12-25`, 'Christmas Day');
  add(`${y}-12-26`, 'Second Christmas Day');
  return h;
}
export const closedReason = (d, region) => holidays(+d.slice(0, 4), region)[d] || (weekday(d) === 0 ? 'Sunday' : null);

// The next run of closed days: {start, end, reopen, reasons[]}
export function nextClosure(from, region) {
  let d = from;
  while (!closedReason(d, region)) d = addDays(d, 1);
  const start = d, reasons = [];
  while (closedReason(d, region)) { reasons.push(closedReason(d, region)); d = addDays(d, 1); }
  return { start, end: addDays(d, -1), reopen: d, reasons };
}
export function upcomingHolidays(from, region, days = 200) {
  const to = addDays(from, days), y = +from.slice(0, 4);
  return Object.entries({ ...holidays(y, region), ...holidays(y + 1, region) }).filter(([d]) => d >= from && d <= to).sort(([a], [b]) => a < b ? -1 : 1);
}

/* ---------- money ---------- */
export const mine = t => t.split ? t.split.mine : t.amount;
export const inBudget = t => t.budget !== false;
export const sum = (list, f = mine) => list.reduce((n, t) => n + f(t), 0);
export const defaultInBudget = (cat, date, settings) => !catOf(settings, cat).outside && !(settings.start && date < settings.start);
export const splitShare = (total, others) => { const each = Math.floor(total / (others + 1)); return { each, mine: total - each * others }; };
export const endDate = s => s.start ? addDays(addMonths(s.start, s.months), -1) : '';

// Every due date of a bill within [from, to].
export function billDates(b, from, to, settings) {
  const ok = d => d >= from && d <= to;
  if (b.every === 'once') return ok(b.date) ? [b.date] : [];
  if (!settings.start) return []; // monthly bills begin once the stay does
  const lo = [b.from || '', settings.start].sort().pop(), hi = endDate(settings) || '9999', out = [];
  for (let ym = monthOf(from); ym <= monthOf(to); ym = shiftMonth(ym, 1)) {
    const end = monthEnd(ym), raw = `${ym}-${String(b.day).padStart(2, '0')}`, d = raw > end ? end : raw;
    if (ok(d) && d >= lo && d <= hi) out.push(d);
  }
  return out;
}
export const billPaid = (state, b, due) => state.tx.some(t => t.billId === b.id && t.billDue === due);

export function dueBills(state, from, to) {
  const out = [];
  for (const b of state.bills) for (const due of billDates(b, b.every === 'once' ? '0000-01-01' : from, to, state.settings))
    if (!billPaid(state, b, due)) out.push({ bill: b, due });
  return out.sort((a, b) => a.due < b.due ? -1 : 1);
}
const billCounts = (b, due, s) => b.budget !== false && defaultInBudget(b.cat, due, s);

// Average daily amount left once a normal month's bills are paid.
export function dailyGuide(state) {
  const bills = state.bills.filter(b => b.every !== 'once' && b.budget !== false && !catOf(state.settings, b.cat).outside);
  return { bills: sum(bills, b => b.amount), perDay: Math.max(0, Math.floor((state.settings.budget - sum(bills, b => b.amount)) * 12 / 365)) };
}

export function monthStats(state, ym, today) {
  const s = state.settings, tx = state.tx.filter(t => monthOf(t.date) === ym), counted = tx.filter(inBudget);
  const spent = sum(counted), outside = sum(tx) - spent;
  const last = [monthEnd(ym), endDate(s) || '9999'].sort()[0];
  const isNow = monthOf(today) === ym;
  const reserved = ym < monthOf(today) ? 0 : dueBills(state, `${ym}-01`, monthEnd(ym)).filter(x => billCounts(x.bill, x.due, s)).reduce((n, x) => n + x.bill.amount, 0);
  const daysLeft = isNow ? Math.max(1, daysBetween(today, last) + 1) : 0;
  // Paid bills come out of the month, not out of today's allowance.
  const todaySpent = isNow ? sum(counted.filter(t => t.date === today && !t.billId)) : 0;
  const pool = s.budget - reserved - (spent - todaySpent);
  const perDay = isNow ? Math.floor(pool / daysLeft) : 0;
  return { tx, spent, outside, reserved, daysLeft, todaySpent, perDay, safe: perDay - todaySpent, left: s.budget - spent };
}

export function forecast(state, today) {
  const s = state.settings, end = endDate(s), from = s.start && s.since > s.start && s.since <= end ? s.since : s.start;
  // After a mid-stay reset, only the days still being tracked count.
  const total = Math.round(s.budget * s.months * (from ? (daysBetween(from, end) + 1) / (daysBetween(s.start, end) + 1) : 1));
  if (!s.start) return { status: 'no-dates', total };
  const counted = state.tx.filter(t => inBudget(t) && t.date >= from && t.date <= end), spent = sum(counted);
  if (today < s.start) return { status: 'before', total, spent, end };
  const elapsed = Math.min(daysBetween(from, today), daysBetween(from, end)) + 1;
  if (today > end) return { status: 'done', total, spent, end, projected: spent };
  if (elapsed < 7) return { status: 'early', total, spent, end };
  const daily = sum(counted.filter(t => !t.billId && t.date <= today)) / elapsed;
  const bills = dueBills(state, `${monthOf(today)}-01`, end).filter(x => billCounts(x.bill, x.due, s)).reduce((n, x) => n + x.bill.amount, 0);
  const projected = Math.round(spent + daily * daysBetween(today, end) + bills);
  return { status: 'ok', total, spent, end, daily: Math.round(daily), projected };
}

export const byCategory = tx => {
  const m = {};
  for (const t of tx) m[t.cat] = (m[t.cat] || 0) + mine(t);
  return Object.entries(m).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
};

/* ---------- everyday tab ---------- */
export const isIncome = t => t.cat.startsWith('i-');
export function parseDaily(text, today, state) {
  const d = state.daily, p = parseQuick(text.replace(/\+/g, ' '), today, d.tx, { words: DAILY_KEYWORDS, cur: d.cur, cats: text.trim().startsWith('+') ? null : allCats(state.settings, 'daily') });
  if (p.amount && p.cur !== d.cur) p.amount = Math.round(toEur(p.amount, p.cur, state.settings.rates) * state.settings.rates[d.cur]);
  if (text.trim().startsWith('+') && !p.cat?.startsWith('i-')) p.cat = 'i-other';
  return p;
}
export function dailyStats(state, ym) {
  const tx = state.daily.tx.filter(t => monthOf(t.date) === ym), income = sum(tx.filter(isIncome)), spent = sum(tx) - income;
  return { tx, income, spent, left: income - spent };
}
// What's left over for the exchange: starting savings plus all income, minus all everyday spending.
export function tripSavings(state) {
  const { tx, opening, cur } = state.daily, income = sum(tx.filter(isIncome)), spent = sum(tx) - income, total = opening + income - spent;
  const eur = toEur(total, cur, state.settings.rates);
  return { started: opening + income > 0, income, spent, opening, total, eur, perMonth: Math.round(eur / state.settings.months) };
}
// Adds the usual journeys for every chosen day since the last run. Skips the exchange itself. Returns how many were added.
export function runCommute(state, today) {
  const { commute: k, tx } = state.daily, s = state.settings;
  if (!state.daily.auto || !k.on || !k.fare || k.last >= today) return 0;
  const earliest = addDays(today, -60); let n = 0;
  for (let d = [addDays(k.last || addDays(today, -1), 1), earliest].sort()[1]; d <= today; d = addDays(d, 1)) {
    const away = s.start && d >= s.start && d <= endDate(s), id = `commute-${d}`;
    if (!k.days.includes(weekday(d)) || away || tx.some(t => t.id === id)) continue;
    tx.push({ id, at: 0, date: d, amount: k.fare * k.trips, cat: 'd-transit', note: '', auto: true }); n++;
  }
  k.last = today;
  return n;
}

// "BUS/MRT SINGAPORE SG" -> "BUS/MRT", "GRAB* RIDE SINGAPORE SG" -> "Grab Ride"
export function shopName(raw) {
  const s = String(raw).replace(/\*/g, ' ').replace(/\s+/g, ' ').trim().replace(/(.)\s+[A-Z]{2}$/, '$1').replace(/(.)\s+SINGAPORE$/i, '$1').slice(0, 40).trim();
  return /^BUS\/MRT/i.test(s) ? 'BUS/MRT' : s.toLowerCase().replace(/(^|[\s\-(&@])\p{L}/gu, m => m.toUpperCase());
}
const near = (a, b) => Math.abs(daysBetween(a, b)) <= 3; // cards are often charged a day or two late
const plainName = s => norm(s).split(/\s+/).filter(w => !/\d/.test(w)).join(' ') || norm(s); // drops order numbers
const sameName = (a, b) => { const [x, y] = [plainName(a || ''), plainName(b || '')].sort((p, q) => p.length - q.length); return x.length > 2 && y.includes(x); };
const close = (a, b) => Math.abs(a - b) <= Math.max(a, b) * .1;
const isCharge = (name, amount, note, paid) => amount === paid || (sameName(name, note) && close(amount, paid)); // bills can vary a little
function catFor(note, tx, income, cats) {
  const g = guessCat(note, tx, DAILY_KEYWORDS, cats); return g?.startsWith('i-') === income ? g : income ? 'i-other' : 'd-other';
}
// Adds card payments and income not seen before. A matching entry typed in by hand is linked instead of repeated.
export function importBank(state, items, now, { from = '', name = 'Card' } = {}) {
  startBank(state, items, from);
  const { daily: d, settings: s } = state, { bank: b, tx } = d, cats = allCats(s, 'daily'), seen = new Set(b.seen), out = { added: 0, foreign: 0 };
  for (const p of items) {
    if (!p || typeof p.id !== 'string' || !(p.amount > 0) || !/^\d{4}-\d\d-\d\d$/.test(p.date) || seen.has(p.id)) continue;
    const away = s.start && p.date >= s.start && p.date <= endDate(s), note = shopName(p.shop);
    if (p.date < from) continue;
    seen.add(p.id);
    if (note === 'BUS/MRT' && p.amount <= 10) continue; // SimplyGo's 10 cent card check, refunded later
    if ((away && p.cur !== d.cur) || (p.cur !== 'EUR' && !s.rates[p.cur])) // spending abroad belongs to the exchange, not here
      { out.foreign++; continue; }
    const amount = p.cur === d.cur ? p.amount : Math.round(toEur(p.amount, p.cur, s.rates) * s.rates[d.cur]);
    const income = p.kind === 'in';
    const same = tx.find(t => !t.bank && !t.auto && isIncome(t) === income && ((t.date === p.date && t.amount === amount) || (t.sub && near(t.date, p.date) && isCharge(t.note, t.amount, note, amount))));
    if (same) { same.bank = true; same.card = name; same.amount = amount; continue; }
    tx.push({ id: `bank-${p.id}`, at: now + out.added, date: p.date, amount, note, cat: catFor(note, tx, income, income ? null : cats), bank: true, card: name }); out.added++;
  }
  b.seen = [...seen].slice(-1000);
  return out;
}
// What the Home Screen button adds in: euros in Exchange mode from the day the exchange starts, otherwise S$. The button's script follows the same rule.
export const buttonCur = (state, today) => state.settings.use === 'exchange' && state.settings.start && today >= state.settings.start ? 'EUR' : state.daily.cur;
// Adds what the Home Screen button sent. If the bank's email got here first, that payment takes the typed note instead of being counted twice.
export function importQuick(state, items, had = []) {
  const { daily: d, settings: s } = state, seen = new Set(had), added = [];
  for (const p of items) {
    if (!p || typeof p.id !== 'string' || seen.has(p.id) || !Number.isInteger(p.amount) || p.amount <= 0 || !Number.isFinite(p.at)) continue;
    seen.add(p.id);
    const text = String(p.note || '').trim().slice(0, 60), note = text.charAt(0).toUpperCase() + text.slice(1), t = { id: `quick-${p.id}`, at: p.at, date: iso(new Date(p.at)), amount: p.amount, note };
    if (p.cur === 'EUR') {
      const cat = guessCat(note, state.tx, KEYWORDS, allCats(s, 'exchange')) || 'other';
      state.tx.push({ ...t, cat, method: state.tx.at(-1)?.method || 'card', trip: state.trips.find(x => x.start <= t.date && t.date <= x.end)?.id || '', autoBudget: true, budget: defaultInBudget(cat, t.date, s) });
    } else {
      const known = guessCat(note, d.tx, DAILY_KEYWORDS, allCats(s, 'daily')), cat = known && !known.startsWith('i-') ? known : 'd-other';
      const paid = d.tx.find(x => x.id.startsWith('bank-') && !x.typed && !isIncome(x) && x.date === t.date && x.amount === t.amount);
      if (paid) { paid.typed = true; if (note) { paid.note = note; if (cat !== 'd-other') paid.cat = cat; } } else d.tx.push({ ...t, cat });
    }
    added.push(p);
  }
  return added;
}
// Adds each subscription on its day every month, during the exchange too. Returns how many were added.
export function runSubs(state, today) {
  const { subs, tx } = state.daily; let n = 0;
  for (const b of subs) {
    const last = b.last || addDays(today, -1); if (last >= today) continue;
    for (let ym = monthOf(last); ym <= monthOf(today); ym = shiftMonth(ym, 1)) {
      const end = monthEnd(ym), raw = `${ym}-${String(b.day).padStart(2, '0')}`, date = raw > end ? end : raw, id = `sub-${b.id}-${date}`;
      if (date <= last || date > today || tx.some(t => t.id === id)) continue;
      const paid = tx.find(t => t.bank && !t.sub && near(t.date, date) && isCharge(b.name, b.amount, t.note, t.amount));
      if (paid) { paid.sub = b.id; continue; }
      tx.push({ id, at: 0, date, amount: b.amount, cat: b.cat, note: b.name, sub: b.id }); n++;
    }
    b.last = today;
  }
  return n;
}
// Finds charges from one shop, at a similar price, about a month apart every time. A regular lunch spot doesn't qualify.
export function findRecurring(list) {
  const shops = Object.groupBy(list.filter(t => t.note && t.note !== 'BUS/MRT'), t => `${plainName(t.note)}|${t.cur}`), out = [];
  for (const [shop, all] of Object.entries(shops)) {
    let rest = all.sort((a, b) => a.date < b.date ? 1 : -1);
    while (rest.length > 1) {
      const t = rest[0], same = rest.filter(x => close(x.amount, t.amount)); rest = rest.filter(x => !same.includes(x));
      if (same.length > 1 && same.every((x, i) => { const gap = i ? daysBetween(x.date, same[i - 1].date) : 30; return gap >= 26 && gap <= 35; }))
        out.push({ key: `${shop}|${t.amount}`, name: t.note, cur: t.cur, amount: t.amount, last: t.date, times: same.length });
    }
  }
  return out;
}
// Possible subscriptions: from the last search of card emails, plus what's logged here.
export function subIdeas(state, today) {
  const d = state.daily, seen = new Set(d.notSubs), own = d.tx.filter(t => !t.auto && !t.sub && !isIncome(t)).map(t => ({ ...t, cur: d.cur }));
  return [...findRecurring(own), ...d.found].filter(f => {
    if (seen.has(f.key) || daysBetween(f.last, today) > 40 || d.subs.some(b => sameName(b.name, f.name) || (f.cur === d.cur && b.amount === f.amount))) return false;
    return seen.add(f.key);
  });
}
// Nothing is filled in for the time it was off.
export function setAuto(state, on, today) {
  const d = state.daily; d.auto = on;
  if (on) { d.commute.last = addDays(today, -1); }
}
// Once a card shows MRT or bus fares, they replace the estimates. A card never used for travel leaves them alone.
export function startBank(state, items, from) {
  const d = state.daily; if (d.cardFares || !items.some(p => /^BUS\/MRT/i.test(p?.shop))) return;
  d.cardFares = true; d.commute.on = false; d.tx = d.tx.filter(t => !(t.auto && t.date >= from));
}

// Positive: they owe me. Negative: I owe them.
export function balances(state) {
  const b = Object.fromEntries(state.people.map(p => [p, 0]));
  for (const t of state.tx) if (t.split) {
    if (t.split.paidBy === 'me') for (const p of t.split.with) b[p] = (b[p] || 0) + t.split.each;
    else b[t.split.paidBy] = (b[t.split.paidBy] || 0) - t.split.mine;
  }
  for (const s of state.settlements) b[s.person] = (b[s.person] || 0) - s.amount;
  return b;
}
export function wallet(state) {
  const paidByMe = t => t.method === 'cash' && (!t.split || t.split.paidBy === 'me');
  return sum(state.cash, c => c.amount) - sum(state.tx.filter(paidByMe), t => t.amount) + sum(state.settlements.filter(s => s.method === 'cash'), s => s.amount);
}

// A leading ' stops spreadsheets from running a note that looks like a formula.
const csv = rows => {
  const q = v => { let s = String(v ?? ''); if (/^[=+@-]/.test(s) && !/^-?[\d.]+$/.test(s)) s = `'${s}`; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return rows.map(r => r.map(q).join(',')).join('\r\n');
};
const oldest = (a, b) => a.date < b.date ? -1 : 1;
export const dailyCsv = state => csv([['Date', 'Type', 'Note', 'Category', `Amount (${state.daily.cur})`], ...[...state.daily.tx].sort(oldest).map(t => [t.date, isIncome(t) ? 'Income' : 'Expense', t.note, catOf(state.settings, t.cat).name, (t.amount / 100).toFixed(2)])]);
export function toCsv(state) {
  const rows = [...state.tx].sort(oldest).map(t => [t.date, t.note, catOf(state.settings, t.cat).name, (mine(t) / 100).toFixed(2), (t.amount / 100).toFixed(2), t.orig?.cur || 'EUR', ((t.orig?.amount ?? t.amount) / 100).toFixed(2), t.method, inBudget(t) ? 'yes' : 'no', state.trips.find(x => x.id === t.trip)?.name, t.split ? t.split.with.join('; ') : '']);
  return csv([['Date', 'Note', 'Category', 'My share (EUR)', 'Total (EUR)', 'Currency paid', 'Amount paid', 'Method', 'In budget', 'Trip', 'Split with'], ...rows]);
}
