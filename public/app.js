// Interfaccia e stato. Il testo dell'utente entra nel DOM solo tramite textContent.
import { CATEGORIES, parseEntry, parseCommand, parseAmount, learnCategory, isoDate } from './parser.js';
import {
  monthSummary, groupByDay, shiftMonth, shiftDay, searchExpenses, suggest,
  budgetAlert, budgetLevel, budgetPercent, compareMonths,
} from './stats.js';
import { generateRecurring } from './recurring.js';
import { initPlanning } from './planning.js';
import { drawDonut } from './chart.js';
import { backupReminder } from './backup.js';
import { initSettings, openSettings, backupNow } from './settings.js';
import * as db from './db.js';

const $ = (id) => document.getElementById(id);
const input = $('entry');
const categorySelect = $('preview-category');
const amountInput = $('preview-amount');
const noteInput = $('preview-note');

// useGrouping: senza, in italiano 1500 resta "1500,00 €" invece di "1.500,00 €".
const money = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', useGrouping: 'always' });
const monthName = new Intl.DateTimeFormat('it-IT', { month: 'long' });
const monthFormat = new Intl.DateTimeFormat('it-IT', { month: 'long', year: 'numeric' });
const shortDay = new Intl.DateTimeFormat('it-IT', { weekday: 'short', day: 'numeric', month: 'short' });
const shortDayYear = new Intl.DateTimeFormat('it-IT', {
  weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
});

const today = () => isoDate(new Date());
const fromIso = (iso) => new Date(`${iso}T00:00:00`);
const italianDate = (iso) => iso.split('-').reverse().join('/');

const state = {
  month: today().slice(0, 7),
  category: null, // filtro per categoria
  day: null, // filtro per giorno (YYYY-MM-DD)
  chosenCategory: null, // categoria scelta a mano nell'anteprima
  chosenAmount: null, // prezzo scritto a mano nell'anteprima (testo)
  query: null, // testo cercato; null se la ricerca è chiusa
};

// Il campo della nota compare solo se richiesto, per non allargare la barra.
let noteOpen = false;

// Copie in memoria, aggiornate a ogni disegno: servono mentre si scrive.
let history = [];
let learned = {};
let budgets = {};

