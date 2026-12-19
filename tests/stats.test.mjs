import { test } from 'node:test';
import assert from 'node:assert/strict';
import { monthSummary, groupByDay, shiftMonth, shiftDay } from '../public/stats.js';

const spesa = (amount, category = 'Altro', extra = {}) => ({ amount, kind: 'expense', category, ...extra });
const entrata = (amount, category = 'Entrate') => ({ amount, kind: 'income', category });

test('totali e saldo', () => {
  const summary = monthSummary([spesa(30), spesa(20), entrata(100)]);
  assert.equal(summary.spese, 50);
  assert.equal(summary.entrate, 100);
  assert.equal(summary.saldo, 50);
});

test('saldo negativo', () => {
  assert.equal(monthSummary([spesa(80), entrata(30)]).saldo, -50);
});

test('categorie ordinate per totale, con percentuali', () => {
  const { perCategoria } = monthSummary([
    spesa(10, 'Svago'), spesa(20, 'Spesa'), spesa(10, 'Spesa'), entrata(500),
  ]);
  assert.deepEqual(perCategoria, [
    { category: 'Spesa', totale: 30, percentuale: 75 },
    { category: 'Svago', totale: 10, percentuale: 25 },
  ]);
});

test('le entrate di altre categorie non entrano nel grafico delle spese', () => {
  const summary = monthSummary([entrata(20, 'Ristoranti')]);
  assert.equal(summary.entrate, 20);
  assert.deepEqual(summary.perCategoria, []);
});

test('mese vuoto', () => {
  assert.deepEqual(monthSummary([]), { spese: 0, entrate: 0, saldo: 0, perCategoria: [] });
});

test('arrotondamenti a 2 decimali', () => {
  const summary = monthSummary([spesa(0.1), spesa(0.2), entrata(0.3)]);
  assert.equal(summary.spese, 0.3);
  assert.equal(summary.saldo, 0);
  assert.equal(summary.perCategoria[0].totale, 0.3);
});

test('raggruppa per giorno, dal più recente', () => {
  const groups = groupByDay([
    spesa(1, 'Altro', { spent_on: '2026-12-17', created_at: '2026-12-19T10:00:00Z' }),
    spesa(2, 'Altro', { spent_on: '2026-12-19', created_at: '2026-12-19T08:00:00Z' }),
    spesa(3, 'Altro', { spent_on: '2026-12-19', created_at: '2026-12-19T09:00:00Z' }),
  ]);
  assert.deepEqual(groups.map((g) => g.day), ['2026-12-19', '2026-12-17']);
  assert.deepEqual(groups[0].items.map((i) => i.amount), [3, 2]);
  assert.deepEqual(groupByDay([]), []);
});

test('cambio d’anno nei mesi e nei giorni', () => {
  assert.equal(shiftMonth('2026-12', 1), '2027-01');
  assert.equal(shiftMonth('2027-01', -1), '2026-12');
  assert.equal(shiftDay('2027-01-01', -1), '2026-12-31');
});
