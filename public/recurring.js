// Voci ricorrenti: logica pura, niente DOM.
import { CATEGORIES } from './parser.js';
import { shiftMonth } from './stats.js';

/** Il giorno della ricorrente in quel mese; se il mese è più corto, l'ultimo. */
export function occurrence(month, dayOfMonth) {
  const [year, number] = month.split('-').map(Number);
  const last = new Date(year, number, 0).getDate();
  return `${month}-${String(Math.min(dayOfMonth, last)).padStart(2, '0')}`;
}

/**
 * Ultimo mese da considerare già fatto per una ricorrente nuova o riattivata:
 * le date passate non si creano, quella di oggi sì.
 */
export function startingMonth(dayOfMonth, today) {
  const month = today.slice(0, 7);
  return occurrence(month, dayOfMonth) >= today ? shiftMonth(month, -1) : month;
}

/** La data della prossima voce che verrà creata. */
export const nextDate = (rule) => occurrence(shiftMonth(rule.last_month, 1), rule.day_of_month);

export function isValidRule(rule) {
  return rule !== null && typeof rule === 'object'
    && typeof rule.id === 'string' && rule.id !== ''
    && typeof rule.amount === 'number' && rule.amount > 0 && rule.amount <= 1_000_000_000
    && Math.abs(rule.amount * 100 - Math.round(rule.amount * 100)) <= 1e-4
    && (rule.kind === 'expense' || rule.kind === 'income')
    && CATEGORIES.includes(rule.category)
    && typeof rule.description === 'string' && Array.from(rule.description).length <= 200
    && Number.isInteger(rule.day_of_month) && rule.day_of_month >= 1 && rule.day_of_month <= 31
    && typeof rule.active === 'boolean'
    && /^\d{4}-(0[1-9]|1[0-2])$/.test(rule.last_month);
}

/**
 * Le voci dei mesi mancanti fino a oggi. L'id è fisso per ricorrente e mese,
 * così la stessa voce non può nascere due volte.
 * @returns {{expenses:object[], rules:object[]}} rules con last_month aggiornato
 */
export function generateRecurring(rules, today, now = new Date().toISOString()) {
  const expenses = [];
  const updated = rules.map((rule) => {
    if (!isValidRule(rule) || !rule.active) return rule;
    let done = rule.last_month;
    for (let month = shiftMonth(done, 1); occurrence(month, rule.day_of_month) <= today;
      month = shiftMonth(month, 1)) {
      expenses.push({
        id: `${rule.id}:${month}`,
        recurring_id: rule.id,
        amount: rule.amount,
        kind: rule.kind,
        category: rule.category,
        description: rule.description,
        spent_on: occurrence(month, rule.day_of_month),
        created_at: now,
        updated_at: now,
      });
      done = month;
    }
    return { ...rule, last_month: done };
  });
  return { expenses, rules: updated };
}

/** Unisce per id; restano le impostazioni presenti e l'ultimo mese generato più avanti. */
export function mergeRules(current, incoming) {
  const byId = new Map(incoming.map((rule) => [rule.id, rule]));
  for (const rule of current) {
    const other = byId.get(rule.id);
    const last = other && other.last_month > rule.last_month ? other.last_month : rule.last_month;
    byId.set(rule.id, { ...rule, last_month: last });
  }
  return [...byId.values()];
}