function dayLabel(iso) {
  const now = today();
  if (iso === now) return 'Oggi';
  if (iso === shiftDay(now, -1)) return 'Ieri';
  return (iso.slice(0, 4) === now.slice(0, 4) ? shortDay : shortDayYear).format(fromIso(iso));
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const CATEGORY_ICONS = {
  Spesa: '🛒', Ristoranti: '🍽️', Trasporti: '🚗', Casa: '🏠', Salute: '💊',
  Svago: '🎬', Shopping: '🛍️', Entrate: '💰', Altro: '📦',
};

// Il disegno della categoria è solo decorativo: il nome è scritto accanto.
function avatar(category) {
  const node = element('span', `avatar cat-${category}`, CATEGORY_ICONS[category]);
  node.setAttribute('aria-hidden', 'true');
  return node;
}

const signedAmount = (e) => (e.kind === 'income' ? '+' : '') + money.format(e.amount);

// --- Riepilogo e lista -------------------------------------------------------

let renderCount = 0;

async function render() {
  const current = ++renderCount;
  const [items, previousItems, all, rules, limits, lastBackupAt, hiddenUntil] = await Promise.all([
    db.listByMonth(state.month),
    db.listByMonth(shiftMonth(state.month, -1)),
    db.allExpenses(),
    db.getSetting('learned'),
    db.getSetting('budgets'),
    db.getSetting('lastBackupAt'),
    db.getSetting('reminderHiddenUntil'),
  ]);
  if (current !== renderCount) return; // nel frattempo è partito un disegno più recente
  history = all;
  learned = rules ?? {};
  budgets = limits ?? {};

  $('month-title').textContent = monthFormat.format(fromIso(`${state.month}-01`));

  const searching = state.query !== null;
  $('search').hidden = !searching;
  $('search-total').hidden = !searching;
  $('totals').hidden = searching;
  $('chart').hidden = searching;
  renderReminder(searching ? null : backupReminder({ expenses: all, lastBackupAt, hiddenUntil }));
  if (searching) {
    renderSearch(searchExpenses(all, state.query));
    return;
  }

  const summary = monthSummary(items);
  $('total-expense').textContent = money.format(summary.spese);
  $('total-income').textContent = money.format(summary.entrate);
  $('total-balance').textContent = money.format(summary.saldo);
  $('total-balance').className = summary.saldo < 0 ? 'negative' : '';

  const previousSummary = monthSummary(previousItems);
  const previousName = monthName.format(fromIso(`${shiftMonth(state.month, -1)}-01`));
  const comparison = compareMonths(summary, previousSummary);
  renderComparison(comparison.percentuale, previousName);
  // Le frecce hanno senso solo se entrambi i mesi hanno delle spese.
  renderCategories(summary, comparison.percentuale === null ? null : comparison.perCategoria, previousName);

  const visible = items.filter((e) =>
    (!state.category || e.category === state.category) && (!state.day || e.spent_on === state.day));
  renderFilter(visible);
  renderList(visible, state.category || state.day
    ? 'Nessuna voce con questo filtro.'
    : 'Nessuna voce in questo mese. Scrivi qui sotto, per esempio “12,50 pizza”.');
}

function renderReminder(reminder) {
  $('reminder').hidden = !reminder;
  if (!reminder) return;
  $('reminder-text').textContent = reminder.days === null
    ? 'Non hai ancora fatto un backup.'
    : `Ultimo backup ${reminder.days} giorni fa.`;
}

const totalsText = (items) => {
  const { spese, entrate } = monthSummary(items);
  return [spese && money.format(spese), entrate && `+${money.format(entrate)}`].filter(Boolean);
};

function renderSearch(found) {
  $('filter').hidden = true;
  const count = found.length === 1 ? '1 voce' : `${found.length} voci`;
  $('search-total').textContent = state.query.trim() ? [count, ...totalsText(found)].join(' · ') : '';
  renderList(found, state.query.trim() ? 'Nessuna voce trovata.' : 'Scrivi cosa cercare.');
}

function toggleCategory(category) {
  state.category = state.category === category ? null : category;
  render().catch(onFailure);
}

function renderComparison(percent, previousName) {
  const preposition = previousName.startsWith('a') ? 'ad' : 'a';
  let text = '';
  if (percent === 0) text = `Come ${preposition} ${previousName}`;
  else if (percent !== null) text = `${percent > 0 ? '+' : ''}${percent}% rispetto ${preposition} ${previousName}`;
  $('total-compare').textContent = text;
}

function differenceLabel(difference, previousName) {
  if (!difference) return `= invariata da ${previousName}`;
  return `${difference > 0 ? '↑' : '↓'} ${money.format(Math.abs(difference))} ${
    difference > 0 ? 'in più' : 'in meno'} di ${previousName}`;
}

// La barra ha anche la percentuale scritta: il colore non è l'unico segnale.
function budgetBar(spent, limit) {
  const box = element('span', `budget ${budgetLevel(spent, limit)}`);
  const bar = element('span', 'bar');
  const fill = element('span');
  fill.style.width = `${Math.min(budgetPercent(spent, limit), 100)}%`;
  bar.append(fill);
  box.append(bar, element('small', '', `${budgetPercent(spent, limit)}% di ${money.format(limit)}`));
  return box;
}

function renderCategories({ perCategoria, spese }, differences, previousName) {
  // Le categorie con un budget compaiono anche se questo mese non hanno spese.
  const unused = Object.keys(budgets)
    .filter((category) => CATEGORIES.includes(category) && !perCategoria.some((r) => r.category === category))
    .map((category) => ({ category, totale: 0, percentuale: 0 }));
  const rows = [...perCategoria, ...unused];

  $('chart').hidden = rows.length === 0;
  $('donut').toggleAttribute('hidden', perCategoria.length === 0);
  drawDonut($('donut'), perCategoria, {
    selected: state.category,
    total: spese,
    format: (value) => money.format(value),
    onSelect: toggleCategory,
  });

  // La legenda dice tutto anche senza distinguere i colori.
  $('categories').replaceChildren(...rows.map(({ category, totale, percentuale }) => {
    const button = element('button');
    button.type = 'button';
    button.setAttribute('aria-pressed', String(state.category === category));
    button.append(
      element('span', `swatch cat-${category}`),
      element('span', '', category),
      element('span', 'share', `${percentuale.toLocaleString('it-IT')}%`),
      element('span', 'total', money.format(totale)),
    );
    if (differences) {
      button.append(element('small', 'difference', differenceLabel(differences[category] ?? 0, previousName)));
    }
    if (budgets[category]) button.append(budgetBar(totale, budgets[category]));
    button.addEventListener('click', () => toggleCategory(category));
    const li = element('li');
    li.append(button);
    return li;
  }));
}

function renderFilter(visible) {
  const active = [state.day && dayLabel(state.day), state.category].filter(Boolean);
  $('filter').hidden = active.length === 0;
  if (!active.length) return;
  $('filter-text').textContent = [...active, ...totalsText(visible)].join(' · ');
}

function renderList(items, emptyMessage) {
  $('empty').hidden = items.length > 0;
  $('empty-text').textContent = emptyMessage;

  $('list').replaceChildren(...groupByDay(items).map(({ day, items: entries }) => {
    const section = element('section');
    const ul = element('ul');
    ul.append(...entries.map((entry) => {
      const button = element('button', 'item');
      button.type = 'button';
      button.append(
        avatar(entry.category),
        element('span', 'description', entry.description || entry.category),
        element('small', '', entry.category),
        element('span', entry.kind === 'income' ? 'amount income' : 'amount', signedAmount(entry)),
      );
      if (entry.note) button.append(element('small', 'note', `📝 ${entry.note}`));
      button.addEventListener('click', () => openDetail(entry));
      const li = element('li');
      li.append(button);
      return li;
    }));
    section.append(element('h2', '', dayLabel(day)), ul);
    return section;
  }));
}

function goToMonth(month) {
  state.month = month;
  state.day = null;
  state.query = null;
  render().catch(onFailure);
}

function openSearch(query = '') {
  Object.assign(state, { query, category: null, day: null });
  $('search-input').value = query;
  render().catch(onFailure);
  window.scrollTo({ top: 0 });
}

function closeSearch() {
  state.query = null;
  render().catch(onFailure);
}

// --- Toast -------------------------------------------------------------------

let toastTimer;
let undoId = null;

// Con undoableId compare il pulsante Annulla per quella voce.
function toast(message, undoableId = null) {
  clearTimeout(toastTimer);
  undoId = undoableId;
  $('toast-text').textContent = message;
  $('toast-undo').hidden = !undoableId;
  $('toast').hidden = false;
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 5000);
}

