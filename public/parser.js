// Riconoscimento delle frasi e dei comandi: solo regole, niente DOM.

export const CATEGORIES = [
  'Spesa', 'Ristoranti', 'Trasporti', 'Casa', 'Salute',
  'Svago', 'Shopping', 'Entrate', 'Altro',
];

// Parole in minuscolo e senza accenti. Quelle di 4+ lettere valgono anche
// come inizio di parola, quelle più corte solo se uguali.
export const KEYWORDS = {
  Spesa: [
    'spesa', 'supermercato', 'conad', 'esselunga', 'lidl', 'migros', 'coop', 'carrefour',
    'eurospin', 'aldi', 'despar', 'penny', 'iper', 'denner', 'panificio', 'pane',
    'macelleria', 'fruttivendolo', 'verdura', 'frutta',
  ],
  Ristoranti: [
    'ristorante', 'pizza', 'pizze', 'pizzeria', 'bar', 'caffe', 'cappuccino', 'colazione',
    'pranzo', 'cena', 'sushi', 'trattoria', 'osteria', 'gelato', 'gelateria', 'birra',
    'aperitivo', 'kebab', 'panino', 'tramezzino', 'mensa', 'mcdonald',
  ],
  Trasporti: [
    'benzina', 'diesel', 'gasolio', 'treno', 'sbb', 'autostrada', 'pedaggio', 'parcheggio',
    'bus', 'autobus', 'tram', 'metro', 'taxi', 'uber', 'aereo', 'meccanico', 'gommista',
  ],
  Casa: [
    'affitto', 'mutuo', 'bolletta', 'bollette', 'luce', 'gas', 'acqua', 'internet',
    'condominio', 'ikea', 'detersivo', 'idraulico', 'elettricista',
  ],
  Salute: [
    'farmacia', 'farmaci', 'medicine', 'medico', 'dottore', 'dentista', 'visita',
    'ticket', 'ottico', 'fisioterapia',
  ],
  Svago: [
    'cinema', 'teatro', 'concerto', 'museo', 'netflix', 'spotify', 'palestra',
    'piscina', 'libro', 'libri', 'gioco', 'giochi', 'hotel', 'vacanza',
  ],
  Shopping: [
    'amazon', 'zalando', 'scarpe', 'vestiti', 'maglietta', 'pantaloni', 'zara',
    'decathlon', 'regalo', 'mediaworld',
  ],
};

const MAX_DESCRIPTION = 200;
const MAX_AMOUNT = 1_000_000_000;

// 1.234,56 · 1.500 · 12,50 · 12.5 · 12, con € e + facoltativi.
const AMOUNT_RE = /^(\+)?€?(\+)?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)€?$/;
const THOUSANDS_RE = /^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/;

const toNumber = (number) => Number(THOUSANDS_RE.test(number)
  ? number.replace(/\./g, '').replace(',', '.')
  : number.replace(',', '.'));

const DAY_WORDS = { oggi: 0, ieri: -1, altroieri: -2 };

/** Minuscolo, senza accenti e con spazi singoli. */
export function normalize(text) {
  return String(text)
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/’/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

/** Data locale in formato YYYY-MM-DD. */
export function isoDate(date) {
  const y = String(date.getFullYear()).padStart(4, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Un importo scritto da solo (12,50 · 1.234,56 · € 12), oppure null se non è valido. */
export function parseAmount(text) {
  const match = String(text).replace(/\s+/g, '').match(AMOUNT_RE);
  if (!match) return null;
  const amount = toNumber(match[3]);
  return amount > 0 && amount <= MAX_AMOUNT ? amount : null;
}

// today può essere una Date oppure una stringa YYYY-MM-DD.
function toDate(today) {
  if (today instanceof Date) return today;
  const [y, m, d] = today.split('-').map(Number);
  return new Date(y, m - 1, d);
}

// Restituisce la data solo se esiste davvero (31/02 → null).
function validDate(year, month, day) {
  const date = new Date(year, month - 1, day);
  const ok = date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
  return ok ? date : null;
}

function parseDateToken(token, now) {
  const word = normalize(token);
  if (Object.hasOwn(DAY_WORDS, word)) {
    return isoDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() + DAY_WORDS[word]));
  }

  // dd/mm, dd/mm/yy, dd/mm/yyyy, dd-mm-yyyy
  const match = token.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?$/)
    ?? token.match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/);
  if (!match) return null;

  const day = Number(match[1]);
  const month = Number(match[2]);
  if (match[3]) {
    const year = Number(match[3]) + (match[3].length === 2 ? 2000 : 0);
    const date = validDate(year, month, day);
    return date && isoDate(date);
  }

  // Senza anno: quest'anno, oppure l'anno scorso se cadrebbe nel futuro.
  const thisYear = validDate(now.getFullYear(), month, day);
  if (thisYear && isoDate(thisYear) <= isoDate(now)) return isoDate(thisYear);
  const lastYear = validDate(now.getFullYear() - 1, month, day);
  return lastYear && isoDate(lastYear);
}

// Toglie la punteggiatura finale che aggiunge la dettatura.
const trimPunctuation = (token) => token.replace(/[.,;:!?]+$/, '');

