import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  CATEGORIES, KEYWORDS, parseEntry, parseCommand, parseAmount, learnCategory, isoDate,
} from '../public/parser.js';

const TODAY = '2026-12-19';
const parse = (text, today = TODAY, learned) => parseEntry(text, today, learned);

describe('importi', () => {
  const cases = [
    ['12', 12],
    ['12.5', 12.5],
    ['12,50', 12.5],
    ['12,5', 12.5],
    ['1.500', 1500],
    ['1.234,56', 1234.56],
    ['€12', 12],
    ['12€', 12],
    ['€ 12', 12],
    ['12 €', 12],
    ['12 euro', 12],
  ];
  for (const [text, amount] of cases) {
    test(`${text} = ${amount}`, () => {
      const entry = parse(text);
      assert.equal(entry.amount, amount);
      assert.equal(entry.kind, 'expense');
      assert.equal(entry.description, '');
    });
  }

  test('+ indica un’entrata', () => {
    for (const text of ['+1500 stipendio', '+ 1500 stipendio', 'stipendio +1500']) {
      assert.deepEqual(parse(text), {
        amount: 1500,
        kind: 'income',
        category: 'Entrate',
        description: 'stipendio',
        spent_on: TODAY,
      });
    }
  });

  test('zero è un errore', () => {
    assert.ok(parse('0').error);
    assert.ok(parse('0,00 pizza').error);
  });

  test('testo senza numeri è un errore', () => {
    assert.ok(parse('pizza').error);
    assert.ok(parse('').error);
  });

  test('un importo enorme è un errore', () => {
    assert.ok(parse(`${'9'.repeat(400)} pizza`).error);
  });

  test('conta il primo numero, gli altri restano nella descrizione', () => {
    const entry = parse('24 pizze 2');
    assert.equal(entry.amount, 24);
    assert.equal(entry.description, 'pizze 2');
  });

  test('punteggiatura finale della dettatura', () => {
    assert.equal(parse('pizza 12,50.').amount, 12.5);
  });
});

describe('date', () => {
  const cases = [
    ['5 pane', '2026-12-19'],
    ['oggi 5 pane', '2026-12-19'],
    ['ieri 5 pane', '2026-12-18'],
    ['altroieri 5 pane', '2026-12-17'],
    ["l'altro ieri 5 pane", '2026-12-17'],
    ['15/12 5 pane', '2026-12-15'],
    ['5 pane 15/12/25', '2025-12-15'],
    ['5 pane 15-12-2025', '2025-12-15'],
    ['19/12 5 pane', '2026-12-19'],
  ];
  for (const [text, date] of cases) {
    test(`${text} → ${date}`, () => {
      const entry = parse(text);
      assert.equal(entry.spent_on, date);
      assert.equal(entry.amount, 5);
      assert.equal(entry.description, 'pane');
    });
  }

  test('31/02 non è una data e resta nella descrizione', () => {
    const entry = parse('5 pane 31/02');
    assert.equal(entry.spent_on, TODAY);
    assert.equal(entry.description, 'pane 31/02');
    assert.equal(entry.amount, 5);
  });

  test('28/12 scritto il 05/01 vale per l’anno prima', () => {
    assert.equal(parse('28/12 5 pane', '2027-01-05').spent_on, '2026-12-28');
  });

  test('29/02 senza anno prende l’anno bisestile passato', () => {
    assert.equal(parse('29/02 5 pane', '2025-01-10').spent_on, '2024-02-29');
  });

  test('ieri a cavallo del mese e dell’anno', () => {
    assert.equal(parse('ieri 5', '2027-01-01').spent_on, '2026-12-31');
  });

  test('today può essere una Date', () => {
    assert.equal(parse('ieri 5', new Date(2026, 2, 1, 23, 30)).spent_on, '2026-02-28');
  });

  test('isoDate usa la data locale', () => {
    assert.equal(isoDate(new Date(2026, 0, 5, 0, 30)), '2026-01-05');
  });
});