async function remove(entry, verb) {
  await db.deleteExpense(entry.id);
  toast(`${verb}: ${money.format(entry.amount)} ${entry.description || entry.category}`);
  await render();
}

// --- Modifica di una voce ----------------------------------------------------

let detailEntry = null;
let previousCategory = null;
let deleteArmed = false;

function armDelete(armed) {
  deleteArmed = armed;
  $('detail-delete').textContent = armed ? 'Conferma eliminazione' : 'Elimina';
}

function openDetail(entry) {
  detailEntry = entry;
  armDelete(false);
  $('edit-amount').value = entry.amount.toFixed(2).replace('.', ',');
  $('edit-kind').value = entry.kind;
  $('edit-category').value = entry.category;
  previousCategory = entry.category;
  $('edit-description').value = entry.description;
  $('edit-date').value = entry.spent_on;
  $('edit-note').value = entry.note ?? '';
  $('edit-error').textContent = '';
  $('detail').showModal();
}

async function remember(description, category) {
  const next = learnCategory(learned, description, category);
  if (next === learned) return;
  await db.setSetting('learned', next);
  learned = next;
}

async function saveDetail() {
  const amount = parseAmount($('edit-amount').value);
  const date = $('edit-date').value;
  if (amount === null) {
    $('edit-error').textContent = 'Importo non valido. Esempio: 12,50';
    return;
  }
  if (!date) {
    $('edit-error').textContent = 'Scegli una data.';
    return;
  }
  const changed = {
    ...detailEntry,
    amount,
    kind: $('edit-kind').value,
    category: $('edit-category').value,
    description: $('edit-description').value.trim(),
    spent_on: date,
    updated_at: new Date().toISOString(),
  };
  const note = $('edit-note').value.trim();
  if (note) changed.note = note;
  else delete changed.note;
  const alert = budgetAlert(budgets, history, changed);
  await db.updateExpense(changed);
  if (changed.category !== detailEntry.category) await remember(changed.description, changed.category);
  $('detail').close();
  toast([`Modificata: ${signedAmount(changed)} · ${changed.category}`, alert].filter(Boolean).join('\n'));
  await render();
}

