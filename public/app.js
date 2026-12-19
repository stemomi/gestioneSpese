// Interfaccia e stato. Il testo dell'utente entra nel DOM solo tramite textContent.
import { CATEGORIES, parseEntry, parseCommand, isoDate } from './parser.js';
import { monthSummary, groupByDay, shiftMonth, shiftDay } from './stats.js';
import { backupReminder } from './backup.js';
import { initSettings, openSettings, backupNow } from './settings.js';
import * as db from './db.js';

const $ = (id) => document.getElementById(id);
const input = $('entry');
const categorySelect = $('preview-category');

// useGrouping: senza, in italiano 1500 resta "1500,00 €" invece di "1.500,00 €".
const money = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', useGrouping: 'always' });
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
};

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

const signedAmount = (e) => (e.kind === 'income' ? '+' : '') + money.format(e.amount);

// --- Riepilogo e lista -------------------------------------------------------

let renderCount = 0;

async function render() {
  const current = ++renderCount;
  const items = await db.listByMonth(state.month);
  if (current !== renderCount) return; // nel frattempo è partito un disegno più recente

  $('month-title').textContent = monthFormat.format(fromIso(`${state.month}-01`));

  const summary = monthSummary(items);
  $('total-expense').textContent = money.format(summary.spese);
  $('total-income').textContent = money.format(summary.entrate);
  $('total-balance').textContent = money.format(summary.saldo);
  $('total-balance').className = summary.saldo < 0 ? 'negative' : '';

  renderCategories(summary.perCategoria);

  const visible = items.filter((e) =>
    (!state.category || e.category === state.category) && (!state.day || e.spent_on === state.day));
  renderFilter(visible);
  renderList(visible);
  await renderReminder(current);
}

async function renderReminder(current) {
  const reminder = backupReminder({
    expenses: await db.allExpenses(),
    lastBackupAt: await db.getSetting('lastBackupAt'),
    hiddenUntil: await db.getSetting('reminderHiddenUntil'),
  });
  if (current !== renderCount) return;
  $('reminder').hidden = !reminder;
  if (!reminder) return;
  $('reminder-text').textContent = reminder.days === null
    ? 'Non hai ancora fatto un backup.'
    : `Ultimo backup ${reminder.days} giorni fa.`;
}

function renderCategories(rows) {
  $('categories').replaceChildren(...rows.map(({ category, totale, percentuale }) => {
    const button = element('button');
    button.type = 'button';
    button.setAttribute('aria-pressed', String(state.category === category));
    const bar = element('span', 'bar');
    const fill = element('span');
    fill.style.width = `${percentuale}%`;
    bar.append(fill);
    button.append(element('span', '', category), element('span', '', money.format(totale)), bar);
    button.addEventListener('click', () => {
      state.category = state.category === category ? null : category;
      render();
    });
    const li = element('li');
    li.append(button);
    return li;
  }));
}

function renderFilter(visible) {
  const active = [state.day && dayLabel(state.day), state.category].filter(Boolean);
  $('filter').hidden = active.length === 0;
  if (!active.length) return;
  const { spese, entrate } = monthSummary(visible);
  const totals = [spese && money.format(spese), entrate && `+${money.format(entrate)}`].filter(Boolean);
  $('filter-text').textContent = [...active, ...totals].join(' · ');
}

function renderList(items) {
  $('empty').hidden = items.length > 0;
  $('empty').textContent = state.category || state.day
    ? 'Nessuna voce con questo filtro.'
    : 'Nessuna voce in questo mese. Scrivi qui sotto, per esempio “12,50 pizza”.';

  $('list').replaceChildren(...groupByDay(items).map(({ day, items: entries }) => {
    const section = element('section');
    const ul = element('ul');
    ul.append(...entries.map((entry) => {
      const button = element('button', 'item');
      button.type = 'button';
      button.append(
        element('span', 'description', entry.description || entry.category),
        element('small', '', entry.category),
        element('span', entry.kind === 'income' ? 'amount income' : 'amount', signedAmount(entry)),
      );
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
  render();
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

// --- Dettaglio ---------------------------------------------------------------

let detailEntry = null;
let deleteArmed = false;

function armDelete(armed) {
  deleteArmed = armed;
  $('detail-delete').textContent = armed ? 'Conferma eliminazione' : 'Elimina';
}

function openDetail(entry) {
  detailEntry = entry;
  armDelete(false);
  $('detail-title').textContent = entry.description || entry.category;
  const rows = [
    ['Importo', signedAmount(entry)],
    ['Tipo', entry.kind === 'income' ? 'Entrata' : 'Spesa'],
    ['Categoria', entry.category],
    ['Data', italianDate(entry.spent_on)],
  ];
  $('detail-data').replaceChildren(...rows.flatMap(([label, value]) =>
    [element('dt', '', label), element('dd', '', value)]));
  $('detail').showModal();
}

// --- Barra di inserimento ----------------------------------------------------

function resetChoice() {
  state.chosenCategory = null;
}

// La voce che verrebbe salvata, con l'eventuale categoria scelta a mano.
function readEntry(text) {
  const entry = parseEntry(text, today());
  if (entry.error || !state.chosenCategory) return entry;
  const category = state.chosenCategory;
  return { ...entry, category, kind: category === 'Entrate' ? 'income' : entry.kind };
}

function updatePreview() {
  const text = input.value.trim();
  if (!text) resetChoice();
  $('preview').hidden = !text;
  if (!text) return;

  const command = parseCommand(text);
  const entry = command ? null : readEntry(text);
  categorySelect.hidden = !entry || Boolean(entry.error);
  $('preview-after').textContent = '';

  if (command) {
    $('preview-before').textContent = 'Comando: premi invio';
  } else if (entry.error) {
    $('preview-before').textContent = entry.error;
  } else {
    $('preview-before').textContent = `${signedAmount(entry)} ·`;
    categorySelect.value = entry.category;
    $('preview-after').textContent = `· ${dayLabel(entry.spent_on).toLowerCase()}`;
  }
}

async function save(entry) {
  const now = new Date().toISOString();
  const saved = { id: crypto.randomUUID(), ...entry, created_at: now, updated_at: now };
  await db.addExpense(saved);

  // Si mostra il mese della nuova voce, senza filtri che la nasconderebbero.
  Object.assign(state, { month: saved.spent_on.slice(0, 7), category: null, day: null });
  const parts = [`Salvato: ${signedAmount(saved)}`, saved.category];
  if (saved.spent_on !== today()) parts.push(dayLabel(saved.spent_on).toLowerCase());
  toast(parts.join(' · '), saved.id);
}

async function execute(command) {
  switch (command.command) {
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
    default:
      toast('Disponibile presto.');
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
  const entry = command ? null : readEntry(text);
  if (entry?.error) {
    updatePreview();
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

categorySelect.append(...CATEGORIES.map((category) => new Option(category, category)));
categorySelect.addEventListener('change', () => {
  state.chosenCategory = categorySelect.value;
  updatePreview();
  input.focus();
});

input.addEventListener('input', updatePreview);
$('entry-form').addEventListener('submit', (event) => {
  event.preventDefault();
  submit();
});

$('prev-month').addEventListener('click', () => goToMonth(shiftMonth(state.month, -1)));
$('next-month').addEventListener('click', () => goToMonth(shiftMonth(state.month, 1)));
$('filter-clear').addEventListener('click', () => {
  state.category = null;
  state.day = null;
  render();
});

initSettings({ onChange: () => render().catch(onFailure) });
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
  if (document.visibilityState === 'visible') render().catch(onFailure);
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

render().catch(onFailure);
