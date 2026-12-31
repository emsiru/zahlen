// Categories, merchants and German reference data. Prices checked 30 Dec 2026; all are editable in the app.
export const CATS = [
  { id: 'mensa', name: 'Mensa', icon: 'utensils' },
  { id: 'groceries', name: 'Groceries', icon: 'shopping-cart' },
  { id: 'bakery', name: 'Bakery & café', short: 'Bakery', icon: 'croissant' },
  { id: 'eatout', name: 'Eating out', icon: 'sandwich' },
  { id: 'transport', name: 'Transport', icon: 'tram-front' },
  { id: 'travel', name: 'Travel', icon: 'luggage' },
  { id: 'fun', name: 'Going out', icon: 'beer' },
  { id: 'shopping', name: 'Shopping', icon: 'shopping-bag' },
  { id: 'health', name: 'Insurance & health', short: 'Health', icon: 'heart-pulse' },
  { id: 'phone', name: 'Phone & subs', short: 'Phone', icon: 'smartphone' },
  { id: 'uni', name: 'University', short: 'Uni', icon: 'graduation-cap' },
  { id: 'admin', name: 'Admin & fees', short: 'Admin', icon: 'file-text' },
  { id: 'home', name: 'Rent & deposit', short: 'Rent', icon: 'house', outside: true },
  { id: 'other', name: 'Household & other', short: 'Other', icon: 'washing-machine' },
];
// Everyday tab: life at home, separate from the exchange. Income ids start with i-.
export const DCATS = [
  { id: 'd-transit', name: 'MRT & bus', icon: 'tram-front', color: 'blue' },
  { id: 'd-food', name: 'Food', icon: 'soup', color: 'orange' },
  { id: 'd-drinks', name: 'Drinks', icon: 'coffee', color: 'teal' },
  { id: 'd-groceries', name: 'Groceries', icon: 'shopping-cart', color: 'amber' },
  { id: 'd-ride', name: 'Grab & taxi', icon: 'car-taxi-front', color: 'pink' },
  { id: 'd-shopping', name: 'Shopping', icon: 'shopping-bag', color: 'green' },
  { id: 'd-fun', name: 'Going out', icon: 'ticket', color: 'violet' },
  { id: 'd-bills', name: 'Bills & subs', icon: 'smartphone', color: 'red' },
  { id: 'd-health', name: 'Health', icon: 'heart-pulse', color: 'slate' },
  { id: 'd-other', name: 'Other', icon: 'tag', color: 'grey' },
];
export const ICATS = [
  { id: 'i-salary', name: 'Salary', icon: 'briefcase-business' },
  { id: 'i-allowance', name: 'Allowance', icon: 'hand-coins' },
  { id: 'i-gift', name: 'Gift', icon: 'gift' },
  { id: 'i-other', name: 'Other income', icon: 'plus' },
];
// Colours a person can give an everyday category, in an order checked for colour-blind safety. The values are in app.css.
export const COLORS = Object.entries({ blue: 'Blue', orange: 'Orange', teal: 'Teal', amber: 'Amber', pink: 'Pink', green: 'Green', violet: 'Violet', red: 'Red', slate: 'Slate', grey: 'Grey' });
// Icons offered for a category, roughly grouped by what they're for.
export const CAT_ICONS = 'utensils soup sandwich hamburger pizza fish apple croissant cake-slice ice-cream-cone coffee cup-soda beer wine shopping-cart shopping-bag shirt watch gem glasses scissors sparkles tram-front bus car-taxi-front bike fuel plane luggage hotel mountain tree-palm waves dumbbell trophy gamepad-2 dices music headphones clapperboard ticket tv camera palette book-open graduation-cap smartphone house washing-machine wrench heart-pulse pill stethoscope baby dog cat flower-2 gift hand-heart church piggy-bank landmark receipt file-text star tag'.split(' ');