// --- Aiuto -------------------------------------------------------------------

const EXAMPLES = [
  ['12,50 pizza', 'spesa di oggi'],
  ['ieri 60 benzina', 'spesa di ieri'],
  ['15/12 30 cinema', 'spesa in una data precisa'],
  ['+1500 stipendio', 'entrata'],
  ['10 biglietti #svago', 'categoria scelta da te'],
  ['annulla', 'elimina l’ultima voce inserita'],
  ['mese', 'riepilogo del mese'],
  ['mese scorso', 'il mese precedente'],
  ['oggi', 'voci di oggi'],
  ['ieri', 'voci di ieri'],
  ['ristoranti', 'voci di una categoria'],
  ['quanto ho speso in svago', 'anche così'],
  ['cerca amazon', 'cerca in tutti i mesi'],
  ['tutto', 'toglie i filtri'],
  ['backup', 'salva o ripristina i dati'],
];

function useText(text) {
  input.value = text;
  state.chosenAmount = null;
  updatePreview();
  input.focus();
}

// --- Barra di inserimento ----------------------------------------------------

function resetChoice() {
  state.chosenCategory = null;
  state.chosenAmount = null;
  noteInput.value = '';
  noteOpen = false;
}

/**
 * La voce che verrebbe salvata, con le scelte fatte a mano nell'anteprima.
 * needsPrice: il prezzo manca o non è valido, e va chiesto.
 */
function readEntry(text) {
  let entry = parseEntry(text, today(), learned);
  // "caffè" senza numero: si riconosce il resto e il prezzo si scrive nell'anteprima.
  const missing = Boolean(entry.error?.startsWith('Manca')) && /\p{L}/u.test(text);
  if (missing) entry = parseEntry(`1 ${text}`, today(), learned);
  if (entry.error) return { entry };

  let needsPrice = missing;
  if (state.chosenAmount !== null) {
    const amount = parseAmount(state.chosenAmount);
    needsPrice = amount === null;
    if (!needsPrice) entry = { ...entry, amount };
  }
  const category = state.chosenCategory;
  if (category) entry = { ...entry, category, kind: category === 'Entrate' ? 'income' : entry.kind };
  return { entry, needsPrice };
}

function updatePreview() {
  const text = input.value.trim();
  if (!text) resetChoice();
  $('preview').hidden = !text;
  const command = text ? parseCommand(text) : null;
  renderSuggestions(command ? '' : input.value);
  if (!text) return;

  const { entry, needsPrice } = command ? {} : readEntry(text);
  const valid = Boolean(entry && !entry.error);
  $('preview-price').hidden = !valid;
  categorySelect.hidden = !valid;
  $('preview-after').textContent = '';
  noteInput.hidden = !valid || !noteOpen;
  $('preview-note-add').hidden = !valid || noteOpen;

  if (command) {
    $('preview-before').textContent = 'Comando: premi invio';
  } else if (entry.error) {
    $('preview-before').textContent = entry.error;
  } else {
    $('preview-before').textContent = entry.kind === 'income' ? '+' : '';
    // Mentre si scrive il prezzo, il campo non va sovrascritto.
    if (state.chosenAmount === null) {
      amountInput.value = needsPrice ? '' : entry.amount.toFixed(2).replace('.', ',');
    }
    categorySelect.value = entry.category;
    $('preview-after').textContent = `· ${dayLabel(entry.spent_on).toLowerCase()}`;
  }
}

function renderSuggestions(text) {
  const found = suggest(text, history);
  $('suggestions').hidden = found.length === 0;
  $('suggestions').replaceChildren(...found.map(({ description, text: completed }) => {
    const button = element('button', '', description);
    button.type = 'button';
    // Il tocco non deve togliere il cursore dalla barra, o si chiude la tastiera.
    button.addEventListener('pointerdown', (event) => event.preventDefault());
    button.addEventListener('click', () => useText(completed));
    return button;
  }));
}

