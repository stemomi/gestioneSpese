// Riepiloghi e raggruppamenti: logica pura, niente DOM.
import { isoDate, normalize } from './parser.js';

// I conti si fanno in centesimi, per non avere 0,1 + 0,2 = 0,30000000000000004.
const cents = (amount) => Math.round(amount * 100);

/**
 * Totali di un insieme di voci. La divisione per categoria riguarda le sole spese.
 * @returns {{spese:number, entrate:number, saldo:number,
 *   perCategoria:{category:string, totale:number, percentuale:number}[]}}
 */
export function monthSummary(expenses) {
  let spese = 0;
  let entrate = 0;
  const categories = new Map();

  for (const { amount, kind, category } of expenses) {
    if (kind === 'income') {
      entrate += cents(amount);
    } else {
      spese += cents(amount);
      categories.set(category, (categories.get(category) ?? 0) + cents(amount));
    }
  }

  const perCategoria = [...categories]
    .sort(([a, x], [b, y]) => y - x || a.localeCompare(b, 'it'))
    .map(([category, total]) => ({
      category,
      totale: total / 100,
      percentuale: Math.round((total / spese) * 1000) / 10,
    }));

  return { spese: spese / 100, entrate: entrate / 100, saldo: (entrate - spese) / 100, perCategoria };
}

/** Voci raggruppate per giorno: prima i giorni più recenti e, nel giorno, le ultime inserite. */
export function groupByDay(expenses) {
  const sorted = [...expenses].sort((a, b) =>
    b.spent_on.localeCompare(a.spent_on) || b.created_at.localeCompare(a.created_at));

  const groups = [];
  for (const item of sorted) {
    if (groups.at(-1)?.day !== item.spent_on) groups.push({ day: item.spent_on, items: [] });
    groups.at(-1).items.push(item);
  }
  return groups;
}

/** YYYY-MM spostato di `offset` mesi. */
export function shiftMonth(month, offset) {
  const [year, number] = month.split('-').map(Number);
  return isoDate(new Date(year, number - 1 + offset, 1)).slice(0, 7);
}

/** YYYY-MM-DD spostato di `offset` giorni. */
export function shiftDay(day, offset) {
  const [year, month, number] = day.split('-').map(Number);
  return isoDate(new Date(year, month - 1, number + offset));
}

/** Voci la cui descrizione o nota contiene il testo, senza distinguere maiuscole e accenti. */
export function searchExpenses(expenses, query) {
  const needle = normalize(query);
  return needle ? expenses.filter((e) =>
    [e.description, e.note ?? ''].some((text) => normalize(text).includes(needle))) : [];
}

// Le descrizioni già usate, dalla più frequente; a parità, la più recente.
function usedDescriptions(expenses) {
  const byKey = new Map();
  for (const { description, created_at } of expenses) {
    const key = normalize(description);
    if (!key) continue;
    const item = byKey.get(key) ?? { key, count: 0, last: '', label: description };
    item.count++;
    if (created_at > item.last) Object.assign(item, { last: created_at, label: description });
    byKey.set(key, item);
  }
  return [...byKey.values()].sort((a, b) => b.count - a.count || b.last.localeCompare(a.last));
}

/**
 * Completamenti della descrizione che si sta scrivendo: "12 piz" → "12 pizza".
 * Si cerca dalla coda più lunga della frase a quella più corta.
 * @returns {{description:string, text:string}[]}
 */
export function suggest(text, expenses, limit = 3) {
  const words = text.split(/\s+/).filter(Boolean);
  const trailingSpace = /\s$/.test(text) ? ' ' : '';
  const used = usedDescriptions(expenses);

  for (let start = 0; start < words.length; start++) {
    const tail = normalize(words.slice(start).join(' '));
    if (!/\p{L}/u.test(tail)) continue; // un numero da solo non è l'inizio di una descrizione
    const matches = used.filter(({ key }) => key.startsWith(tail + trailingSpace) && key !== tail);
    if (matches.length) {
      return matches.slice(0, limit).map(({ label }) => ({
        description: label,
        text: [...words.slice(0, start), label].join(' '),
      }));
    }
  }
  return [];
}

// --- Budget ------------------------------------------------------------------

/** 'ok' fino all'80%, 'warn' fino al 100%, 'over' oltre. */
export function budgetLevel(spent, limit) {
  if (cents(spent) > cents(limit)) return 'over';
  return cents(spent) * 100 > cents(limit) * 80 ? 'warn' : 'ok';
}

export const budgetPercent = (spent, limit) => Math.round((cents(spent) / cents(limit)) * 100);

const spentIn = (expenses, month, category) => expenses
  .filter((e) => e.kind === 'expense' && e.category === category && e.spent_on.startsWith(month))
  .reduce((sum, e) => sum + cents(e.amount), 0) / 100;

/**
 * L'avviso se la voce nuova o modificata fa superare l'80% o il 100% del budget.
 * @param {object[]} before voci prima del salvataggio
 * @returns {string|null}
 */
export function budgetAlert(budgets, before, changed) {
  const limit = budgets?.[changed.category];
  if (!limit || changed.kind !== 'expense') return null;
  const month = changed.spent_on.slice(0, 7);
  const old = spentIn(before, month, changed.category);
  const after = [...before.filter((e) => e.id !== changed.id), changed];
  const spent = spentIn(after, month, changed.category);

  const ranks = { ok: 0, warn: 1, over: 2 };
  if (ranks[budgetLevel(spent, limit)] <= ranks[budgetLevel(old, limit)]) return null;
  return `${changed.category}: ${budgetPercent(spent, limit)}% del budget`;
}

// --- Confronto col mese prima ------------------------------------------------

/**
 * Differenze fra due riepiloghi di monthSummary.
 * percentuale è null se uno dei due mesi non ha spese.
 */
export function compareMonths(current, previous) {
  const totals = (summary) => new Map(summary.perCategoria.map((r) => [r.category, cents(r.totale)]));
  const now = totals(current);
  const then = totals(previous);
  const perCategoria = {};
  for (const category of new Set([...now.keys(), ...then.keys()])) {
    perCategoria[category] = ((now.get(category) ?? 0) - (then.get(category) ?? 0)) / 100;
  }
  const comparable = current.spese > 0 && previous.spese > 0;
  return {
    percentuale: comparable ? Math.round(((current.spese - previous.spese) / previous.spese) * 100) : null,
    perCategoria,
  };
}
