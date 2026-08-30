/* Shipping Label Generator — no dependencies, no build step.
 *
 * Everything lives inside this IIFE. In a classic script a top-level
 * `function foo()` becomes a property of `window`, which silently overwrites
 * same-named browser built-ins — a function called `print` would shadow
 * `window.print` and recurse into itself. The wrapper keeps the global object
 * untouched. */
(function () {
'use strict';

const STORE_KEY = 'posting-label:v1';

/* The recipient is deliberately not kept in localStorage, but losing a
   half-typed address to an accidental reload is worse than useless. It lives
   in sessionStorage instead: restored on reload, gone when the tab closes. */
const SESSION_KEY = 'posting-label:to';

/* Bumped whenever DEFAULT_ZOOM changes. A stored zoom written by an older
   version is ignored so the new default actually takes effect; everything
   else in storage (sender address, headings, format) is still honoured. */
const STORE_VERSION = 3;
const DEFAULT_ZOOM = 100;
const THEME_KEY = 'nordic-utility-theme';
const LANGUAGE_KEY = 'shipping-label-language';
let currentLanguage = 'en';

/* Grabbed before anything else can shadow it. */
const nativePrint = window.print.bind(window);
const themeMedia = window.matchMedia('(prefers-color-scheme: dark)');

const FORMATS = {
  'a6-on-a4': {
    page: '@page { size: A4 portrait; margin: 0; }',
    copies: 1,
    noteKey: 'formatNoteA6',
  },
  'thermal': {
    page: '@page { size: 100mm 150mm; margin: 0; }',
    copies: 1,
    noteKey: 'formatNoteThermal',
  },
  'a4-4up': {
    page: '@page { size: A4 portrait; margin: 0; }',
    copies: 4,
    noteKey: 'formatNote4up',
  },
};

/* Countries that write the town before the postcode. Everywhere else in
   this app's country list puts the postcode first ("12345 Berlin"). */
const CITY_BEFORE_POSTCODE = new Set([
  'united kingdom', 'uk', 'great britain', 'england', 'scotland', 'wales',
  'northern ireland', 'ireland', 'united states', 'usa', 'us', 'canada',
  'australia', 'new zealand', 'malta',
]);

const PARTY_FIELDS = ['name', 'company', 'street', 'postcode', 'city', 'country', 'phone', 'email'];

/* Block headings. Anything typed in the "heading translations" fields is
   appended, so "Expéditeur" gives "From / Sender / Expéditeur". */
const HEADINGS = { from: 'From / Sender', to: 'To / Deliver to' };

const I18N = {
  en: {
    pageTitle: 'Shipping Label Generator',
    eyebrow: 'Local · private · print ready',
    intro: 'Turn an address into a clean, correctly sized shipping label.',
    appearance: 'Appearance', language: 'Language',
    themeLight: 'Light', themeSystem: 'System', themeDark: 'Dark',
    labelSize: 'Label size', outputFormat: 'Output format',
    formatA6: 'A6 label on an A4 page — cut it out',
    formatThermal: '100 × 150 mm — thermal label printer',
    format4up: '4 labels per A4 page — 2 × 2 grid',
    formatNoteA6: 'A6 label (105 × 148 mm) on an A4 page',
    formatNoteThermal: 'Page is the label — 100 × 150 mm',
    formatNote4up: '4 identical labels on an A4 page',
    cutBorder: 'Show cut border', uppercaseCity: 'Uppercase recipient city & country',
    postalStandard: '(postal standard)', printBold: 'Print everything in bold',
    textZoom: 'Text zoom', reset: 'reset',
    headingTranslations: 'Heading translations', optional: 'optional',
    addedFrom: 'Added to “From / Sender”', addedTo: 'Added to “To / Deliver to”',
    fromSender: 'From — sender', toRecipient: 'To — recipient', clear: 'clear',
    name: 'Name', company: 'Company', streetAddress: 'Street address',
    oneLine: 'one line per row', postcode: 'Postcode', city: 'City', country: 'Country',
    phone: 'Phone', rememberSender: 'Remember my sender details in this browser',
    swap: '⇅ Swap sender & recipient',
    swapTitle: 'Swap sender and recipient — handy for return labels',
    required: 'required', printPdf: '🖨 Print / Save as PDF', resetAll: 'Reset everything',
    printHintBefore: 'In the print dialog choose', savePdf: 'Save as PDF',
    printHintMiddle: 'set margins to', none: 'None', printHintAfter: 'and scale to',
    printHintEnd: 'so the label keeps its real size.', preview: 'Preview',
    empty: '(not filled in yet)', recipientName: 'recipient name',
    missingStreet: 'street address', missingCity: 'city', missingCountry: 'country',
    resetConfirm: 'Clear both addresses and the saved sender details?',
  },
  fr: {
    pageTitle: 'Générateur d’étiquettes d’expédition',
    eyebrow: 'Local · privé · prêt à imprimer',
    intro: 'Transformez une adresse en une étiquette d’expédition nette et au bon format.',
    appearance: 'Apparence', language: 'Langue',
    themeLight: 'Clair', themeSystem: 'Système', themeDark: 'Sombre',
    labelSize: 'Format de l’étiquette', outputFormat: 'Format de sortie',
    formatA6: 'Étiquette A6 sur une page A4 — à découper',
    formatThermal: '100 × 150 mm — imprimante thermique',
    format4up: '4 étiquettes par page A4 — grille 2 × 2',
    formatNoteA6: 'Étiquette A6 (105 × 148 mm) sur une page A4',
    formatNoteThermal: 'La page est l’étiquette — 100 × 150 mm',
    formatNote4up: '4 étiquettes identiques sur une page A4',
    cutBorder: 'Afficher la bordure de découpe',
    uppercaseCity: 'Ville et pays du destinataire en majuscules',
    postalStandard: '(norme postale)', printBold: 'Tout imprimer en gras',
    textZoom: 'Zoom du texte', reset: 'réinitialiser',
    headingTranslations: 'Traductions des en-têtes', optional: 'facultatif',
    addedFrom: 'Ajouté à « From / Sender »', addedTo: 'Ajouté à « To / Deliver to »',
    fromSender: 'Expéditeur', toRecipient: 'Destinataire', clear: 'effacer',
    name: 'Nom', company: 'Entreprise', streetAddress: 'Adresse',
    oneLine: 'une ligne par rangée', postcode: 'Code postal', city: 'Ville', country: 'Pays',
    phone: 'Téléphone', rememberSender: 'Mémoriser les coordonnées de l’expéditeur dans ce navigateur',
    swap: '⇅ Permuter l’expéditeur et le destinataire',
    swapTitle: 'Permuter l’expéditeur et le destinataire — utile pour les retours',
    required: 'obligatoire', printPdf: '🖨 Imprimer / Enregistrer en PDF',
    resetAll: 'Tout réinitialiser', printHintBefore: 'Dans la boîte de dialogue, choisissez',
    savePdf: 'Enregistrer au format PDF', printHintMiddle: 'définissez les marges sur',
    none: 'Aucune', printHintAfter: 'et l’échelle sur',
    printHintEnd: 'afin que l’étiquette conserve sa taille réelle.', preview: 'Aperçu',
    empty: '(pas encore renseigné)', recipientName: 'nom du destinataire',
    missingStreet: 'adresse', missingCity: 'ville', missingCountry: 'pays',
    resetConfirm: 'Effacer les deux adresses et les coordonnées enregistrées de l’expéditeur ?',
  },
};

function t(key) {
  return I18N[currentLanguage][key] || I18N.en[key] || key;
}

function heading(which, extra) {
  return extra ? `${HEADINGS[which]} / ${extra}` : HEADINGS[which];
}

const $ = (id) => document.getElementById(id);

const els = {
  form: $('label-form'),
  sheet: $('sheet'),
  sheetWrap: $('sheet-wrap'),
  stage: $('stage'),
  format: $('format'),
  cutmarks: $('cutmarks'),
  uppercase: $('uppercase'),
  bold: $('bold'),
  remember: $('remember-sender'),
  headingFrom: $('heading-from'),
  headingTo: $('heading-to'),
  headingPreview: $('heading-preview'),
  zoom: $('zoom'),
  zoomValue: $('zoom-value'),
  zoomNote: $('zoom-note'),
  errors: $('errors'),
  sizeNote: $('size-note'),
};

/* ---------------------------------------------------------------- *
 * Appearance
 * ---------------------------------------------------------------- */

function preferredTheme() {
  return themeMedia.matches ? 'dark' : 'light';
}

function applyTheme(choice, persist = true) {
  const selected = ['light', 'system', 'dark'].includes(choice) ? choice : 'system';
  if (selected === 'system') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.dataset.theme = selected;

  for (const button of document.querySelectorAll('[data-theme-choice]')) {
    button.setAttribute('aria-pressed', String(button.dataset.themeChoice === selected));
  }

  const resolved = selected === 'system' ? preferredTheme() : selected;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = resolved === 'dark' ? '#0f1320' : '#f6f8fb';

  if (persist) {
    try { localStorage.setItem(THEME_KEY, selected); } catch (_) { /* storage is optional */ }
  }
}

function initTheme() {
  let choice = 'system';
  try { choice = localStorage.getItem(THEME_KEY) || choice; } catch (_) { /* use system */ }
  applyTheme(choice, false);

  for (const button of document.querySelectorAll('[data-theme-choice]')) {
    button.addEventListener('click', () => applyTheme(button.dataset.themeChoice));
  }

  themeMedia.addEventListener('change', () => {
    if (!document.documentElement.hasAttribute('data-theme')) applyTheme('system', false);
  });
}

function applyLanguage(language, persist = true) {
  currentLanguage = language === 'fr' ? 'fr' : 'en';
  document.documentElement.lang = currentLanguage;

  for (const node of document.querySelectorAll('[data-i18n]')) {
    node.textContent = t(node.dataset.i18n);
  }
  for (const node of document.querySelectorAll('[data-i18n-aria-label]')) {
    node.setAttribute('aria-label', t(node.dataset.i18nAriaLabel));
  }
  for (const node of document.querySelectorAll('[data-i18n-title]')) {
    node.title = t(node.dataset.i18nTitle);
  }
  for (const button of document.querySelectorAll('[data-language-choice]')) {
    button.setAttribute('aria-pressed', String(button.dataset.languageChoice === currentLanguage));
  }

  if (!els.errors.hidden) {
    const missing = REQUIRED
      .filter(([id]) => $(id).value.trim() === '')
      .map(([, labelKey]) => t(labelKey));
    els.errors.textContent = missingMessage(missing);
  }

  if (persist) {
    try { localStorage.setItem(LANGUAGE_KEY, currentLanguage); } catch (_) { /* storage is optional */ }
  }
}

function initLanguage() {
  let language = document.documentElement.lang === 'fr' ? 'fr' : 'en';
  try { language = localStorage.getItem(LANGUAGE_KEY) || language; } catch (_) { /* use markup language */ }
  applyLanguage(language, false);

  for (const button of document.querySelectorAll('[data-language-choice]')) {
    button.addEventListener('click', () => {
      applyLanguage(button.dataset.languageChoice);
      render();
    });
  }
}

/* ---------------------------------------------------------------- *
 * Reading the form
 * ---------------------------------------------------------------- */

function readParty(prefix) {
  const party = {};
  for (const f of PARTY_FIELDS) party[f] = $(`${prefix}-${f}`).value.trim();
  return party;
}

function readState() {
  return {
    format: els.format.value,
    cutmarks: els.cutmarks.checked,
    uppercase: els.uppercase.checked,
    bold: els.bold.checked,
    zoom: Number(els.zoom.value) / 100,
    headings: {
      from: els.headingFrom.value.trim(),
      to: els.headingTo.value.trim(),
    },
    from: readParty('from'),
    to: readParty('to'),
  };
}

/* ---------------------------------------------------------------- *
 * Turning a party into printed address lines
 * ---------------------------------------------------------------- */

function cityPostcodeLine(party) {
  const { postcode, city, country } = party;
  if (!postcode) return city;
  if (!city) return postcode;
  return CITY_BEFORE_POSTCODE.has(country.toLowerCase())
    ? `${city} ${postcode}`
    : `${postcode} ${city}`;
}

/* Returns [{ text, cls }] in postal order: name, company, street, town, country. */
function addressLines(party, opts) {
  const shout = (s) => (opts.uppercase ? s.toUpperCase() : s);
  const lines = [];

  if (party.name) lines.push({ text: party.name, cls: 'name' });
  if (party.company) lines.push({ text: party.company, cls: 'company' });

  for (const raw of party.street.split('\n')) {
    const line = raw.trim();
    if (line) lines.push({ text: line, cls: 'street' });
  }

  const town = cityPostcodeLine(party);
  if (town) lines.push({ text: shout(town), cls: 'citypost' });
  if (party.country) lines.push({ text: shout(party.country), cls: 'country' });

  return lines;
}

/* ---------------------------------------------------------------- *
 * Building the label
 * ---------------------------------------------------------------- */

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}

function partyBlock(party, { title, cls, uppercase }) {
  const block = el('div', cls);
  block.appendChild(el('div', 'label__title', title));

  const lines = addressLines(party, { uppercase });
  const body = el('div', 'lines');

  if (lines.length === 0) {
    body.appendChild(el('div', 'label__empty', t('empty')));
  } else {
    for (const line of lines) body.appendChild(el('div', line.cls, line.text));
  }
  block.appendChild(body);

  const contact = el('div', 'contact');
  if (party.phone) contact.appendChild(el('span', 'phone', `Tel. ${party.phone}`));
  if (party.email) contact.appendChild(el('span', 'email', party.email));
  if (contact.childElementCount) block.appendChild(contact);

  return block;
}

function buildLabel(state) {
  const label = el('div', 'label'
    + (state.cutmarks ? ' label--cut' : '')
    + (state.bold ? ' label--bold' : ''));
  /* The sender block is never uppercased — only the delivery address
     follows the postal convention, since that is what gets sorted. */
  label.appendChild(partyBlock(state.from, {
    title: heading('from', state.headings.from),
    cls: 'label__from',
    uppercase: false,
  }));
  label.appendChild(partyBlock(state.to, {
    title: heading('to', state.headings.to),
    cls: 'label__to',
    uppercase: state.uppercase,
  }));
  return label;
}

/* ---------------------------------------------------------------- *
 * Fitting, scaling, rendering
 * ---------------------------------------------------------------- */

/* Floor for the automatic shrink. Lowered when the base sizes were rebased
   × 1.4, so a very long address can still be squeezed as small in absolute
   terms as it could before. */
const MIN_FIT = 0.35;

/* The zoom slider sets the target size; this walks it back down only far
   enough to stop a long address being clipped. Returns what was applied so
   the caller can say when zoom was overridden. */
function shrinkToFit(label, zoom) {
  let fit = zoom;
  label.style.setProperty('--fit', fit);
  while (label.scrollHeight > label.clientHeight && fit > MIN_FIT) {
    fit = Math.round((fit - 0.04) * 100) / 100;
    label.style.setProperty('--fit', fit);
  }
  return fit;
}

/* The sheet is drawn at true physical size, then transform-scaled to fit
   the preview column. Print styles drop the transform again. */
function scalePreview() {
  const sheet = els.sheet;
  sheet.style.transform = 'none';
  els.sheetWrap.style.width = '';
  els.sheetWrap.style.height = '';

  const w = sheet.offsetWidth;
  const h = sheet.offsetHeight;
  if (!w || !h) return;

  const stageStyle = getComputedStyle(els.stage);
  const availW = els.stage.clientWidth
    - parseFloat(stageStyle.paddingLeft) - parseFloat(stageStyle.paddingRight);
  const availH = Math.max(320, window.innerHeight * 0.72);

  const scale = Math.min(1, availW / w, availH / h);
  sheet.style.transform = `scale(${scale})`;
  els.sheetWrap.style.width = `${w * scale}px`;
  els.sheetWrap.style.height = `${h * scale}px`;
}

function render() {
  const state = readState();
  const format = FORMATS[state.format] || FORMATS['a6-on-a4'];

  $('page-rule').textContent = format.page;
  els.sheet.dataset.format = state.format;
  els.sizeNote.textContent = t(format.noteKey);

  els.headingPreview.textContent =
    currentLanguage === 'fr'
      ? `S’imprime sous la forme « ${heading('from', state.headings.from)} » et « ${heading('to', state.headings.to)} ».`
      : `Prints as “${heading('from', state.headings.from)}” and “${heading('to', state.headings.to)}”.`;

  els.sheet.replaceChildren();
  for (let i = 0; i < format.copies; i++) els.sheet.appendChild(buildLabel(state));

  els.zoomValue.textContent = `${Math.round(state.zoom * 100)} %`;

  let applied = state.zoom;
  for (const label of els.sheet.querySelectorAll('.label')) {
    applied = Math.min(applied, shrinkToFit(label, state.zoom));
  }

  /* Say so when the address was too long to honour the requested zoom,
     rather than silently ignoring the slider. */
  const overridden = applied < state.zoom - 0.001;
  els.zoomNote.hidden = !overridden;
  if (overridden) {
    els.zoomNote.textContent = currentLanguage === 'fr'
      ? `L’adresse est trop longue pour ${Math.round(state.zoom * 100)} % — `
        + `réduite à ${Math.round(applied * 100)} % pour éviter toute coupure.`
      : `Address is too long for ${Math.round(state.zoom * 100)} % — `
        + `shrunk to ${Math.round(applied * 100)} % so nothing is cut off.`;
  }

  scalePreview();
  save(state);
}

/* ---------------------------------------------------------------- *
 * Persistence — sender details and layout choices only
 * ---------------------------------------------------------------- */

function saveRecipient(to) {
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(to));
  } catch (_) { /* storage unavailable — the form still works */ }
}