async function save(entry) {
  const note = noteInput.value.trim();
  // Se la categoria è stata corretta a mano, si ricorda per la prossima volta.
  if (state.chosenCategory && state.chosenCategory !== parseEntry(input.value, today(), learned).category) {
    await remember(entry.description, state.chosenCategory);
  }
  const now = new Date().toISOString();
  const saved = { id: crypto.randomUUID(), ...entry, ...(note && { note }), created_at: now, updated_at: now };
  const alert = budgetAlert(budgets, history, saved);
  await db.addExpense(saved);

  // Si mostra il mese della nuova voce, senza filtri che la nasconderebbero.
  Object.assign(state, { month: saved.spent_on.slice(0, 7), category: null, day: null, query: null });
  const parts = [`Salvato: ${signedAmount(saved)}`, saved.category];
  if (saved.spent_on !== today()) parts.push(dayLabel(saved.spent_on).toLowerCase());
  toast([parts.join(' · '), alert].filter(Boolean).join('\n'), saved.id);
}

async function execute(command) {
  if (['month', 'day', 'filter'].includes(command.command)) state.query = null;
  switch (command.command) {
    case 'search':
      openSearch(command.query);
      return;
    case 'undo': {
      const last = await db.lastCreated();
      if (last) await remove(last, 'Annullato');
      else toast('Non c’è niente da annullare.');
      return;
    }
    case 'month':
      Object.assign(state, { month: shiftMonth(today().slice(0, 7), command.offset), category: null, day: null });
      break;
    case 'day': {
      const day = shiftDay(today(), command.offset);
      Object.assign(state, { month: day.slice(0, 7), category: null, day });
      break;
    }
    case 'filter':
      state.category = command.category;
      if (!command.category) state.day = null;
      break;
    case 'help':
      input.blur();
      $('help').showModal();
      return;
    case 'backup':
      input.blur();
      await openSettings();
      return;
  }
  await render();
  window.scrollTo({ top: 0 });
}

let sending = false;

async function submit() {
  const text = input.value.trim();
  if (!text || sending) return;

  const command = parseCommand(text);
  const { entry, needsPrice } = command ? {} : readEntry(text);
  if (entry?.error) {
    updatePreview();
    return;
  }
  if (needsPrice) {
    updatePreview();
    toast('Scrivi il prezzo.');
    amountInput.focus();
    return;
  }

  sending = true;
  try {
    if (command) {
      await execute(command);
    } else {
      await save(entry);
      await render();
    }
    input.value = '';
    resetChoice();
    updatePreview();
  } catch (error) {
    // Il testo resta nella barra, così non va perso.
    console.error(error);
    toast('Errore: operazione non riuscita.');
  } finally {
    sending = false;
  }
}

// --- Avvio -------------------------------------------------------------------

const onFailure = (error) => {
  console.error(error);
  toast('Errore: non riesco ad accedere ai dati.');
};

for (const select of [categorySelect, $('edit-category')]) {
  select.append(...CATEGORIES.map((category) => new Option(category, category)));
}
categorySelect.addEventListener('change', () => {
  state.chosenCategory = categorySelect.value;
  updatePreview();
  input.focus();
});

input.addEventListener('input', () => {
  state.chosenAmount = null; // riscrivendo la frase vale di nuovo il suo numero
  updatePreview();
});
amountInput.addEventListener('focus', () => amountInput.select());
amountInput.addEventListener('input', () => {
  state.chosenAmount = amountInput.value;
  updatePreview();
});
// Invio dal prezzo o dalla nota salva la voce, come dalla barra.
for (const field of [amountInput, noteInput]) {
  field.addEventListener('keydown', async (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    await submit();
    if (!input.value) input.focus();
  });
}
$('preview-note-add').addEventListener('click', () => {
  noteOpen = true;
  updatePreview();
  noteInput.focus();
});
$('entry-form').addEventListener('submit', (event) => {
  event.preventDefault();
  submit();
});

