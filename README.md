# Zahlen

A private, offline expense tracker for a student exchange in Germany, set up for Munich. It runs in any phone browser and can be installed from Safari with **Share → Add to Home Screen**.

- The Everyday tab keeps day-to-day spending and income in S$, separate from the exchange budget, and can add usual MRT and bus fares automatically.
- Quick buttons, spending categories and the Everyday screen can be changed to suit you.
- Expenses are stored only in the browser or installed app on that device. There is no account or server.
- By default, the only outside request is for exchange rates, checked every few hours while the app is open (frankfurter.dev). No expense data is sent.
- New payments are looked for on opening, every half a minute while the app is open, and by pulling down.
- Optionally, an Apple Shortcut on the Home Screen can add expenses, through a second small script of your own.
- Optionally, payments and income can be read from your bank’s emails by a Google Apps Script you run in your own account. Its link and key stay on the device and out of backups.

## Develop

No build step. `npm start` serves the app at http://localhost:8123 and `npm test` runs the logic tests.

- `js/core.js`: budget maths, text parsing, holidays (tested)
- `js/data.js`: categories, shop names, German fees and the checklist
- `js/app.js`: screens and storage
- `sw.js`: offline support. **Change `VERSION` with every release** or phones keep the old files.

Icons: [Lucide](https://lucide.dev), ISC License.
