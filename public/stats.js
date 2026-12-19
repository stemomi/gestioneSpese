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

/** Voci la cui descrizione contiene il testo, senza distinguere maiuscole e accenti. */
export function searchExpenses(expenses, query) {
  const needle = normalize(query);
  return needle ? expenses.filter((e) => normalize(e.description).includes(needle)) : [];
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
