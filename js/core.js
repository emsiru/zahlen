// Pure logic: no DOM, no storage. All money is integer euro cents; all dates are 'YYYY-MM-DD'.
import { KEYWORDS, DEFAULT_RATES, TRAVEL_CURS, catById } from './data.js';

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

export function freshState() {
  return {
    v: 1,
    settings: { budget: 99200, months: 5, start: '', region: 'BY', city: 'Munich', home: 'SGD', rates: { ...DEFAULT_RATES }, rateDate: '2026-12-29', manualRate: false, ready: false, lastBackup: '', since: '', theme: 'green', mode: 'auto' },
    tx: [], bills: [], trips: [], people: [], settlements: [], cash: [], checklist: {},
    pfand: { single: 0, reuse: 0, beer: 0 },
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
  s.settings = { ...f.settings, ...raw.settings, rates: { ...f.settings.rates, ...raw.settings.rates } };
  s.pfand = { ...f.pfand, ...raw.pfand };
  for (const k of ['bills', 'trips', 'people', 'settlements', 'cash', 'favs']) if (!Array.isArray(s[k])) s[k] = [];
  if (!s.tx.every(t => t && Number.isFinite(t.amount) && /^\d{4}-\d\d-\d\d$/.test(t.date))) throw new Error('This backup contains damaged entries.');
  return s;
}

// Deletes what was recorded and keeps how the app is set up.
export function clearHistory(state, today) {
  const bills = state.bills.filter(b => b.every !== 'once' || !billPaid(state, b, b.date)).map(b => b.every === 'once' ? b : { ...b, from: today });
  return { ...state, bills, tx: [], trips: [], cash: [], settlements: [], pfand: { single: 0, reuse: 0, beer: 0 }, settings: { ...state.settings, since: today } };
}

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

export function guessCat(note, tx = []) {
  const n = norm(note);
  if (!n) return null;
  // What this person chose last time wins over the built-in list.
  for (let i = tx.length - 1; i >= 0; i--) if (tx[i].note && norm(tx[i].note) === n) return tx[i].cat;
  const words = n.split(/[\s,.;:/()]+/);
  for (const w of words) for (const [cat, list] of Object.entries(KEYWORDS))
    if (list.split(' ').some(k => k.endsWith('*') ? w.startsWith(k.slice(0, -1)) : w === k)) return cat;
  return null;
}

// "rewe 23,40", "döner 7 bar", "20chf lunch gestern" -> a draft expense
export function parseQuick(text, today, tx = []) {
  const codes = TRAVEL_CURS.join('|');
  const tokens = text.replace(/S\$/gi, ' SGD ').replace(/€/g, ' ').replace(/£/g, ' GBP ')
    .replace(new RegExp(`(\\d)(${codes})\\b`, 'gi'), '$1 $2').replace(new RegExp(`\\b(${codes})(\\d)`, 'gi'), '$1 $2')
    .split(/\s+/).filter(Boolean);
  const nums = tokens.map((t, i) => [t, i]).filter(([t]) => /^\d[\d.,]*$/.test(t));
  // Prefer a price-like number, so "tram 12 3,50" is €3.50 on tram 12.
  const pick = nums.filter(([t]) => /[.,]\d{1,2}$/.test(t)).pop() || nums[nums.length - 1];
  const at = pick ? pick[1] : -1;
  let cur = 'EUR', method, date = today;
  const words = tokens.filter((t, i) => {
    if (i === at) return false;
    const w = norm(t);
    if (TRAVEL_CURS.includes(w.toUpperCase())) { cur = w.toUpperCase(); return false; }
    if (/^euros?$/.test(w)) return false;
    // "bar" is German for cash, but only after the amount. Before it, it's a place to drink.
    if (w === 'cash' || w === 'bargeld' || (w === 'bar' && at >= 0 && i > at && tokens.length > 2)) { method = 'cash'; return false; }
    if (w === 'card' || w === 'karte') { method = 'card'; return false; }
    if (w === 'yesterday' || w === 'gestern') { date = addDays(today, -1); return false; }
    if (w === 'today' || w === 'heute') return false;
    return true;
  });
  const note = words.join(' ');
  return { amount: pick ? parseAmount(pick[0]) : null, cur, note: note && note[0].toUpperCase() + note.slice(1), cat: guessCat(note, tx), method, date };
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
export const defaultInBudget = (cat, date, settings) => !catById(cat).outside && !(settings.start && date < settings.start);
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
  const bills = state.bills.filter(b => b.every !== 'once' && b.budget !== false && !catById(b.cat).outside);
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

export function toCsv(state) {
  // A leading ' stops spreadsheets from running a note that looks like a formula.
  const q = v => { let s = String(v ?? ''); if (/^[=+@-]/.test(s) && !/^-?[\d.]+$/.test(s)) s = `'${s}`; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const rows = [...state.tx].sort((a, b) => a.date < b.date ? -1 : 1).map(t => [t.date, t.note, catById(t.cat).name, (mine(t) / 100).toFixed(2), (t.amount / 100).toFixed(2), t.orig?.cur || 'EUR', ((t.orig?.amount ?? t.amount) / 100).toFixed(2), t.method, inBudget(t) ? 'yes' : 'no', state.trips.find(x => x.id === t.trip)?.name, t.split ? t.split.with.join('; ') : '']);
  return [['Date', 'Note', 'Category', 'My share (EUR)', 'Total (EUR)', 'Currency paid', 'Amount paid', 'Method', 'In budget', 'Trip', 'Split with'], ...rows].map(r => r.map(q).join(',')).join('\r\n');
}
