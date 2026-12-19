import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBackup, validateBackup, mergeExpenses, restoreSettings, backupReminder, buildSheets, fileNames,
} from '../public/backup.js';

const NOW = new Date('2026-12-19T12:00:00Z');

const voce = (id, extra = {}) => ({
  id,
  amount: 12.5,
  kind: 'expense',
  category: 'Ristoranti',
  description: 'pizza',
  spent_on: '2026-12-19',
  created_at: '2026-12-19T10:00:00.000Z',
  updated_at: '2026-12-19T10:00:00.000Z',
  ...extra,
});

const roundTrip = (backup) => JSON.parse(JSON.stringify(backup));

test('andata e ritorno: dati identici', () => {
  const expenses = [
    voce('a'),
    voce('b', { amount: 1234.56, kind: 'income', category: 'Entrate', description: 'caffè "€" <b>' }),
    voce('c', { spent_on: '2025-01-01', description: '' }),
  ];
  const settings = { learned: { pizza: 'Svago' }, reminderHiddenUntil: '2026-12-20T00:00:00.000Z' };
  const file = roundTrip(buildBackup(expenses, settings, NOW));

  assert.equal(file.app, 'spiccioli');
  assert.equal(file.schema, 2);
  assert.equal(file.exported_at, NOW.toISOString());
  assert.deepEqual(file.expenses, expenses);
  assert.deepEqual(file.settings, { learned: { pizza: 'Svago' } });
  assert.deepEqual(validateBackup(file), {
    ok: true, errors: [], count: 3, from: '2025-01-01', to: '2026-12-19',
  });
});

test('backup vuoto valido', () => {
  assert.deepEqual(validateBackup(buildBackup([], {}, NOW)), {
    ok: true, errors: [], count: 0, from: null, to: null,
  });
});

test('file di un’altra app rifiutato', () => {
  for (const obj of [{ app: 'altro', schema: 1, expenses: [] }, {}, [], null, 'ciao', 42]) {
    const result = validateBackup(obj);
    assert.equal(result.ok, false);
    assert.match(result.errors[0], /non è un backup di Spiccioli/);
  }
});

test('schema futuro rifiutato con un messaggio chiaro', () => {
  const result = validateBackup({ ...buildBackup([], {}, NOW), schema: 3 });
  assert.equal(result.ok, false);
  assert.match(result.errors[0], /versione più nuova/);
});

test('voci corrotte segnalate', () => {
  const bad = [
    null,
    voce(''),
    voce(7),
    voce('x', { amount: 0 }),
    voce('x', { amount: -3 }),
    voce('x', { amount: '12' }),
    voce('x', { amount: 1.005 }),
    voce('x', { kind: 'altro' }),
    voce('x', { category: 'Boh' }),
    voce('x', { description: 'a'.repeat(201) }),
    voce('x', { spent_on: '2026-02-31' }),
    voce('x', { spent_on: '19/12/2026' }),
    voce('x', { created_at: 'ieri' }),
    voce('x', { updated_at: undefined }),
  ];
  for (const item of bad) {
    const result = validateBackup(buildBackup([voce('ok'), item], {}, NOW));
    assert.equal(result.ok, false, JSON.stringify(item));
    assert.match(result.errors[0], /^Voce 2: /);
  }
});

test('id ripetuti nello stesso file', () => {
  assert.equal(validateBackup(buildBackup([voce('a'), voce('a')], {}, NOW)).ok, false);
});

test('unisci non crea doppioni', () => {
  const current = [voce('a'), voce('b')];
  const once = mergeExpenses(current, [voce('b'), voce('c')]);
  assert.deepEqual(once.map((e) => e.id), ['a', 'b', 'c']);
  assert.deepEqual(mergeExpenses(once, [voce('b'), voce('c')]), once);
});

test('unisci: vince la voce aggiornata più di recente', () => {
  const older = voce('a', { amount: 1, updated_at: '2026-01-01T00:00:00.000Z' });
  const newer = voce('a', { amount: 2, updated_at: '2026-06-01T00:00:00.000Z' });
  assert.equal(mergeExpenses([older], [newer])[0].amount, 2);
  assert.equal(mergeExpenses([newer], [older])[0].amount, 2);
});