/* Always clears the fields first. A browser that ignores autocomplete="off"
   can refill this block across a reload with its own address profile, mapped
   by guesswork, so whatever is sitting there on load is not trustworthy —
   only what we saved ourselves is. */
function restoreRecipient() {
  for (const f of PARTY_FIELDS) $(`to-${f}`).value = '';

  let saved = null;
  try {
    saved = JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null');
  } catch (_) { /* ignore corrupt data */ }
  if (!saved) return;

  for (const f of PARTY_FIELDS) {
    if (typeof saved[f] === 'string') $(`to-${f}`).value = saved[f];
  }
}

function save(state) {
  saveRecipient(state.to);
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({
      v: STORE_VERSION,
      format: state.format,
      cutmarks: state.cutmarks,
      uppercase: state.uppercase,
      bold: state.bold,
      zoom: state.zoom,
      headings: state.headings,
      remember: els.remember.checked,
      from: els.remember.checked ? state.from : null,
    }));
  } catch (_) { /* private browsing — preferences just won't stick */ }
}

function restore() {
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
  } catch (_) { /* ignore corrupt data */ }
  if (!saved) return;

  if (saved.format && FORMATS[saved.format]) els.format.value = saved.format;
  if (typeof saved.cutmarks === 'boolean') els.cutmarks.checked = saved.cutmarks;
  if (typeof saved.uppercase === 'boolean') els.uppercase.checked = saved.uppercase;
  if (typeof saved.bold === 'boolean') els.bold.checked = saved.bold;
  if (typeof saved.remember === 'boolean') els.remember.checked = saved.remember;

  /* A zoom saved before STORE_VERSION 2 predates the current default, so it
     is discarded rather than pinning the label to the old smaller size. */
  if (saved.v >= STORE_VERSION && Number.isFinite(saved.zoom)) {
    const pct = Math.round(saved.zoom * 100);
    els.zoom.value = Math.min(Number(els.zoom.max), Math.max(Number(els.zoom.min), pct));
  }

  if (saved.headings) {
    if (saved.headings.from) els.headingFrom.value = saved.headings.from;
    if (saved.headings.to) els.headingTo.value = saved.headings.to;
  }

  if (saved.from) {
    for (const f of PARTY_FIELDS) {
      if (saved.from[f]) $(`from-${f}`).value = saved.from[f];
    }
  }
}

