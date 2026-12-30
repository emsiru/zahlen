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
export const catById = id => CATS.find(c => c.id === id) || CATS[CATS.length - 1];

// Normalised keywords (lower case, umlauts flattened). Matched as whole words; a trailing * matches a word start.
export const KEYWORDS = {
  mensa: 'mensa cafeteria studierendenwerk studentenwerk',
  groceries: 'rewe edeka aldi lidl netto penny kaufland norma tegut denns alnatura hit supermarkt supermarket groceries grocery einkauf asia* pfand getranke*',
  bakery: 'backer* bakery backwerk brotchen brezel pretzel coffee kaffee cafe starbucks einstein kamps ditsch croissant',
  eatout: 'doner doener kebab kebap restaurant lunch dinner breakfast pizza burger mcdonalds imbiss wurst currywurst falafel sushi ramen lieferando wolt ubereats food essen',
  transport: 'db bahn deutschlandticket ticket bvg mvg hvv vvs kvb rmv vgn mvv ubahn sbahn u-bahn s-bahn tram bus taxi uber bolt lime tier nextbike train semesterticket',
  travel: 'flixbus flixtrain flight hostel hotel airbnb ryanair easyjet lufthansa eurowings scoot booking museum',
  fun: 'beer bier bar club kino cinema party concert konzert biergarten spati spaeti kneipe cocktail* oktoberfest',
  shopping: 'dm rossmann muller mueller amazon zara hm h&m decathlon primark saturn mediamarkt zalando uniqlo clothes shoes drogerie',
  health: 'insurance krankenversicherung versicherung tk aok barmer doctor arzt apotheke pharmacy medicine',
  phone: 'sim o2 vodafone telekom aldi-talk alditalk congstar lebara spotify netflix icloud phone handy',
  uni: 'semesterbeitrag semester tuition books printing copyshop course kurs',
  admin: 'visa anmeldung rundfunkbeitrag gez residence passport post dhl atm bank',
  home: 'rent miete kaution deposit nebenkosten wg',
  other: 'ikea haircut friseur laundry wascherei waschsalon gift household obi bauhaus tedi action woolworth',
};

export const STATES = {
  '': 'Not decided yet', BW: 'Baden-Württemberg', BY: 'Bavaria', BE: 'Berlin', BB: 'Brandenburg', HB: 'Bremen', HH: 'Hamburg',
  HE: 'Hesse', MV: 'Mecklenburg-Vorpommern', NI: 'Lower Saxony', NW: 'North Rhine-Westphalia', RP: 'Rhineland-Palatinate',
  SL: 'Saarland', SN: 'Saxony', ST: 'Saxony-Anhalt', SH: 'Schleswig-Holstein', TH: 'Thuringia',
};

export const BILL_PRESETS = [
  { name: 'Rent (Miete)', cat: 'home', day: 1, amount: 0, hint: 'Tracked outside your monthly budget' },
  { name: 'Health insurance', cat: 'health', day: 15, amount: 14116, hint: 'Public student rate at TK in 2026: €141.16 under 23, €146.29 from 23. Private plans differ.' },
  { name: 'Deutschlandticket', cat: 'transport', day: 1, amount: 6680, hint: '€66.80 from January 2027. Check your semester fee first: it may include a ticket.' },
  { name: 'Phone plan', cat: 'phone', day: 1, amount: 1000, hint: 'Example amount. Enter your own plan.' },
  { name: 'Rundfunkbeitrag', cat: 'admin', day: 15, amount: 1836, hint: '€18.36 per flat, not per person, so share it. A rise to €18.64 has been proposed.' },
  { name: 'Semester fee', cat: 'uni', every: 'once', amount: 0, hint: 'One-off. Your university sets the amount.' },
];

export const CHECKLIST = [
  { id: 'visa', group: 'Before you fly', label: 'Confirm your student visa with the German Embassy', note: 'For long stays the visa is normally issued before you enter, and it can take 8–12 weeks. Ask before booking flights.', cost: 7500, cat: 'admin' },
  { id: 'insure', group: 'Before you fly', label: 'Get health insurance proof', note: 'Needed for your visa and for enrolment.' },
  { id: 'blocked', group: 'Before you fly', label: 'Fund the blocked account', note: 'Save the confirmation (Sperrbestätigung).' },
  { id: 'flight', group: 'Before you fly', label: 'Book flights and first nights', cat: 'travel' },
  { id: 'anmeldung', group: 'First weeks', label: 'Register your address (Anmeldung)', note: 'Due within 2 weeks of moving in. Bring your passport and the landlord’s Wohnungsgeberbestätigung.' },
  { id: 'bank', group: 'First weeks', label: 'Open a current account and start payouts', note: 'Your blocked account pays into it every month.' },
  { id: 'kaution', group: 'First weeks', label: 'Pay the rental deposit (Kaution)', note: 'Legally capped at 3 months’ rent without utilities. You should get it back.', cat: 'home' },
  { id: 'enrol', group: 'First weeks', label: 'Enrol and pay the semester fee', cat: 'uni' },
  { id: 'permit', group: 'First weeks', label: 'Check if you need a residence permit', note: 'Needed if your visa ends before your stay does. Book the Ausländerbehörde early.', cat: 'admin' },
  { id: 'sim', group: 'First weeks', label: 'Get a German SIM', cat: 'phone' },
  { id: 'gez', group: 'First weeks', label: 'Sort out the Rundfunkbeitrag', note: 'One payment per flat. Ask your flatmates who already pays.' },
  { id: 'cancel', group: 'Before you leave', label: 'Cancel phone, tickets and subscriptions', note: 'Check notice periods. Deutschlandticket is usually by the 10th for the end of that month.' },
  { id: 'abmeldung', group: 'Before you leave', label: 'Deregister your address (Abmeldung)', note: 'Keep the certificate: you need it to end other contracts.' },
  { id: 'kback', group: 'Before you leave', label: 'Agree how your deposit comes back', note: 'Landlords can take several months. Give them an account that stays open.' },
  { id: 'pfandback', group: 'Before you leave', label: 'Return your last Pfand bottles' },
];

export const PFAND = [
  { id: 'single', name: 'Single-use bottle or can', value: 25 },
  { id: 'reuse', name: 'Reusable plastic or glass', value: 15 },
  { id: 'beer', name: 'Beer bottle', value: 8 },
];

export const DEFAULT_RATES = { SGD: 1.3864, CHF: 0.9242, CZK: 24.544, DKK: 7.4758, GBP: 0.83415, HUF: 365.35, NOK: 10.6435, PLN: 4.435, SEK: 11.238 };
export const TRAVEL_CURS = ['EUR', 'SGD', 'CHF', 'CZK', 'PLN', 'DKK', 'GBP', 'HUF', 'SEK', 'NOK'];