// Normalised keywords (lower case, umlauts flattened). Matched as whole words; a trailing * matches a word start.
export const KEYWORDS = {
  mensa: 'mensa stucafe stubistro cafeteria studierendenwerk studentenwerk',
  groceries: 'rewe edeka aldi lidl netto penny kaufland norma tegut denns alnatura hit supermarkt supermarket groceries grocery einkauf asia* pfand getranke*',
  bakery: 'backer* bakery backwerk brotchen brezel pretzel coffee kaffee cafe starbucks einstein kamps ditsch croissant',
  eatout: 'doner doener kebab kebap restaurant lunch dinner breakfast pizza burger mcdonalds imbiss wurst currywurst falafel sushi ramen lieferando wolt ubereats food essen',
  transport: 'db bahn deutschlandticket ticket bvg mvg hvv vvs kvb rmv vgn mvv ubahn sbahn u-bahn s-bahn tram bus taxi uber bolt lime tier nextbike train semesterticket',
  travel: 'flixbus flixtrain flight hostel hotel airbnb ryanair easyjet lufthansa eurowings scoot booking museum',
  fun: 'beer bier bar club kino cinema party concert konzert biergarten spati spaeti kneipe augustiner hofbrauhaus wiesn cocktail* oktoberfest',
  shopping: 'dm rossmann muller mueller amazon zara hm h&m decathlon primark saturn mediamarkt zalando uniqlo clothes shoes drogerie',
  health: 'insurance krankenversicherung versicherung tk aok barmer doctor arzt apotheke pharmacy medicine',
  phone: 'sim o2 vodafone telekom aldi-talk alditalk congstar lebara spotify netflix icloud phone handy',
  uni: 'tum semesterbeitrag semester tuition books printing copyshop course kurs',
  admin: 'expatrio kvr visa anmeldung rundfunkbeitrag gez residence passport post dhl atm bank',
  home: 'rent miete kaution deposit nebenkosten wg',
  other: 'ikea haircut friseur laundry wascherei waschsalon gift household obi bauhaus tedi action woolworth',
};

export const DAILY_KEYWORDS = {
  'i-salary': 'salary pay payday paycheck wages stipend internship bonus',
  'i-allowance': 'allowance',
  'i-gift': 'angpow angbao angpao',
  'i-other': 'refund cashback income',
  'd-transit': 'mrt bus lrt simplygo ezlink ez-link train transit commute',
  'd-food': 'lunch dinner breakfast supper brunch hawker food koufu foodpanda deliveroo mcdonalds macs kfc subway prata mala noodles noodle rice ramen sushi canteen kopitiam foodcourt',
  'd-drinks': 'kopi teh coffee starbucks liho koi bbt boba gongcha chagee luckin toastbox drink drinks',
  'd-groceries': 'ntuc fairprice giant donki cheers 7-eleven groceries grocery supermarket',
  'd-ride': 'grab gojek tada ryde taxi zig cab',
  'd-shopping': 'shopee lazada uniqlo amazon taobao daiso popular watsons guardian clothes shoes',
  'd-fun': 'movie movies cinema gv ktv karaoke bar beer concert bowling game games',
  'd-bills': 'singtel starhub m1 circles simba spotify netflix icloud phone gym insurance subscription',
  'd-health': 'doctor clinic polyclinic dentist medicine physio',
  'd-other': 'gift haircut laundry donation',
};

// Colours live in app.css under the matching data-theme.
export const THEMES = [['green', 'Green'], ['blue', 'Blue'], ['violet', 'Violet'], ['raspberry', 'Raspberry'], ['gold', 'Gold']];

export const STATES = {
  '': 'Not decided yet', BW: 'Baden-Württemberg', BY: 'Bavaria', BE: 'Berlin', BB: 'Brandenburg', HB: 'Bremen', HH: 'Hamburg',
  HE: 'Hesse', MV: 'Mecklenburg-Vorpommern', NI: 'Lower Saxony', NW: 'North Rhine-Westphalia', RP: 'Rhineland-Palatinate',
  SL: 'Saarland', SN: 'Saxony', ST: 'Saxony-Anhalt', SH: 'Schleswig-Holstein', TH: 'Thuringia',
};

export const BILL_PRESETS = [
  { key: 'rent', name: 'Rent (Miete)', cat: 'home', day: 1, amount: 0, hint: 'Tracked outside your monthly budget. Student dorms are about €300–400, private rooms about €600–1,000.' },
  { key: 'health', name: 'Health insurance', cat: 'health', day: 15, amount: 14116, hint: 'Public student rate at TK: €141.16 under 23, €146.29 from 23. Check the amount in your Expatrio contract.' },
  { key: 'ticket', name: 'Student Deutschlandticket', cat: 'transport', day: 1, amount: 4680, hint: '€46.80 for students in Bavaria from January 2027. Guest students don’t qualify, so ask MVG whether exchange students do.' },
  { key: 'dticket', name: 'Deutschlandticket', cat: 'transport', day: 1, amount: 6680, hint: '€66.80 from January 2027. Only if you can’t get the student price.' },
  { key: 'phone', name: 'Phone plan', cat: 'phone', day: 1, amount: 1000, hint: 'Example amount. Enter your own plan.' },
  { key: 'gez', name: 'Rundfunkbeitrag', cat: 'admin', day: 15, amount: 1836, hint: '€18.36 per flat, so share it. Exchange students aren’t exempt. A rise to €18.64 has been proposed.' },
  { key: 'expatrio', name: 'Expatrio fee', cat: 'admin', day: 1, amount: 0, hint: 'Enter the monthly fee in your contract, if you have one.' },
  { key: 'semester', name: 'TUM semester fee', cat: 'uni', every: 'once', amount: 9700, hint: '€97 for summer semester 2027 in Munich, Garching and Weihenstephan. Exchange students pay it too.' },
];

