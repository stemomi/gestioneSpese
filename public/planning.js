// Impostazioni: budget per categoria e voci ricorrenti.
import { CATEGORIES, parseAmount, isoDate } from './parser.js';
import { startingMonth, nextDate } from './recurring.js';
import * as db from './db.js';

const $ = (id) => document.getElementById(id);
const money = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', useGrouping: 'always' });
const italianDate = (iso) => iso.split('-').reverse().join('/');
const asInput = (amount) => (amount ? amount.toFixed(2).replace('.', ',') : '');
const BUDGET_CATEGORIES = CATEGORIES.filter((c) => c !== 'Entrate');

let onChange = async () => {};

function element(tag, text) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
}

// Un errore si mostra nella sezione in cui è successo.
const guard = (statusId, action) => async (event) => {
  event?.preventDefault();
  try {
    await action(event);
  } catch (error) {
    console.error(error);
    $(statusId).textContent = 'Errore: operazione non riuscita.';
  }
};

// --- Budget ------------------------------------------------------------------

async function saveBudget(category, input) {
  const budgets = { ...await db.getSetting('budgets') };
  const text = input.value.trim();
  const limit = parseAmount(text);
  if (text && limit === null) {
    $('budget-status').textContent = 'Importo non valido. Esempio: 100';
    input.value = asInput(budgets[category]);
    return;
  }
  if (limit === null) delete budgets[category];
  else budgets[category] = limit;
  await db.setSetting('budgets', budgets);
  input.value = asInput(limit);
  $('budget-status').textContent = limit === null
    ? `${category}: nessun budget.`
    : `${category}: budget di ${money.format(limit)} al mese.`;
  await onChange();
}

async function showBudgets() {
  const budgets = await db.getSetting('budgets') ?? {};
  for (const input of $('budgets').querySelectorAll('input')) {
    input.value = asInput(budgets[input.dataset.category]);
  }
}

// --- Voci ricorrenti ---------------------------------------------------------

const readRules = async () => await db.getSetting('recurring') ?? [];
const ruleName = (rule) => rule.description || rule.category;

async function changeRules(change) {
  await db.setSetting('recurring', change(await readRules()));
  await onChange();
  await showRules();
}

async function toggleRule(id) {
  const today = isoDate(new Date());
  await changeRules((rules) => rules.map((rule) => {
    if (rule.id !== id) return rule;
    if (rule.active) return { ...rule, active: false };
    // Riattivando non si recuperano i mesi di pausa.
    const start = startingMonth(rule.day_of_month, today);
    return { ...rule, active: true, last_month: start > rule.last_month ? start : rule.last_month };
  }));
}

async function deleteRule(rule) {
  if (!confirm(`Eliminare la ricorrente “${ruleName(rule)}”? Le voci già create restano.`)) return;
  await changeRules((rules) => rules.filter((r) => r.id !== rule.id));
}

async function showRules() {
  const rules = await readRules();
  $('recurring-empty').hidden = rules.length > 0;
  $('recurring').replaceChildren(...rules.map((rule) => {
    const text = element('span');
    const sign = rule.kind === 'income' ? '+' : '';
    text.append(
      element('strong', `${ruleName(rule)} · ${sign}${money.format(rule.amount)}`),
      element('small', `${rule.category}, il giorno ${rule.day_of_month} · ${
        rule.active ? `prossima: ${italianDate(nextDate(rule))}` : 'in pausa'}`),
    );
    const toggle = element('button', rule.active ? 'Pausa' : 'Riattiva');
    toggle.type = 'button';
    toggle.setAttribute('aria-label', `${toggle.textContent}: ${ruleName(rule)}`);
    toggle.addEventListener('click', guard('recurring-status', () => toggleRule(rule.id)));
    const remove = element('button', 'Elimina');
    remove.type = 'button';
    remove.setAttribute('aria-label', `Elimina: ${ruleName(rule)}`);
    remove.addEventListener('click', guard('recurring-status', () => deleteRule(rule)));

    const li = element('li');
    li.append(text, toggle, remove);
    return li;
  }));
}

async function addRule() {
  const amount = parseAmount($('rule-amount').value);
  const day = Number($('rule-day').value);
  if (amount === null) {
    $('recurring-status').textContent = 'Importo non valido. Esempio: 800';
    return;
  }
  if (!Number.isInteger(day) || day < 1 || day > 31) {
    $('recurring-status').textContent = 'Il giorno va da 1 a 31.';
    return;
  }
  const rule = {
    id: crypto.randomUUID(),
    amount,
    kind: $('rule-kind').value,
    category: $('rule-category').value,
    description: $('rule-description').value.trim(),
    day_of_month: day,
    active: true,
    last_month: startingMonth(day, isoDate(new Date())),
  };
  const first = nextDate(rule);
  await changeRules((rules) => [...rules, rule]);
  $('rule-form').reset();
  $('recurring-status').textContent = first === isoDate(new Date())
    ? 'Aggiunta: la voce di oggi è stata creata.'
    : `Aggiunta: la prima voce sarà il ${italianDate(first)}.`;
}

export async function showPlanning() {
  $('budget-status').textContent = '';
  $('recurring-status').textContent = '';
  await showBudgets();
  await showRules();
}

export function initPlanning(options) {
  onChange = options.onChange;

  $('budgets').append(...BUDGET_CATEGORIES.map((category) => {
    const input = element('input');
    Object.assign(input, { type: 'text', inputMode: 'decimal', autocomplete: 'off', placeholder: 'nessuno' });
    input.dataset.category = category;
    input.addEventListener('change', guard('budget-status', () => saveBudget(category, input)));
    const label = element('label', category);
    label.append(input);
    return label;
  }));

  $('rule-category').append(...CATEGORIES.map((c) => new Option(c, c)));
  $('rule-category').value = 'Casa';
  $('rule-category').addEventListener('change', () => {
    $('rule-kind').value = $('rule-category').value === 'Entrate' ? 'income' : 'expense';
  });
  $('rule-form').addEventListener('reset', () => setTimeout(() => { $('rule-category').value = 'Casa'; }));
  $('rule-form').addEventListener('submit', guard('recurring-status', addRule));
}