$('prev-month').addEventListener('click', () => goToMonth(shiftMonth(state.month, -1)));
$('next-month').addEventListener('click', () => goToMonth(shiftMonth(state.month, 1)));
$('open-search').addEventListener('click', () => {
  openSearch(state.query ?? '');
  $('search-input').focus();
});
$('search-input').addEventListener('input', () => {
  state.query = $('search-input').value;
  render().catch(onFailure);
});
$('search-input').addEventListener('keydown', (event) => {
  if (event.key === 'Enter') $('search-input').blur(); // chiude la tastiera
});
$('search-close').addEventListener('click', closeSearch);

$('examples').append(...EXAMPLES.map(([text, meaning]) => {
  const button = element('button');
  button.type = 'button';
  button.append(element('strong', '', text), element('small', '', meaning));
  button.addEventListener('click', () => {
    $('help').close();
    useText(text);
  });
  const li = element('li');
  li.append(button);
  return li;
}));

// Cambiando categoria il tipo segue: "Entrate" è un'entrata, il resto una spesa.
$('edit-category').addEventListener('change', () => {
  const category = $('edit-category').value;
  if (category === 'Entrate') $('edit-kind').value = 'income';
  else if (previousCategory === 'Entrate') $('edit-kind').value = 'expense';
  previousCategory = category;
});
$('detail-form').addEventListener('submit', (event) => {
  event.preventDefault();
  saveDetail().catch((error) => {
    console.error(error);
    $('edit-error').textContent = 'Errore: modifica non salvata.';
  });
});

$('filter-clear').addEventListener('click', () => {
  state.category = null;
  state.day = null;
  render();
});

// Crea le voci ricorrenti arrivate a scadenza e ridisegna.
async function refresh() {
  try {
    const added = await db.runRecurring((rules) => generateRecurring(rules, today()));
    if (added) toast(added === 1 ? 'Aggiunta 1 voce ricorrente.' : `Aggiunte ${added} voci ricorrenti.`);
  } finally {
    await render();
  }
}

initSettings({ onChange: () => refresh().catch(onFailure) });
initPlanning({ onChange: refresh });
$('open-settings').addEventListener('click', () => openSettings().catch(onFailure));
$('reminder-backup').addEventListener('click', () =>
  openSettings().then(backupNow).catch(onFailure));
$('reminder-close').addEventListener('click', () => {
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  db.setSetting('reminderHiddenUntil', tomorrow).then(render).catch(onFailure);
});

$('toast-undo').addEventListener('click', async () => {
  const id = undoId;
  undoId = null; // un doppio tocco non annulla due volte
  if (!id) return;
  try {
    const entry = await db.getExpense(id);
    if (entry) await remove(entry, 'Annullato');
  } catch (error) {
    onFailure(error);
  }
});

$('detail-close').addEventListener('click', () => $('detail').close());
$('detail-delete').addEventListener('click', async () => {
  if (!deleteArmed) {
    armDelete(true);
    return;
  }
  $('detail').close();
  await remove(detailEntry, 'Eliminata').catch(onFailure);
});

// Se l'app resta aperta oltre mezzanotte, al ritorno "Oggi" e "Ieri" si aggiornano.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') refresh().catch(onFailure);
});

// --- Service worker: uso offline e aggiornamenti -----------------------------

let updateRequested = false;

async function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // Si ricarica solo se richiesto, e mai con del testo scritto a metà.
    if (updateRequested && !input.value.trim()) location.reload();
  });

  const registration = await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' });
  const showUpdate = () => {
    // Senza un controller è la prima installazione, non un aggiornamento.
    if (registration.waiting && navigator.serviceWorker.controller) $('update').hidden = false;
  };
  showUpdate();
  registration.addEventListener('updatefound', () => {
    registration.installing?.addEventListener('statechange', showUpdate);
  });

  $('update-apply').addEventListener('click', () => {
    if (input.value.trim()) {
      toast('Prima invia o cancella il testo nella barra.');
      return;
    }
    updateRequested = true;
    if (registration.waiting) registration.waiting.postMessage('SKIP_WAITING');
    else location.reload();
  });

  // L'app resta aperta a lungo: al ritorno si controlla se c'è una versione nuova.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') registration.update().catch(() => {});
  });
}

registerServiceWorker().catch((error) => console.warn('Service worker non registrato.', error));

// Chiede a Chrome di non cancellare mai i dati.
navigator.storage?.persist?.().catch(() => {});

refresh().catch(onFailure);
