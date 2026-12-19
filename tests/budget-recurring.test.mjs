import { test } from 'node:test';
import assert from 'node:assert/strict';
import { monthSummary, shiftMonth, budgetLevel, budgetPercent, budgetAlert, compareMonths } from '../public/stats.js';
import {
  occurrence, startingMonth, nextDate, generateRecurring, mergeRules, isValidRule,
} from '../public/recurring.js';
import { buildBackup, validateBackup, restoreSettings } from '../public/backup.js';

const NOW = '2026-12-19T10:00:00.000Z';

const rule = (extra = {}) => ({
  id: 'r1', amount: 800, kind: 'expense', category: 'Casa', description: 'affitto',
  day_of_month: 1, active: true, last_month: '2026-12', ...extra,
});

const spesa = (id, amount, spent_on = '2026-12-10', category = 'Ristoranti') =>
  ({ id, amount, kind: 'expense', category, spent_on });

test('soglie dei budget', () => {
  assert.equal(budgetLevel(0, 100), 'ok');
  assert.equal(budgetLevel(80, 100), 'ok');
  assert.equal(budgetLevel(80.01, 100), 'warn');
  assert.equal(budgetLevel(100, 100), 'warn');
  assert.equal(budgetLevel(100.01, 100), 'over');
  assert.equal(budgetPercent(85, 100), 85);
});

test('avviso solo quando si supera una soglia', () => {
  const budgets = { Ristoranti: 100 };
  const before = [spesa('a', 70), spesa('vecchia', 500, '2026-11-10')];
  assert.equal(budgetAlert(budgets, before, spesa('b', 10)), null, 'esattamente 80%');
  assert.equal(budgetAlert(budgets, before, spesa('b', 15)), 'Ristoranti: 85% del budget');
  assert.equal(budgetAlert(budgets, before, spesa('b', 40)), 'Ristoranti: 110% del budget');
  assert.equal(budgetAlert(budgets, [spesa('a', 85)], spesa('b', 1)), null, 'era già oltre l’80%');
  assert.equal(budgetAlert(budgets, before, spesa('a', 90)), 'Ristoranti: 90% del budget', 'modifica');
  assert.equal(budgetAlert(budgets, before, spesa('b', 90, '2026-12-10', 'Svago')), null);
  assert.equal(budgetAlert(budgets, before, { ...spesa('b', 90), kind: 'income' }), null);
});

test('confronto con il mese prima, anche a gennaio', () => {
  assert.equal(shiftMonth('2027-01', -1), '2026-12');
  const january = monthSummary([spesa('a', 112, '2027-01-05'), spesa('b', 20, '2027-01-05', 'Casa')]);
  const december = monthSummary([spesa('c', 100, '2026-12-05'), spesa('d', 50, '2026-12-05', 'Svago')]);
  assert.deepEqual(compareMonths(january, december), {
    percentuale: -12,
    perCategoria: { Ristoranti: 12, Casa: 20, Svago: -50 },
  });
  assert.equal(compareMonths(january, monthSummary([])).percentuale, null);
  assert.equal(compareMonths(monthSummary([]), december).percentuale, null);
});

test('giorno 31 in un mese più corto: ultimo giorno', () => {
  assert.equal(occurrence('2026-11', 31), '2026-11-30');
  assert.equal(occurrence('2027-02', 31), '2027-02-28');
  assert.equal(occurrence('2028-02', 30), '2028-02-29');
  assert.equal(occurrence('2026-12', 5), '2026-12-05');
});

test('una ricorrente nuova non crea le date già passate', () => {
  assert.equal(startingMonth(1, '2026-12-19'), '2026-12');
  assert.equal(startingMonth(19, '2026-12-19'), '2026-11', 'oggi si crea');
  assert.equal(startingMonth(25, '2026-12-19'), '2026-11');
  assert.equal(nextDate(rule()), '2027-01-01');
});

test('mesi saltati, senza doppioni al secondo avvio', () => {
  const first = generateRecurring([rule()], '2027-03-19', NOW);
  assert.deepEqual(first.expenses.map((e) => e.spent_on), ['2027-01-01', '2027-02-01', '2027-03-01']);
  assert.deepEqual(first.expenses.map((e) => e.id), ['r1:2027-01', 'r1:2027-02', 'r1:2027-03']);
  assert.equal(first.expenses[0].recurring_id, 'r1');
  assert.equal(first.rules[0].last_month, '2027-03');
  assert.deepEqual(generateRecurring(first.rules, '2027-03-19', NOW).expenses, []);
});

test('non crea voci future, sospese o non valide', () => {
  assert.deepEqual(generateRecurring([rule()], '2026-12-31').expenses, []);
  assert.deepEqual(generateRecurring([rule({ active: false })], '2027-03-19').expenses, []);
  assert.deepEqual(generateRecurring([rule({ amount: 'x' })], '2027-03-19').expenses, []);
  assert.equal(isValidRule(rule({ day_of_month: 32 })), false);
});

test('le voci generate passano il controllo del backup', () => {
  const { expenses, rules } = generateRecurring([rule()], '2027-01-19', NOW);
  const settings = { budgets: { Casa: 900 }, recurring: rules };
  const file = JSON.parse(JSON.stringify(buildBackup(expenses, settings, new Date(NOW))));
  assert.equal(validateBackup(file).ok, true);
  assert.deepEqual(file.settings, settings);
  assert.deepEqual(file.expenses, expenses);
  assert.equal(restoreSettings({}, file, 'replace').recurring[0].last_month, '2027-01');
});

test('budget o ricorrenti non validi nel backup: file rifiutato', () => {
  const bad = [
    { budgets: [] }, { budgets: { Boh: 10 } }, { budgets: { Casa: -1 } },
    { recurring: {} }, { recurring: [rule({ category: 'Boh' })] }, { recurring: [rule(), rule()] },
  ];
  for (const settings of bad) {
    assert.equal(validateBackup(buildBackup([], settings)).ok, false, JSON.stringify(settings));
  }
});

test('unisci tiene le ricorrenti di entrambi e l’ultimo mese più avanti', () => {
  const merged = mergeRules(
    [rule({ amount: 850, last_month: '2026-11' })],
    [rule({ last_month: '2027-01' }), rule({ id: 'r2' })],
  );
  assert.deepEqual(merged.map((r) => [r.id, r.amount, r.last_month]),
    [['r1', 850, '2027-01'], ['r2', 800, '2026-12']]);
  const file = buildBackup([], { recurring: [rule({ id: 'r2' })] }, new Date(NOW));
  assert.deepEqual(restoreSettings({ recurring: [rule()] }, file, 'merge').recurring.map((r) => r.id).sort(),
    ['r1', 'r2']);
});
