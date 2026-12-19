import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  monthSummary, groupByDay, shiftMonth, shiftDay, searchExpenses, suggest,
} from '../public/stats.js';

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

const used = (description, created_at = '2026-01-01') => ({ description, created_at });

test('ricerca senza distinzione di maiuscole e accenti', () => {
  const items = [used('Amazon libri'), used('caffè'), used('pizza'), used('')];
  assert.deepEqual(searchExpenses(items, 'AMAZON'), [items[0]]);
  assert.deepEqual(searchExpenses(items, 'caffe'), [items[1]]);
  assert.deepEqual(searchExpenses(items, 'zz'), [items[2]]);
  assert.deepEqual(searchExpenses(items, '  '), []);
});

test('suggerimenti: le 3 descrizioni più usate che iniziano con il testo', () => {
  const items = [
    used('pizza'), used('pizza'), used('pizza'), used('pane'), used('pane'),
    used('parcheggio', '2026-03-01'), used('palestra', '2026-02-01'),
  ];
  assert.deepEqual(suggest('12 p', items).map((s) => s.description), ['pizza', 'pane', 'parcheggio']);
  assert.deepEqual(suggest('12 piz', items), [{ description: 'pizza', text: '12 pizza' }]);
  assert.deepEqual(suggest('ieri 8 PAL', items), [{ description: 'palestra', text: 'ieri 8 palestra' }]);
});

test('suggerimenti su più parole', () => {
  const items = [used('Pizza da Mario')];
  assert.equal(suggest('15 pizza da', items)[0].text, '15 Pizza da Mario');
  assert.equal(suggest('15 pizza ', items)[0].text, '15 Pizza da Mario');
});

test('nessun suggerimento', () => {
  const items = [used('pizza'), used('24 ore')];
  for (const text of ['', '12', '12 ', '12 pizza', '12 xyz']) assert.deepEqual(suggest(text, items), [], text);
});

test('la ricerca guarda anche le note', () => {
  const items = [{ ...used('pizza'), note: 'con Marco' }, used('pane')];
  assert.deepEqual(searchExpenses(items, 'marco'), [items[0]]);
});
