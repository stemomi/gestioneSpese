// Piccolo wrapper di IndexedDB basato su Promise.

const DB_NAME = 'spiccioli';
const DB_VERSION = 1;

let opening = null;

// Le migrazioni sono solo additive: ogni case prosegue nel successivo e non cancella mai dati.
function upgrade(db, oldVersion) {
  switch (oldVersion) {
    case 0: {
      const expenses = db.createObjectStore('expenses', { keyPath: 'id' });
      expenses.createIndex('spent_on', 'spent_on');
      expenses.createIndex('category', 'category');
      expenses.createIndex('created_at', 'created_at');
      db.createObjectStore('settings');
    }
    // Le prossime versioni si aggiungono qui, con "case 1:" e così via.
  }
}

function open() {
  opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = (event) => upgrade(request.result, event.oldVersion);
    request.onsuccess = () => {
      const db = request.result;
      // Se un'altra scheda aggiorna il database, si chiude e si riapre alla prossima richiesta.
      db.onversionchange = () => {
        db.close();
        opening = null;
      };
      resolve(db);
    };
    request.onerror = () => {
      opening = null;
      reject(request.error);
    };
  });
  return opening;
}

// Esegue una richiesta e risolve solo a transazione conclusa, cioè a dati scritti.
async function run(storeName, mode, action) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const request = action(tx.objectStore(storeName));
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(tx.error);
  });
}

export const addExpense = (expense) => run('expenses', 'readwrite', (s) => s.add(expense));
export const updateExpense = (expense) => run('expenses', 'readwrite', (s) => s.put(expense));
export const deleteExpense = (id) => run('expenses', 'readwrite', (s) => s.delete(id));
export const getExpense = (id) => run('expenses', 'readonly', (s) => s.get(id));
export const allExpenses = () => run('expenses', 'readonly', (s) => s.getAll());

export const listByMonth = (month) => run('expenses', 'readonly', (s) =>
  s.index('spent_on').getAll(IDBKeyRange.bound(`${month}-01`, `${month}-31`)));

/** L'ultima voce inserita, oppure undefined. */
export async function lastCreated() {
  const cursor = await run('expenses', 'readonly', (s) => s.index('created_at').openCursor(null, 'prev'));
  return cursor?.value;
}

export const getSetting = (key) => run('settings', 'readonly', (s) => s.get(key));
export const setSetting = (key, value) => run('settings', 'readwrite', (s) => s.put(value, key));

/** Tutte le impostazioni come oggetto. */
export async function getAllSettings() {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('settings', 'readonly');
    const keys = tx.objectStore('settings').getAllKeys();
    const values = tx.objectStore('settings').getAll();
    tx.oncomplete = () => resolve(Object.fromEntries(keys.result.map((key, i) => [key, values.result[i]])));
    tx.onabort = () => reject(tx.error);
  });
}

/**
 * Scrive un ripristino in un'unica transazione: o riesce tutto, o i dati restano com'erano.
 * Con replace si svuotano prima voci e impostazioni, su richiesta esplicita dell'utente.
 */
export async function restoreData(expenses, settings, { replace = false } = {}) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['expenses', 'settings'], 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
    const expenseStore = tx.objectStore('expenses');
    const settingStore = tx.objectStore('settings');
    if (replace) {
      expenseStore.clear();
      settingStore.clear();
    }
    for (const expense of expenses) expenseStore.put(expense);
    for (const [key, value] of Object.entries(settings)) settingStore.put(value, key);
  });
}