export const CHECKLIST = [
  { id: 'visa', group: 'Before you fly', label: 'Apply for your student visa', note: 'Singapore isn’t on TUM’s visa-free list. Apply at the German Embassy as soon as you have your admission letter: it can take 8–12 weeks. Don’t enter as a tourist.', cost: 7500, cat: 'admin' },
  { id: 'blocked', group: 'Before you fly', label: 'Fund your Expatrio blocked account', note: 'Ask the embassy how many months it must cover, then save the confirmation for your visa.' },
  { id: 'insure', group: 'Before you fly', label: 'Set up German public health insurance', note: 'TUM needs proof from a public insurer such as TK before you can enrol. Check that your Expatrio plan is the public option.' },
  { id: 'housing', group: 'Before you fly', label: 'Find a room', note: 'TUM has a limited number of dorm places for exchange students, so apply early.', cat: 'home' },
  { id: 'enrol', group: 'Before you fly', label: 'Enrol and pay the TUM semester fee', note: 'Enrolment counts only once TUM has your payment and insurance proof.', cost: 9700, cat: 'uni' },
  { id: 'flight', group: 'Before you fly', label: 'Book flights', note: 'TUM advises waiting until your visa is approved.', cat: 'travel' },
  { id: 'anmeldung', group: 'First weeks', label: 'Register your address (Anmeldung)', note: 'Due within 14 days of moving in, at a KVR Bürgerbüro. Book early: slots run short at semester start. Bring your passport, the form and the landlord’s Wohnungsgeberbestätigung.' },
  { id: 'bank', group: 'First weeks', label: 'Open a bank account and start Expatrio payouts', note: 'Follow the activation steps in your Expatrio portal.' },
  { id: 'card', group: 'First weeks', label: 'Collect your TUM student card', note: 'The email comes in March for summer semester or September for winter.' },
  { id: 'transit', group: 'First weeks', label: 'Order your transport ticket', note: 'Use your TUMonline enrolment certificate as proof for the student price.', cat: 'transport' },
  { id: 'permit', group: 'First weeks', label: 'Check if you need a residence permit', note: 'You don’t if your visa covers your whole stay. If it doesn’t, apply at the KVR at least 6 weeks before it expires.', cost: 10000, cat: 'admin' },
  { id: 'kaution', group: 'First weeks', label: 'Pay the rental deposit (Kaution)', note: 'Legally capped at 3 months’ rent without utilities. You should get it back.', cat: 'home' },
  { id: 'sim', group: 'First weeks', label: 'Get a German SIM', cat: 'phone' },
  { id: 'gez', group: 'First weeks', label: 'Sort out the Rundfunkbeitrag', note: 'One payment per flat. Ask your flatmates who already pays.' },
  { id: 'cancel', group: 'Before you leave', label: 'Cancel your ticket, phone and subscriptions', note: 'Cancel the Deutschlandticket by the 10th to stop it from the next month.' },
  { id: 'abmeldung', group: 'Before you leave', label: 'Deregister your address (Abmeldung)', note: 'Keep the certificate. You may need it to end other contracts.' },
  { id: 'stay', group: 'Before you leave', label: 'Get your Confirmation of Stay signed', note: 'If your home university asks for one, your TUM school signs it.' },
  { id: 'close', group: 'Before you leave', label: 'End your insurance and close your Expatrio account', note: 'Ask how any remaining money is paid back to you.' },
  { id: 'kback', group: 'Before you leave', label: 'Agree how your rental deposit comes back', note: 'Landlords can take several months. Give them an account that stays open.' },
  { id: 'pfandback', group: 'Before you leave', label: 'Return your last Pfand bottles' },
];

export const PFAND = [
  { id: 'single', name: 'Single-use bottle or can', value: 25 },
  { id: 'reuse', name: 'Reusable plastic or glass', value: 15 },
  { id: 'beer', name: 'Beer bottle', value: 8 },
];

export const DEFAULT_RATES = { SGD: 1.3864, CHF: 0.9242, CZK: 24.544, DKK: 7.4758, GBP: 0.83415, HUF: 365.35, NOK: 10.6435, PLN: 4.435, SEK: 11.238 };
export const TRAVEL_CURS = ['EUR', 'SGD', 'CHF', 'CZK', 'PLN', 'DKK', 'GBP', 'HUF', 'SEK', 'NOK'];