/* ---------------------------------------------------------------- *
 * Validation
 * ---------------------------------------------------------------- */

const REQUIRED = [
  ['to-name', 'recipientName'],
  ['to-street', 'missingStreet'],
  ['to-city', 'missingCity'],
  ['to-country', 'missingCountry'],
];

function missingMessage(missing) {
  return currentLanguage === 'fr'
    ? `Champs manquants : ${missing.join(', ')}.`
    : `Still missing: ${missing.join(', ')}.`;
}

function validate() {
  const missing = [];
  let firstEmpty = null;

  for (const [id, labelKey] of REQUIRED) {
    const input = $(id);
    const empty = input.value.trim() === '';
    input.closest('.field').classList.toggle('invalid', empty);
    if (empty) {
      missing.push(t(labelKey));
      if (!firstEmpty) firstEmpty = input;
    }
  }

  if (firstEmpty) {
    els.errors.textContent = missingMessage(missing);
    els.errors.hidden = false;
    firstEmpty.focus();
    return false;
  }
  els.errors.hidden = true;
  return true;
}

/* ---------------------------------------------------------------- *
 * Printing
 * ---------------------------------------------------------------- */

function slug(s) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function printLabel() {
  if (!validate()) return;

  /* Browsers use the document title as the default "Save as PDF" filename. */
  const to = readParty('to');
  const name = slug(to.name || to.city) || 'label';
  const original = document.title;
  document.title = `shipping-label-${name}`;

  const restoreTitle = () => { document.title = original; };
  window.addEventListener('afterprint', restoreTitle, { once: true });
  setTimeout(restoreTitle, 60000);  // fallback if afterprint never fires

  nativePrint();
}

