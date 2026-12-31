import test from 'node:test';
import assert from 'node:assert/strict';
import * as c from '../js/core.js';
import { BILL_PRESETS, CHECKLIST, CATS, DCATS, ICATS, DAILY_KEYWORDS } from '../js/data.js';
const eq = assert.deepEqual, T = '2027-04-15';
const S = (o = {}) => { const s = c.freshState(); Object.assign(s.settings, { start: '2027-04-01', region: 'BE' }, o); return s; };
const tx = (date, amount, o = {}) => ({ id: date + amount, date, amount, cat: 'groceries', note: '', method: 'card', ...o });

test('amounts in German and English formats', () => {
  for (const [s, v] of [['23,40', 2340], ['23.40', 2340], ['7', 700], ['3,5', 350], ['1.234,50', 123450], ['1,234.50', 123450], ['1.200', 120000], ['0,99', 99], ['abc', null], ['', null], ['12,', 1200]]) eq(c.parseAmount(s), v, s);
});
test('quick entry', () => {
  const q = s => { const r = c.parseQuick(s, T); return [r.amount, r.cur, r.note, r.cat, r.method, r.date]; };
  eq(q('rewe 23,40'), [2340, 'EUR', 'Rewe', 'groceries', undefined, T]);
  eq(q('Döner 7 bar'), [700, 'EUR', 'Döner', 'eatout', 'cash', T]);
  eq(q('bar 18'), [1800, 'EUR', 'Bar', 'fun', undefined, T]);
  eq(q('20chf lunch gestern'), [2000, 'CHF', 'Lunch', 'eatout', undefined, '2027-04-14']);
  eq(q('S$12.50 grab'), [1250, 'SGD', 'Grab', null, undefined, T]);
  eq(q('tram 12 3,50'), [350, 'EUR', 'Tram 12', 'transport', undefined, T]);
  eq(q('€4 Bäckerei'), [400, 'EUR', 'Bäckerei', 'bakery', undefined, T]);
  eq(q('hello'), [null, 'EUR', 'Hello', null, undefined, T]);
});
test('learns the category chosen last time', () => eq(c.guessCat('grab', [tx(T, 1, { note: 'Grab', cat: 'transport' })]), 'transport'));
test('Home Screen button: currency follows the mode, nothing is added twice', () => {
  const s = S({ start: '2027-04-15', use: 'exchange' }), at = new Date(2027, 3, 15, 12).getTime(), p = (id, amount, note, cur = 'SGD', o = {}) => ({ id, at, amount, note, cur, ...o });
  eq([c.buttonCur(s, '2027-04-14'), c.buttonCur(s, T)], ['SGD', 'EUR']); s.settings.use = 'everyday'; eq(c.buttonCur(s, T), 'SGD'); s.settings.use = 'exchange'; s.settings.start = ''; eq(c.buttonCur(s, T), 'SGD'); s.settings.start = T;
  s.daily.tx = []; const list = [p('a', 2340, 'rewe', 'EUR'), p('b', 500, 'chicken rice'), p('c', 500, ''), p('d', 0, 'x'), p('e', 5.5, 'x'), null, p('f', 100, 'x', 'SGD', { at: 'x' })];
  eq(c.importQuick(s, list).length, 3); eq(s.tx.map(t => [t.id, t.date, t.amount, t.cat, t.note, t.budget]), [['quick-a', T, 2340, 'groceries', 'Rewe', true]]); eq(s.daily.tx.map(t => [t.amount, t.cat]), [[500, 'd-food'], [500, 'd-other']]);
  eq(c.importQuick(s, list, ['a', 'b', 'c']).length, 0);
  const bank = (id, amount) => ({ id, cur: 'SGD', amount, shop: 'MYSTERY PTE SG', date: T });
  eq(c.importBank(s, [bank('1', 500), bank('2', 500), bank('3', 900)], 1, { from: T }).added, 1); // the two typed ones are matched
  eq(c.importQuick(s, [p('g', 900, 'lunch'), p('h', 900, 'lunch')]).length, 2); eq(s.daily.tx.filter(t => t.amount === 900).map(t => [t.id, t.note, t.cat]), [['bank-3', 'Lunch', 'd-food'], ['quick-h', 'Lunch', 'd-food']]); // email first: linked once
});
test('Easter and state holidays', () => {
  eq([c.easter(2026), c.easter(2027), c.easter(2028)], ['2026-04-05', '2027-03-28', '2028-04-16']);
  eq(c.holidays(2027, 'BY')['2027-05-27'], 'Corpus Christi');
  eq(c.holidays(2027, 'BE')['2027-05-27'], undefined);
  eq(c.holidays(2027, 'SN')['2027-11-17'], 'Repentance Day');
});
test('closure runs: Easter 2027 has a Saturday gap', () => {
  eq(c.nextClosure('2027-03-26', 'BE').reopen, '2027-03-27');
  eq(c.nextClosure('2027-03-27', 'BE'), { start: '2027-03-28', end: '2027-03-29', reopen: '2027-03-30', reasons: ['Sunday', 'Easter Monday'] });
});
test('dates', () => {
  eq(c.addMonths('2027-01-31', 1), '2027-02-28'); eq(c.addDays('2027-03-27', 2), '2027-03-29');
  eq(c.endDate({ start: '2027-04-01', months: 5 }), '2027-08-31'); eq(c.endDate({ start: '', months: 5 }), '');
});
test('safe to spend: bills reserved, rent outside, paid bills do not hit today', () => {
  const s = S();
  s.bills = [{ id: 'b', name: 'Ticket', cat: 'transport', amount: 9200, day: 20 }, { id: 'r', name: 'Rent', cat: 'home', amount: 50000, day: 20 }];
  s.tx = [tx('2027-04-02', 10000), tx('2027-04-02', 50000, { cat: 'home', budget: false }), tx(T, 1000)];
  let m = c.monthStats(s, '2027-04', T);
  eq([m.spent, m.outside, m.reserved, m.daysLeft, m.perDay, m.safe], [11000, 50000, 9200, 16, 5000, 4000]);
  s.tx.push(tx(T, 9200, { billId: 'b', billDue: '2027-04-20', cat: 'transport' }));
  m = c.monthStats(s, '2027-04', T);
  eq([m.reserved, m.perDay, m.safe], [0, 5000, 4000]);
});
test('bills: clamped days, one-off overdue, not before added', () => {
  const s = S();
  eq(c.billDates({ day: 31 }, '2027-04-01', '2027-04-30', s.settings), ['2027-04-30']);
  eq(c.billDates({ day: 1, from: '2027-04-10' }, '2027-04-01', '2027-05-31', s.settings), ['2027-05-01']);
  s.bills = [{ id: 'x', every: 'once', date: '2027-03-20', amount: 1, cat: 'uni' }];
  eq(c.dueBills(s, '2027-04-01', '2027-04-30').length, 1);
});
test('forecast', () => {
  const s = S(); s.tx = [tx('2027-04-03', 45000)];
  const f = c.forecast(s, T);
  eq([f.status, f.total, f.daily, f.projected], ['ok', 496000, 3000, 45000 + 3000 * 138]);
  eq(c.forecast(S({ start: '' }), T).status, 'no-dates'); eq(c.forecast(s, '2027-03-01').status, 'before');
});
test('splits, balances, settling and wallet', () => {
  const s = S(); s.people = ['Ana', 'Ben'];
  const a = c.splitShare(1000, 2); eq(a, { each: 333, mine: 334 });
  s.tx = [tx(T, 1000, { method: 'cash', split: { with: ['Ana', 'Ben'], paidBy: 'me', ...a } }), tx(T, 2000, { method: 'cash', split: { with: ['Ana'], paidBy: 'Ana', each: 1000, mine: 1000 } })];
  s.cash = [{ amount: 5000 }];
  eq(c.balances(s), { Ana: -667, Ben: 333 }); eq(c.wallet(s), 4000); eq(c.sum(s.tx), 1334);
  s.settlements = [{ person: 'Ben', amount: 333, method: 'cash' }]; eq(c.balances(s).Ben, 0); eq(c.wallet(s), 4333);
});
test('backup validation and round trip', () => {
  const s = S(); s.tx = [tx(T, 5)];
  eq(c.normaliseState(JSON.parse(JSON.stringify(s))), s);
  for (const bad of [null, {}, { tx: [{ amount: 'x', date: T }], settings: {} }]) assert.throws(() => c.normaliseState(bad));
});
test('csv escapes commas and formulas', () => {
  const s = S(); s.tx = [tx(T, 550, { note: '=1+1, "x"' })];
  const row = c.toCsv(s).split('\r\n')[1]; assert.ok(row.startsWith(`${T},"'=1+1, ""x""",Groceries,5.50,5.50,EUR`), row);
});
test('before arrival: no monthly bills due, and the daily guide allows for bills but not rent', () => {
  const s = S({ start: '' });
  s.bills = [{ id: 'h', cat: 'health', amount: 14116, day: 1 }, { id: 't', cat: 'transport', amount: 4680, day: 1 }, { id: 'r', cat: 'home', amount: 60000, day: 1 }];
  eq(c.dueBills(s, '2027-01-01', '2027-01-31'), []);
  eq(c.dailyGuide(s), { bills: 18796, perDay: 2643 });
});
test('exchange rates are due every 4 hours, never when set by hand', () => {
  const now = Date.UTC(2027, 3, 15, 12), h = 36e5, due = (rateChecked, manualRate = false) => c.ratesDue({ rateChecked, manualRate }, now);
  eq([due(undefined), due('2027-04-15'), due(now - 5 * h), due(now + h)], [true, true, true, true]);
  eq([due(now), due(now - 3 * h), due(undefined, true)], [false, false, false]);
});
test('clearing history keeps the setup and starts bills and the forecast from today', () => {
  const s = S(); s.tx = [tx('2027-04-03', 45000), tx('2027-04-03', 9700, { billId: 'f', billDue: '2027-04-02' })]; s.trips = [{ id: 'p' }]; s.cash = [{ amount: 1 }]; s.pfand.beer = 2; s.people = ['Ana'];
  s.bills = [{ id: 'm', cat: 'phone', amount: 1000, day: 1, every: 'month', from: '2027-03-01' }, { id: 'f', every: 'once', date: '2027-04-02', cat: 'uni', amount: 9700 }];
  const n = c.clearHistory(s, T);
  eq([n.tx, n.trips, n.cash, n.settlements, n.pfand.beer], [[], [], [], [], 0]);
  eq([n.settings.budget, n.settings.start, n.favs.length, n.people], [99200, '2027-04-01', 4, ['Ana']]);
  eq(n.bills.map(b => b.id), ['m']); eq(c.dueBills(n, '2027-04-01', '2027-04-30'), []); eq(s.tx.length, 2);
  n.tx = [tx('2027-04-20', 10000)];
  const f = c.forecast(n, '2027-04-24'); // 10 tracked days, 139 of 153 days left when reset
  eq([f.daily, f.total, f.projected], [1000, Math.round(496000 * 139 / 153), 10000 + 1000 * 129 + 4 * 1000]); // plus four phone bills, May to August
});
test('starts set up for Munich', () => {
  const s = c.freshState(); eq([s.settings.region, s.settings.city, s.settings.budget], ['BY', 'Munich', 99200]);
  eq(c.guessCat('StuCafé'), 'mensa'); eq(c.guessCat('MVG'), 'transport');
});
test('preset and checklist data is complete', () => {
  for (const list of [BILL_PRESETS, CHECKLIST, [...Object.keys(DAILY_KEYWORDS), ...c.freshState().daily.favs.map(f => f.cat)].map(id => ({ cat: id }))]) for (const x of list) if (x.cat) assert.ok([...CATS, ...DCATS, ...ICATS].some(k => k.id === x.cat), x.cat);
  eq(new Set(CHECKLIST.map(i => i.id)).size, CHECKLIST.length); eq(new Set(BILL_PRESETS.map(i => i.key)).size, BILL_PRESETS.length);
});
/* everyday tab */
const D = (o = {}) => { const s = S({ start: '', ...o }); return s; };
const dx = (date, amount, cat, o = {}) => ({ id: date + cat, date, amount, cat, note: '', ...o });
test('everyday quick entry: S$, income, foreign money', () => {
  const s = D(), q = t => { const r = c.parseDaily(t, T, s); return [r.amount, r.note, r.cat]; };
  eq(q('lunch 5.50'), [550, 'Lunch', 'd-food']); eq(q('$4 kopi'), [400, 'Kopi', 'd-drinks']); eq(q('S$12 grab'), [1200, 'Grab', 'd-ride']);
  eq(q('salary 2,500'), [250000, 'Salary', 'i-salary']); eq(q('+80 sold books'), [8000, 'Sold books', 'i-other']); eq(q('bar 20'), [2000, 'Bar', 'd-fun']);
  s.settings.rates.SGD = 1.5; eq(q('€10 lunch'), [1500, 'Lunch', 'd-food']); eq(q('blah 3')[2], null);
});
test('euro entry still works with a € sign and bar', () => { const r = c.parseQuick('€18 bar', T); eq([r.amount, r.cur, r.cat, r.method], [1800, 'EUR', 'fun', undefined]); });
test('trip savings: starting savings plus income minus spending, never touching the exchange budget', () => {
  const s = D(); s.settings.rates.SGD = 1.5; s.daily.opening = 100000;
  eq(c.tripSavings(D()).started, false);
  s.daily.tx = [dx('2027-01-25', 250000, 'i-salary'), dx('2027-01-26', 50000, 'd-food'), dx('2027-02-01', 30000, 'd-fun')];
  const v = c.tripSavings(s); eq([v.started, v.income, v.spent, v.total, v.eur, v.perMonth], [true, 250000, 80000, 270000, 180000, 36000]);
  const m = c.dailyStats(s, '2027-01'); eq([m.income, m.spent, m.left], [250000, 50000, 200000]);
  eq(c.monthStats(s, '2027-01', '2027-01-27').spent, 0);
});
test('commute auto-log: chosen days, catches up, no repeats, pauses during the exchange', () => {
  const s = D(), k = s.daily.commute, dates = () => s.daily.tx.map(t => t.date);
  eq(c.runCommute(s, '2027-01-08'), 0);
  Object.assign(k, { on: true, fare: 119, trips: 2, last: '2027-01-07' });
  eq(c.runCommute(s, '2027-01-08'), 1); eq(s.daily.tx[0].amount, 238); eq(c.runCommute(s, '2027-01-08'), 0);
  eq(c.runCommute(s, '2027-01-12'), 2); eq(dates(), ['2027-01-08', '2027-01-11', '2027-01-12']);
  s.daily.tx.pop(); eq(c.runCommute(s, '2027-01-12'), 0); // a deleted day stays deleted
  Object.assign(s.settings, { start: '2027-01-14', months: 1 });
  eq(c.runCommute(s, '2027-01-20'), 1); eq(dates().pop(), '2027-01-13');
  k.last = '2026-01-01'; s.settings.start = ''; s.daily.tx = []; c.runCommute(s, '2027-01-20'); assert.ok(s.daily.tx.length <= 45);
});
test('card payments: added once, linked to typed entries, real fares replace estimates', () => {
  const s = D(), d = s.daily, p = (id, amount, shop, date = T, cur = 'SGD') => ({ id, amount, shop, date, cur });
  eq(['BUS/MRT SINGAPORE SG', 'GRAB* RIDE SINGAPORE SG', 'REWE MUNICH DE', 'SG'].map(c.shopName), ['BUS/MRT', 'Grab Ride', 'Rewe Munich', 'Sg']);
  d.commute.on = true; d.tx = [{ id: 'a', date: T, amount: 238, cat: 'd-transit', note: '', auto: true }, { id: 'b', date: '2020-01-01', amount: 238, cat: 'd-transit', note: '', auto: true }, dx(T, 550, 'd-food')];
  c.startBank(s, [p('0', 500, 'KOPITIAM SG')], T); eq([d.commute.on, d.tx.length], [true, 3]); // a card not used for travel
  const list = [p('1', 199, 'BUS/MRT SINGAPORE SG'), p('2', 550, 'KOPITIAM SINGAPORE SG'), p('3', 10, 'BUS/MRT SINGAPORE SG'), p('4', 100000, 'LAWSON TOKYO JP', T, 'JPY'), p('5', 900, 'OLD SHOP', '2020-01-01'), p('6', 1000, 'MYSTERY PTE SG'), { id: 7 }, null];
  eq(c.importBank(s, list, 5, { from: T, name: 'Blue' }), { added: 2, foreign: 1 }); eq([d.commute.on, d.tx[1].card], [false, 'Blue']); eq(d.tx.slice(1).map(t => [t.amount, t.cat, t.bank]), [[550, 'd-food', true], [199, 'd-transit', true], [1000, 'd-other', true]]);
  d.tx.pop(); eq(c.importBank(s, list, 6, { from: T }), { added: 0, foreign: 0 }); // a deleted payment stays deleted
  eq(c.importBank(s, [p('8', 1000, 'MYSTERY PTE SG'), p('9', 1000, 'MYSTERY PTE SG')], 7).added, 2); // same price twice in a day is two payments
  s.settings.start = T; eq(c.importBank(s, [p('10', 300, 'X'), p('11', 400, 'REWE', T, 'EUR')], 8), { added: 1, foreign: 1 }); // away: S$ still tracked, spending abroad isn't
});
test('income from bank emails', () => {
  const s = D(), d = s.daily; d.tx = [dx(T, 8000, 'i-gift')];
  const p = (id, amount, shop, kind = 'in') => ({ id, amount, shop, kind, date: T, cur: 'SGD' });
  eq(c.importBank(s, [p('1', 250000, 'ACME SALARY'), p('2', 8000, 'A FRIEND'), p('3', 500, 'LUNCH CLUB'), p('4', 500, 'SALARY BAR', 'out')], 1).added, 3);
  eq(d.tx.map(t => t.cat), ['i-gift', 'i-salary', 'i-other', 'd-other']); eq(c.dailyStats(s, T.slice(0, 7)).income, 258500);
});
test('subscriptions: monthly, during the exchange, counted once with the card', () => {
  const s = D({ start: '2027-02-01' }), d = s.daily, p = (id, date, amount = 1500) => ({ id, amount, shop: 'NETFLIX', date, cur: 'SGD' });
  d.auto = false; d.subs = [{ id: 'n', name: 'Netflix', amount: 1500, cat: 'd-bills', day: 31, last: '2027-01-30' }];
  eq(c.runSubs(s, '2027-03-01'), 2); eq(d.tx.map(t => t.date), ['2027-01-31', '2027-02-28']); eq(c.runSubs(s, '2027-03-01'), 0);
  d.tx.pop(); eq(c.runSubs(s, '2027-03-02'), 0); // a deleted one stays deleted
  eq(c.importBank(s, [p('a', '2027-02-02')], 1).added, 0); eq([d.tx.length, d.tx[0].bank], [1, true]); // card charged late
  eq(c.importBank(s, [p('b', '2027-03-30')], 2).added, 1); eq(c.runSubs(s, '2027-03-31'), 0); eq(d.tx.length, 2); // card charged early
});
test('recurring costs: monthly charges found, regular shops ignored', () => {
  const s = D(), d = s.daily, t = (note, amount, date, cur = 'SGD') => ({ note, amount, date, cur, cat: 'd-other' }), names = () => c.subIdeas(s, '2027-03-20').map(f => f.name);
  const list = [t('Netflix.com', 1598, '2027-01-15'), t('Netflix.com', 1598, '2027-02-15'), t('Netflix.com', 1598, '2027-03-15'), t('Openai 123X', 2000, '2027-02-10', 'USD'), t('Openai 99Z', 2000, '2027-03-10', 'USD'),
    t('Singtel', 3000, '2027-02-01'), t('Singtel', 3150, '2027-03-01'), t('Kopitiam', 500, '2027-02-10'), t('Kopitiam', 500, '2027-02-12'), t('Kopitiam', 500, '2027-03-12'), t('Uniqlo', 2000, '2027-02-10'), t('Uniqlo', 9000, '2027-03-10'), t('BUS/MRT', 200, '2027-02-10'), t('BUS/MRT', 200, '2027-03-10')];
  d.found = c.findRecurring(list); eq(d.found.map(f => [f.name, f.cur, f.times]), [['Netflix.com', 'SGD', 3], ['Openai 99Z', 'USD', 2], ['Singtel', 'SGD', 2]]);
  d.subs = [{ id: 'n', name: 'Netflix', amount: 1500, cat: 'd-bills', day: 15, last: '2027-03-31' }]; eq(names(), ['Openai 99Z', 'Singtel']);
  d.notSubs = [d.found[2].key]; eq(names(), ['Openai 99Z']); eq(c.subIdeas(s, '2027-06-01'), []); // stopped long ago
  d.found = []; d.tx = [t('Gym', 8000, '2027-02-05'), t('Gym', 8000, '2027-03-05')]; eq(names(), ['Gym']); // works without the card
  d.tx = []; c.runSubs(s, '2027-04-15'); eq(c.importBank(s, [{ id: 'q', cur: 'SGD', amount: 1598, shop: 'NETFLIX.COM SG', date: '2027-04-16' }], 1).added, 0); eq(d.tx.map(x => x.amount), [1598]); // real price wins
});
test('auto tracking off: nothing is added, and nothing is filled in later', () => {
  const s = D(), d = s.daily; Object.assign(d.commute, { on: true, fare: 100, trips: 2, last: '2027-01-07' });
  c.setAuto(s, false, '2027-01-08'); eq(c.runCommute(s, '2027-01-08'), 0);
  c.setAuto(s, true, '2027-01-13'); eq(c.runCommute(s, '2027-01-13'), 1); eq(d.tx[0].date, '2027-01-13');
});
test('quick buttons: often-typed entries are suggested, and lists can be reordered', () => {
  const t = (note, amount, date, o = {}) => ({ note, amount, date, cat: 'd-food', ...o }), three = (n, a, o) => ['01', '02', '03'].map((d, i) => t(n, a + (o?.step || 0) * i, `2027-01-${d}`, o));
  const list = [...three('Mala', 800), ...three('mala ', 800).slice(0, 1), ...three('Cai png', 450, { step: 50 }), ...three('Kopi', 150), ...three('UNIQLO', 900, { bank: true }), t('Once', 100, '2027-01-01')];
  eq(c.favIdeas(list, [{ note: 'KOPI' }]).map(f => [f.note.trim(), f.amount, f.times]), [['Mala', 800, 4], ['Cai png', 0, 3]]);
  const l = [{ id: 'a' }, { id: 'b' }]; eq([c.shift(l, 'a', -1), c.shift(l, 'a', 1), l.map(x => x.id)], [false, true, ['b', 'a']]);
  const s = S(); s.daily.home = [{ id: 'recent', on: false }, { id: 'nope' }, { id: 'recent' }, null]; eq(c.normaliseState(s).daily.home.map(x => x.id + x.on), ['recentfalse', 'savingstrue', 'quicktrue', 'favstrue', 'autotrue', 'monthtrue']);
});
test('own categories: renamed, hidden, added, and used for sorting', () => {
  const s = S(), g = s.settings, q = t => c.parseDaily(t, T, s).cat, names = k => c.shownCats(g, k).map(x => x.name);
  c.saveCat(g, 'daily', 'd-drinks', { name: 'Kopi runs', icon: 'coffee', color: 'violet', words: '' }); eq(g.cats.daily.find(x => x.id === 'd-drinks'), { id: 'd-drinks', on: true, name: 'Kopi runs', color: 'violet' }); // only what differs is stored
  c.saveCat(g, 'daily', 'd-drinks', { name: 'Drinks', icon: 'coffee', color: 'teal', words: '' }); eq(g.cats.daily.find(x => x.id === 'd-drinks'), { id: 'd-drinks', on: true });
  c.saveCat(g, 'daily', 'd-gym1', { name: 'Gym', icon: 'dumbbell', color: 'blue', words: 'activesg, anytime fitness' }); eq(names('daily').slice(-2), ['Gym', 'Other']); // new ones go before Other
  eq([q('anytime fitness 90'), q('ACTIVESG* pool 3'), q('gym 5'), q('fitness 5'), q('lunch 5')], ['d-gym1', 'd-gym1', 'd-gym1', null, 'd-food']);
  s.daily.tx = [dx(T, 5, 'd-food', { note: 'ActiveSG' }), dx(T, 7, 'd-gym1', { note: 'Yoga' })]; eq([q('activesg 5'), q('yoga 5')], ['d-gym1', 'd-gym1']); // chosen words win over last time
  g.cats.daily.find(x => x.id === 'd-food').on = false; eq([q('lunch 5'), names('daily').includes('Food'), c.catOf(g, 'd-food').name], [null, false, 'Food']);
  c.importBank(s, [{ id: 'a', cur: 'SGD', amount: 300, shop: 'ACTIVESG SINGAPORE SG', date: T }, { id: 'b', cur: 'SGD', amount: 400, shop: 'KOUFU SG', date: T }], 1); eq(s.daily.tx.slice(2).map(t => t.cat), ['d-gym1', 'd-other']);
  c.importBank(s, [{ id: 'c', cur: 'SGD', amount: 300, shop: 'ACTIVESG SALARY SG', date: T, kind: 'in' }], 1); eq([s.daily.tx.pop().cat, q('+5 activesg salary')], ['i-salary', 'i-salary']); // these words are for spending only
  const kept = c.normaliseState(JSON.parse(JSON.stringify(s))); eq(kept.settings.cats, g.cats); eq(c.clearDaily(kept, T).settings.cats, g.cats);
  const n = c.dropCat(s, 'daily', 'd-gym1'); eq([n.daily.tx.map(t => t.cat).join(), n.settings.cats.daily.some(x => x.id === 'd-gym1'), s.daily.tx[1].cat], ['d-food,d-other,d-other,d-other', false, 'd-gym1']);
  c.saveCat(g, 'exchange', 'e-ski1', { name: 'Skiing', icon: 'mountain', words: '', outside: true }); eq([c.defaultInBudget('e-ski1', T, g), c.defaultInBudget('groceries', T, g), c.parseQuick('skiing 40', T, [], { cats: c.allCats(g, 'exchange') }).cat], [false, true, 'e-ski1']);
  assert.match(c.dailyCsv(s), /Yoga,Gym,0\.07/);
});
test('categories in a damaged or older backup are repaired', () => {
  const s = S(); s.settings.cats = { exchange: 'x', daily: [null, { id: 'd-other', on: false }, { id: 'd-food' }, { id: 'd-food', name: 'Twice' }, { id: 'd-new1', name: '  Pets ', icon: '"><img>', color: 'nope' }, { id: 'd-nameless' }, { id: 'evil"', name: 'x' }, { id: `d-${'a'.repeat(40)}"><img>`, name: 'x' }, { name: 'No id' }] };
  const l = c.normaliseState(s).settings.cats; eq(l.daily.slice(0, 3), [{ id: 'd-other', on: true }, { id: 'd-food', on: true }, { id: 'd-new1', on: true, name: 'Pets' }]); eq([l.daily.length, l.exchange.length], [DCATS.length + 1, CATS.length]);
  const { cats, ...old } = S().settings; eq(c.catOf(c.normaliseState(s).settings, 'd-new1').icon, 'tag'); eq(c.normaliseState({ ...S(), settings: old }).settings.cats, cats);
});
test('older saves and backups gain an empty everyday tab; clearing one side leaves the other', () => {
  const old = S(); delete old.daily; old.tx = [tx(T, 5)];
  const s = c.normaliseState(JSON.parse(JSON.stringify(old))); eq([s.daily.tx, s.daily.cur, s.daily.commute.on], [[], 'SGD', false]);
  s.daily.tx = [dx(T, 5, 'd-food')]; s.daily.commute.on = true;
  eq([c.clearHistory(s, T).daily.tx.length, c.clearHistory(s, T).tx.length], [1, 0]);
  const n = c.clearDaily(s, T); eq([n.tx.length, n.daily.tx.length, n.daily.commute.on, n.daily.commute.last], [1, 0, true, T]);
  assert.throws(() => c.normaliseState({ ...s, daily: { tx: [{ amount: 'x' }] } }));
  assert.match(c.dailyCsv(s), /Expense,,Food,0\.05/);
});
