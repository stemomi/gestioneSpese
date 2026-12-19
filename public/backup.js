// Backup, ripristino e dati per Excel: logica pura, niente DOM.
import { CATEGORIES, isoDate } from './parser.js';
import { monthSummary, groupByDay } from './stats.js';
import { isValidRule, mergeRules } from './recurring.js';

export const APP = 'spiccioli';
// 2: le voci possono avere una nota facoltativa. I backup di schema 1 restano validi.
export const SCHEMA = 2;
export const MAX_FILE_SIZE = 20 * 1024 * 1024;

// Impostazioni che valgono solo per questo telefono: non entrano nel backup.
export const LOCAL_SETTINGS = ['reminderHiddenUntil'];

const MAX_AMOUNT = 1_000_000_000;
const MAX_DESCRIPTION = 200;
export const MAX_NOTE = 500;
const MAX_ERRORS = 10;
const DAY_MS = 24 * 60 * 60 * 1000;
const REMINDER_DAYS = 7;

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

const withoutLocal = (settings) =>
  Object.fromEntries(Object.entries(settings).filter(([key]) => !LOCAL_SETTINGS.includes(key)));

export function buildBackup(expenses, settings, now = new Date()) {
  return {
    app: APP,
    schema: SCHEMA,
    exported_at: now.toISOString(),
    expenses,
    settings: withoutLocal(settings),
  };
}