test('impostazioni: unisci tiene le presenti, sostituisci prende il file', () => {
  const current = { learned: { a: 'Casa' }, budgets: { Casa: 1 } };
  const backup = buildBackup([], { learned: { a: 'Spesa', b: 'Svago' } }, NOW);
  assert.deepEqual(restoreSettings(current, backup, 'merge'), {
    learned: { a: 'Casa', b: 'Svago' }, budgets: { Casa: 1 }, lastBackupAt: NOW.toISOString(),
  });
  assert.deepEqual(restoreSettings(current, backup, 'replace'), {
    learned: { a: 'Spesa', b: 'Svago' }, lastBackupAt: NOW.toISOString(),
  });
});

test('impostazioni: resta la data di backup più recente', () => {
  const later = '2027-01-01T00:00:00.000Z';
  const backup = buildBackup([], { lastBackupAt: '2020-01-01T00:00:00.000Z' }, NOW);
  assert.equal(restoreSettings({ lastBackupAt: later }, backup, 'replace').lastBackupAt, later);
  assert.equal(restoreSettings({}, backup, 'replace').lastBackupAt, NOW.toISOString());
});

test('promemoria del backup', () => {
  const recent = voce('a', { created_at: '2026-12-18T10:00:00.000Z' });
  const old = voce('b', { created_at: '2026-12-01T10:00:00.000Z' });
  const last = '2026-12-10T12:00:00.000Z';
  const check = (extra) => backupReminder({ expenses: [recent], lastBackupAt: last, now: NOW, ...extra });

  assert.deepEqual(check(), { days: 9 });
  assert.equal(check({ expenses: [old] }), null, 'nessuna voce nuova');
  assert.equal(check({ expenses: [] }), null);
  assert.equal(check({ lastBackupAt: '2026-12-12T12:00:00.000Z' }), null, 'sono 7 giorni');
  assert.equal(check({ hiddenUntil: '2026-12-20T00:00:00.000Z' }), null);
  assert.deepEqual(check({ hiddenUntil: '2026-12-19T00:00:00.000Z' }), { days: 9 });
  assert.deepEqual(check({ lastBackupAt: undefined, expenses: [old] }), { days: null });
  assert.equal(check({ lastBackupAt: undefined }), null, 'prima voce di ieri');
});

test('fogli Excel: riepilogo più uno per anno, con importi numerici', () => {
  const sheets = buildSheets([
    voce('a', { amount: 0.1 }),
    voce('b', { amount: 0.2 }),
    voce('c', { amount: 100, kind: 'income', category: 'Entrate' }),
    voce('d', { spent_on: '2025-12-31', category: 'Casa' }),
  ]);
  assert.deepEqual(sheets.map((s) => s.name), ['Riepilogo', '2025', '2026']);

  const [header, december2025, december2026] = sheets[0].rows;
  const value = (row, column) => row[header.indexOf(column)].v;
  assert.equal(december2025[0], '12/2025');
  assert.equal(value(december2025, 'Casa'), 12.5);
  assert.equal(value(december2026, 'Ristoranti'), 0.3);
  assert.equal(value(december2026, 'Entrate'), 100);
  assert.equal(value(december2026, 'Saldo'), 99.7);

  const [date, type, category, description, amount] = sheets[1].rows[1];
  assert.deepEqual(date, { t: 'n', v: 46022, z: 'dd/mm/yyyy' });
  assert.deepEqual([type, category, description], ['Spesa', 'Casa', 'pizza']);
  assert.equal(sheets[1].rows[1][5], '');
  assert.equal(amount.t, 'n');
});

test('nomi dei file', () => {
  assert.deepEqual(fileNames(new Date(2026, 0, 5)), {
    json: 'spese-backup-2026-01-05.json',
    excel: 'spiccioli-2026-01-05.xlsx',
  });
});

test('nota facoltativa: resta nel backup, e i backup senza nota restano validi', () => {
  const expenses = [voce('a', { note: 'cena con Marco' }), voce('b')];
  const file = roundTrip(buildBackup(expenses, {}, NOW));
  assert.equal(validateBackup(file).ok, true);
  assert.deepEqual(file.expenses, expenses);
  assert.equal(validateBackup({ ...file, schema: 1, expenses: [voce('b')] }).ok, true);
  assert.equal(buildSheets(expenses)[1].rows.some((row) => row[5] === 'cena con Marco'), true);
});

test('nota non valida rifiutata', () => {
  for (const note of [7, null, 'a'.repeat(501)]) {
    assert.equal(validateBackup(buildBackup([voce('a', { note })], {}, NOW)).ok, false, String(note));
  }
});