describe('categorie', () => {
  const cases = [
    ['12.50 pizza', 'Ristoranti'],
    ['30 pizzeria', 'Ristoranti'],
    ['1,20 caffè', 'Ristoranti'],
    ['1,20 CAFFE', 'Ristoranti'],
    ['4 bar', 'Ristoranti'],
    ['20 barbiere', 'Altro'],
    ['4 tramezzino', 'Ristoranti'],
    ['ieri 60 benzina', 'Trasporti'],
    ['45 conad', 'Spesa'],
    ['80 bolletta gas', 'Casa'],
    ['12 farmacia', 'Salute'],
    ['9 cinema', 'Svago'],
    ['30 amazon', 'Shopping'],
    ['10 cose varie', 'Altro'],
    ['10 #sva', 'Svago'],
    ['10 pizza #spesa', 'Spesa'],
    ['+50 rimborso', 'Entrate'],
  ];
  for (const [text, category] of cases) {
    test(`${text} → ${category}`, () => assert.equal(parse(text).category, category));
  }

  test('il #tag non resta nella descrizione', () => {
    assert.equal(parse('10 biglietti #sva').description, 'biglietti');
  });

  test('un #tag ambiguo o sconosciuto resta nella descrizione', () => {
    for (const tag of ['#s', '#boh', '#']) {
      const entry = parse(`10 ${tag}`);
      assert.equal(entry.category, 'Altro');
      assert.equal(entry.description, tag);
    }
  });

  test('#entrate rende la voce un’entrata', () => {
    assert.equal(parse('50 regalo #entrate').kind, 'income');
  });

  test('una categoria imparata batte le parole chiave', () => {
    const learned = { 'Pizza da Mario': 'Svago' };
    assert.equal(parse('15 pizza da mario', TODAY, learned).category, 'Svago');
    assert.equal(parse('15 pizza', TODAY, learned).category, 'Ristoranti');
    assert.equal(parse('15 pizza da mario #spesa', TODAY, learned).category, 'Spesa');
  });

  test('una categoria imparata non valida viene ignorata', () => {
    assert.equal(parse('15 pizza', TODAY, { pizza: 'Boh' }).category, 'Ristoranti');
    assert.equal(parse('15 constructor').category, 'Altro');
  });

  test('tutte le chiavi di KEYWORDS sono categorie valide e normalizzate', () => {
    for (const [category, words] of Object.entries(KEYWORDS)) {
      assert.ok(CATEGORIES.includes(category), category);
      for (const word of words) assert.match(word, /^[a-z0-9]+$/);
    }
  });

  test('la descrizione è lunga al massimo 200 caratteri', () => {
    assert.equal(parse(`5 ${'a'.repeat(300)}`).description.length, 200);
  });
});

describe('comandi', () => {
  const cases = [
    ['annulla', { command: 'undo' }],
    ['/annulla', { command: 'undo' }],
    ['Annulla.', { command: 'undo' }],
    ['cancella ultima', { command: 'undo' }],
    ['aiuto', { command: 'help' }],
    ['mese', { command: 'month', offset: 0 }],
    ['totale', { command: 'month', offset: 0 }],
    ['quanto ho speso', { command: 'month', offset: 0 }],
    ['mese scorso', { command: 'month', offset: -1 }],
    ['oggi', { command: 'day', offset: 0 }],
    ['ieri', { command: 'day', offset: -1 }],
    ['ristoranti', { command: 'filter', category: 'Ristoranti' }],
    ['spese trasporti', { command: 'filter', category: 'Trasporti' }],
    ['quanto ho speso in svago', { command: 'filter', category: 'Svago' }],
    ['tutto', { command: 'filter', category: null }],
    ['cerca amazon', { command: 'search', query: 'amazon' }],
    ['Cerca Caffè Roma', { command: 'search', query: 'Caffè Roma' }],
    ['backup', { command: 'backup' }],
  ];
  for (const [text, expected] of cases) {
    test(text, () => assert.deepEqual(parseCommand(text), expected));
  }

  test('le spese non sono comandi', () => {
    for (const text of ['12 pizza', 'ieri 60 benzina', '+1500 stipendio', 'pizza', 'cerca', '', 'constructor']) {
      assert.equal(parseCommand(text), null, text);
    }
  });
});

describe('categorie imparate', () => {
  test('una correzione vale dalla volta dopo, anche con maiuscole e accenti diversi', () => {
    const learned = learnCategory({}, 'Caffè  Roma', 'Svago');
    assert.deepEqual(learned, { 'caffe roma': 'Svago' });
    assert.equal(parse('3 CAFFE ROMA', TODAY, learned).category, 'Svago');
  });

  test('la nuova correzione sostituisce la vecchia', () => {
    const learned = learnCategory({ pizza: 'Svago' }, 'pizza', 'Spesa');
    assert.deepEqual(learned, { pizza: 'Spesa' });
  });

  test('senza descrizione o con categoria sconosciuta non si impara', () => {
    assert.deepEqual(learnCategory({}, '  ', 'Spesa'), {});
    assert.deepEqual(learnCategory({}, 'pizza', 'Boh'), {});
  });

  test('parseAmount accetta solo un importo', () => {
    assert.equal(parseAmount('1.234,56'), 1234.56);
    assert.equal(parseAmount(' € 12 '), 12);
    for (const text of ['', '0', '-3', '12 pizza', '1,234']) assert.equal(parseAmount(text), null, text);
  });
});