/* ---------------------------------------------------------------- *
 * Wiring
 * ---------------------------------------------------------------- */

function swapParties() {
  for (const f of PARTY_FIELDS) {
    const a = $(`from-${f}`);
    const b = $(`to-${f}`);
    [a.value, b.value] = [b.value, a.value];
  }
  render();
}

function clearParty(prefix) {
  for (const f of PARTY_FIELDS) $(`${prefix}-${f}`).value = '';
  render();
}

function init() {
  initTheme();
  initLanguage();
  restore();
  restoreRecipient();
  render();

  /* Form restoration can land after our scripts run, so re-assert our own
     values once the page has fully loaded. */
  window.addEventListener('load', () => {
    const snapshot = () => JSON.stringify(PARTY_FIELDS.map((f) => $(`to-${f}`).value));
    const before = snapshot();
    restoreRecipient();
    if (snapshot() !== before) render();
  });

  els.form.addEventListener('input', render);
  els.form.addEventListener('change', render);
  els.form.addEventListener('submit', (e) => { e.preventDefault(); printLabel(); });

  $('print').addEventListener('click', printLabel);
  $('swap').addEventListener('click', swapParties);
  $('zoom-reset').addEventListener('click', () => {
    els.zoom.value = DEFAULT_ZOOM;
    render();
  });
  $('reset-all').addEventListener('click', () => {
    if (!confirm(t('resetConfirm'))) return;
    try { localStorage.removeItem(STORE_KEY); } catch (_) { /* nothing to clear */ }
    try { sessionStorage.removeItem(SESSION_KEY); } catch (_) { /* nothing to clear */ }
    /* Called off the prototype: any control named or id'd "reset" would
       otherwise shadow this method on the form itself. */
    HTMLFormElement.prototype.reset.call(els.form);
    els.errors.hidden = true;
    for (const f of els.form.querySelectorAll('.field.invalid')) f.classList.remove('invalid');
    render();
  });

  for (const btn of els.form.querySelectorAll('[data-clear]')) {
    btn.addEventListener('click', () => clearParty(btn.dataset.clear));
  }

  window.addEventListener('resize', scalePreview);
  /* Web fonts / late layout can change metrics — re-fit once settled. */
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(render);
}

init();

}());