// #sva → Svago. Vale solo se l'abbreviazione indica una categoria sola.
function categoryFromTag(token) {
  if (!token.startsWith('#')) return null;
  const tag = normalize(trimPunctuation(token.slice(1)));
  if (!tag) return null;
  const matches = CATEGORIES.filter((c) => normalize(c).startsWith(tag));
  return matches.length === 1 ? matches[0] : null;
}

function categoryFromLearned(description, learned) {
  const key = normalize(description);
  if (!key || !learned) return null;
  const found = Object.entries(learned).find(([text]) => normalize(text) === key);
  return found && CATEGORIES.includes(found[1]) ? found[1] : null;
}

/**
 * Nuove regole imparate dopo una correzione: descrizione normalizzata → categoria.
 * Senza descrizione o con una categoria sconosciuta non cambia niente.
 */
export function learnCategory(learned, description, category) {
  const key = normalize(description);
  if (!key || !CATEGORIES.includes(category)) return learned;
  return { ...learned, [key]: category };
}

// Vince la prima parola riconosciuta; per quella parola, la chiave più lunga
// (così "tramezzino" non finisce in Trasporti per via di "tram").
function categoryFromKeywords(description) {
  for (const word of normalize(description).split(/[^a-z0-9]+/)) {
    let best = null;
    for (const [category, keywords] of Object.entries(KEYWORDS)) {
      for (const keyword of keywords) {
        const hit = keyword.length >= 4 ? word.startsWith(keyword) : word === keyword;
        if (hit && keyword.length > (best?.length ?? 0)) best = { category, length: keyword.length };
      }
    }
    if (best) return best.category;
  }
  return null;
}

/**
 * Trasforma una frase in una voce.
 * @param {string} text frase scritta dall'utente
 * @param {Date|string} today data di riferimento
 * @param {Record<string,string>} [learned] descrizione → categoria
 * @returns {{amount:number, kind:'expense'|'income', category:string, description:string, spent_on:string}|{error:string}}
 */
export function parseEntry(text, today, learned = {}) {
  const now = toDate(today);
  const tokens = String(text ?? '')
    .replace(/(?:\bl['’])?\baltro[\s-]+ieri\b/gi, 'altroieri')
    .split(/\s+/)
    .filter(Boolean);

  let amount = null;
  let income = false;
  let spentOn = null;
  let tagCategory = null;
  const rest = [];

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    const clean = trimPunctuation(token);

    if (!spentOn) {
      spentOn = parseDateToken(clean, now);
      if (spentOn) continue;
    }

    if (!tagCategory) {
      tagCategory = categoryFromTag(token);
      if (tagCategory) continue;
    }

    if (amount === null) {
      const match = clean.match(AMOUNT_RE);
      if (match) {
        const [, plusBefore, plusAfter, number] = match;
        amount = toNumber(number);
        income = Boolean(plusBefore || plusAfter);
        // "+ 12", "€ 12", "12 €", "12 euro": i simboli staccati fanno parte dell'importo.
        while (['+', '€'].includes(rest.at(-1))) {
          if (rest.pop() === '+') income = true;
        }
        if (/^(€|euro|eur)$/i.test(trimPunctuation(tokens[i + 1] ?? ''))) i++;
        continue;
      }
    }

    rest.push(token);
  }

  if (amount === null) return { error: 'Manca l’importo. Esempio: 12,50 pizza' };
  if (amount <= 0) return { error: 'L’importo deve essere maggiore di zero.' };
  if (amount > MAX_AMOUNT) return { error: 'L’importo è troppo grande.' };

  const description = Array.from(rest.join(' ')).slice(0, MAX_DESCRIPTION).join('').trim();
  const category = tagCategory
    ?? categoryFromLearned(description, learned)
    ?? categoryFromKeywords(description)
    ?? (income ? 'Entrate' : 'Altro');

  return {
    amount,
    kind: income || category === 'Entrate' ? 'income' : 'expense',
    category,
    description,
    spent_on: spentOn ?? isoDate(now),
  };
}

const COMMANDS = {
  annulla: { command: 'undo' },
  'cancella ultima': { command: 'undo' },
  "cancella l'ultima": { command: 'undo' },
  aiuto: { command: 'help' },
  mese: { command: 'month', offset: 0 },
  totale: { command: 'month', offset: 0 },
  'quanto ho speso': { command: 'month', offset: 0 },
  'mese scorso': { command: 'month', offset: -1 },
  oggi: { command: 'day', offset: 0 },
  ieri: { command: 'day', offset: -1 },
  tutto: { command: 'filter', category: null },
  backup: { command: 'backup' },
};

/**
 * Riconosce un comando. La frase deve essere il comando intero.
 * @param {string} text
 * @returns {{command:string, offset?:number, category?:string|null, query?:string}|null}
 */
export function parseCommand(text) {
  const raw = String(text ?? '').trim().replace(/^\//, '').trim();

  const search = raw.match(/^cerca\s+(.+)$/is);
  if (search) return { command: 'search', query: search[1].trim() };

  const phrase = trimPunctuation(normalize(raw)).trim();
  if (Object.hasOwn(COMMANDS, phrase)) return { ...COMMANDS[phrase] };

  const name = phrase.replace(/^(quanto ho speso (in|per|di) |spese )/, '');
  const category = CATEGORIES.find((c) => normalize(c) === name);
  return category ? { command: 'filter', category } : null;
}