function isDay(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

const isTimestamp = (value) => typeof value === 'string'
  && /^\d{4}-\d{2}-\d{2}T/.test(value) && !Number.isNaN(Date.parse(value));

// Il primo problema di una voce, oppure null.
function expenseProblem(item) {
  if (!isObject(item)) return 'non è una voce';
  const { id, amount, kind, category, description, note = '', spent_on, created_at, updated_at } = item;
  if (typeof id !== 'string' || !id) return 'manca l’id';
  if (typeof amount !== 'number' || !(amount > 0) || amount > MAX_AMOUNT
    || Math.abs(amount * 100 - Math.round(amount * 100)) > 1e-4) return 'importo non valido';
  if (kind !== 'expense' && kind !== 'income') return 'tipo non valido';
  if (!CATEGORIES.includes(category)) return 'categoria sconosciuta';
  if (typeof description !== 'string' || Array.from(description).length > MAX_DESCRIPTION) {
    return 'descrizione non valida';
  }
  if (typeof note !== 'string' || Array.from(note).length > MAX_NOTE) return 'nota non valida';
  if (!isDay(spent_on)) return 'data non valida';
  if (!isTimestamp(created_at) || !isTimestamp(updated_at)) return 'data di inserimento non valida';
  return null;
}

// Budget e ricorrenti sbagliati farebbero nascere dati non validi.
function settingsProblem({ budgets = {}, recurring = [] }) {
  const validBudgets = isObject(budgets) && Object.entries(budgets)
    .every(([category, limit]) => CATEGORIES.includes(category) && typeof limit === 'number' && limit > 0);
  if (!validBudgets) return 'Budget non validi.';
  if (!Array.isArray(recurring) || !recurring.every(isValidRule)
    || new Set(recurring.map((rule) => rule.id)).size !== recurring.length) {
    return 'Voci ricorrenti non valide.';
  }
  return null;
}

/**
 * Controlla un backup letto da file. Se anche una sola voce è errata, si rifiuta tutto il file.
 * @returns {{ok:boolean, errors:string[], count:number, from:string|null, to:string|null}}
 */
export function validateBackup(obj) {
  const fail = (...errors) => ({ ok: false, errors, count: 0, from: null, to: null });

  if (!isObject(obj) || obj.app !== APP) return fail('Il file non è un backup di Spiccioli.');
  if (!Number.isInteger(obj.schema) || obj.schema < 1) return fail('Versione del backup non valida.');
  if (obj.schema > SCHEMA) {
    return fail('Il backup è stato creato con una versione più nuova di Spiccioli: aggiorna l’app.');
  }
  if (!Array.isArray(obj.expenses)) return fail('Nel file manca l’elenco delle voci.');
  if (obj.settings !== undefined && !isObject(obj.settings)) return fail('Impostazioni non valide.');
  const settingsError = settingsProblem(obj.settings ?? {});
  if (settingsError) return fail(settingsError);

  const errors = [];
  const ids = new Set();
  obj.expenses.forEach((item, index) => {
    const problem = expenseProblem(item) ?? (ids.has(item.id) ? 'id ripetuto' : null);
    if (problem) errors.push(`Voce ${index + 1}: ${problem}.`);
    else ids.add(item.id);
  });
  if (errors.length) return fail(...errors.slice(0, MAX_ERRORS));

  const days = obj.expenses.map((e) => e.spent_on).sort();
  return { ok: true, errors, count: days.length, from: days[0] ?? null, to: days.at(-1) ?? null };
}

/** Unisce per id; a parità di id vince la voce aggiornata più di recente. */
export function mergeExpenses(current, incoming) {
  const byId = new Map(current.map((e) => [e.id, e]));
  for (const item of incoming) {
    const existing = byId.get(item.id);
    if (!existing || Date.parse(item.updated_at) > Date.parse(existing.updated_at)) {
      byId.set(item.id, item);
    }
  }
  return [...byId.values()];
}

/**
 * Impostazioni dopo un ripristino. Con "merge" vincono quelle presenti, con "replace" quelle
 * del file. La data dell'ultimo backup è la più recente fra quella attuale e quella del file.
 */
export function restoreSettings(current, backup, mode) {
  const incoming = withoutLocal(backup.settings ?? {});
  let result = { ...incoming };
  if (mode === 'merge') {
    result = { ...incoming, ...current };
    for (const [key, value] of Object.entries(current)) {
      if (isObject(value) && isObject(incoming[key])) result[key] = { ...incoming[key], ...value };
    }
    if (current.recurring && incoming.recurring) {
      result.recurring = mergeRules(current.recurring, incoming.recurring);
    }
  }
  const dates = [current.lastBackupAt, backup.exported_at].filter(isTimestamp).sort();
  if (dates.length) result.lastBackupAt = dates.at(-1);
  else delete result.lastBackupAt;
  return result;
}

/**
 * Serve il promemoria del backup?
 * @returns {null|{days:number|null}} days è null se non è mai stato fatto un backup
 */
export function backupReminder({ expenses, lastBackupAt, hiddenUntil, now = new Date() }) {
  if (!expenses.length || (hiddenUntil && now < new Date(hiddenUntil))) return null;
  const created = expenses.map((e) => e.created_at).sort();
  const since = lastBackupAt ?? created[0];
  const days = Math.floor((now - new Date(since)) / DAY_MS);
  if (days <= REMINDER_DAYS) return null;
  if (!lastBackupAt) return { days: null };
  return created.at(-1) > lastBackupAt ? { days } : null;
}

// --- Excel -------------------------------------------------------------------

// Excel conta i giorni dal 30/12/1899.
const excelDay = (iso) => (Date.parse(`${iso}T00:00:00Z`) - Date.UTC(1899, 11, 30)) / DAY_MS;
const dateCell = (iso) => ({ t: 'n', v: excelDay(iso), z: 'dd/mm/yyyy' });
const moneyCell = (value) => ({ t: 'n', v: value, z: '#,##0.00' });

/**
 * Fogli del file Excel: "Riepilogo" (mese × categoria) e uno per anno.
 * @returns {{name:string, rows:any[][]}[]}
 */
export function buildSheets(expenses) {
  const oldestFirst = groupByDay(expenses).reverse().flatMap((g) => g.items.reverse());
  const categories = CATEGORIES.filter((c) => c !== 'Entrate');

  const months = Map.groupBy(oldestFirst, (e) => e.spent_on.slice(0, 7));
  const summary = [['Mese', ...categories, 'Totale spese', 'Entrate', 'Saldo']];
  for (const [month, items] of months) {
    const { spese, entrate, saldo, perCategoria } = monthSummary(items);
    const totals = categories.map((c) => perCategoria.find((r) => r.category === c)?.totale ?? 0);
    const label = `${month.slice(5)}/${month.slice(0, 4)}`;
    summary.push([label, ...[...totals, spese, entrate, saldo].map(moneyCell)]);
  }

  const years = Map.groupBy(oldestFirst, (e) => e.spent_on.slice(0, 4));
  return [
    { name: 'Riepilogo', rows: summary },
    ...[...years].map(([year, items]) => ({
      name: year,
      rows: [
        ['Data', 'Tipo', 'Categoria', 'Descrizione', 'Importo', 'Nota'],
        ...items.map((e) => [
          dateCell(e.spent_on),
          e.kind === 'income' ? 'Entrata' : 'Spesa',
          e.category,
          e.description,
          moneyCell(e.amount),
          e.note ?? '',
        ]),
      ],
    })),
  ];
}

/** Nomi dei file esportati, con la data locale. */
export const fileNames = (now = new Date()) => ({
  json: `spese-backup-${isoDate(now)}.json`,
  excel: `spiccioli-${isoDate(now)}.xlsx`,
});
