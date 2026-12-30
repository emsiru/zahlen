// Loaded before the page is drawn, so the chosen colours never flash.
const applyTheme = s => { document.documentElement.dataset.theme = s?.theme || 'green'; document.documentElement.dataset.mode = s?.mode || 'auto'; };
try { applyTheme(JSON.parse(localStorage.getItem('zahlen.v1') || localStorage.getItem('pfennig.v1'))?.settings); } catch { applyTheme(); }
