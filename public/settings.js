// Schermata Impostazioni: backup, esportazione in Excel e ripristino.
import {
  MAX_FILE_SIZE, buildBackup, validateBackup, mergeExpenses, restoreSettings, buildSheets, fileNames,
} from './backup.js';
import { showPlanning } from './planning.js';
import * as db from './db.js';

const $ = (id) => document.getElementById(id);
const italianDate = (iso) => iso.split('-').reverse().join('/');
const countLabel = (count) => (count === 1 ? '1 voce' : `${count} voci`);

let onChange = () => {};
let pending = null; // backup letto da file, in attesa di conferma

function status(message) {
  $('settings-status').textContent = message;
}

function download(file) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

/**
 * Apre il menu Condividi; se non si può, scarica il file.
 * @returns {Promise<'shared'|'downloaded'|'cancelled'>}
 */
async function deliver(file, shareable = file) {
  if (navigator.canShare?.({ files: [shareable] })) {
    try {
      await navigator.share({ files: [shareable] });
      return 'shared';
    } catch (error) {
      if (error.name === 'AbortError') return 'cancelled';
      console.warn('Condivisione non riuscita, scarico il file.', error.name);
    }
  }
  download(file);
  return 'downloaded';
}

const outcomes = {
  shared: (name) => `Condiviso: ${name}`,
  downloaded: (name) => `Scaricato: ${name} (cartella Download).`,
  cancelled: () => 'Condivisione annullata.',
};

export async function backupNow() {
  const now = new Date();
  const backup = buildBackup(await db.allExpenses(), await db.getAllSettings(), now);
  const text = JSON.stringify(backup, null, 2);
  const name = fileNames(now).json;
  const file = new File([text], name, { type: 'application/json' });
  // Chrome non condivide i file .json: nel menu Condividi va una copia .txt, identica.
  const shareable = new File([text], `${name}.txt`, { type: 'text/plain' });

  const outcome = await deliver(file, shareable);
  status(outcomes[outcome](outcome === 'shared' ? shareable.name : name));
  if (outcome === 'cancelled') return;
  await db.setSetting('lastBackupAt', backup.exported_at);
  await refresh();
  onChange();
}

let xlsxLoading = null;

// La libreria pesa: si carica solo quando serve, dallo stesso sito.
function loadXlsx() {
  xlsxLoading ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = './vendor/xlsx.mini.min.js';
    script.onload = () => resolve(globalThis.XLSX);
    script.onerror = () => {
      xlsxLoading = null;
      script.remove();
      reject(new Error('Libreria Excel non caricata'));
    };
    document.head.append(script);
  });
  return xlsxLoading;
}

async function exportExcel() {
  const expenses = await db.allExpenses();
  if (!expenses.length) {
    status('Non ci sono voci da esportare.');
    return;
  }
  const XLSX = await loadXlsx();
  const book = XLSX.utils.book_new();
  for (const { name, rows } of buildSheets(expenses)) {
    const sheet = XLSX.utils.aoa_to_sheet(rows);
    sheet['!cols'] = rows[0].map((title) => ({ wch: title === 'Descrizione' || title === 'Nota' ? 40 : 13 }));
    XLSX.utils.book_append_sheet(book, sheet, name);
  }
  const name = fileNames().excel;
  const file = new File([XLSX.write(book, { type: 'array', bookType: 'xlsx' })], name, {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  status(outcomes[await deliver(file)](name));
}

function clearRestore() {
  pending = null;
  $('restore').hidden = true;
}

async function readBackup(file) {
  clearRestore();
  if (file.size > MAX_FILE_SIZE) {
    status('Il file è troppo grande (massimo 20 MB).');
    return;
  }
  let backup;
  try {
    backup = JSON.parse((await file.text()).replace(/^\uFEFF/, ''));
  } catch {
    status('Il file non è un backup di Spiccioli: non si riesce a leggerlo.');
    return;
  }
  const result = validateBackup(backup);
  if (!result.ok) {
    status(result.errors.join(' '));
    return;
  }
  pending = backup;
  const range = result.count ? `, dal ${italianDate(result.from)} al ${italianDate(result.to)}` : '';
  $('restore-summary').textContent = `${countLabel(result.count)}${range}`;
  $('restore').hidden = false;
  status('');
}

async function restore(mode) {
  if (!pending) return;
  const current = await db.allExpenses();
  const replace = mode === 'replace';
  if (replace) {
    const lost = countLabel(current.length);
    if (!confirm(`Sostituire tutti i dati? Sul telefono ci sono ${lost}.`)) return;
    if (!confirm(`Ultima conferma: cancellare ${lost} e tenere solo il contenuto del file?`)) return;
  }
  const backup = pending;
  const expenses = replace ? backup.expenses : mergeExpenses(current, backup.expenses);
  const settings = restoreSettings(await db.getAllSettings(), backup, mode);
  await db.restoreData(expenses, settings, { replace });

  clearRestore();
  status(replace
    ? `Ripristino completato: ${countLabel(expenses.length)}.`
    : `Ripristino completato: aggiunte ${expenses.length - current.length}, in totale ${countLabel(expenses.length)}.`);
  await refresh();
  onChange();
}

async function refresh() {
  const last = await db.getSetting('lastBackupAt');
  $('last-backup').textContent = last
    ? `Ultimo backup: ${new Date(last).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' })}`
    : 'Non hai ancora fatto un backup.';
  const persisted = await navigator.storage?.persisted?.();
  $('storage-status').textContent = persisted
    ? 'Dati protetti dalla pulizia automatica: sì'
    : 'Dati protetti dalla pulizia automatica: no. Fai spesso il backup.';
  showVersion();
  await showLearned();
  await showPlanning();
}

async function showLearned() {
  const rules = Object.entries(await db.getSetting('learned') ?? {})
    .sort(([a], [b]) => a.localeCompare(b, 'it'));
  $('learned-empty').hidden = rules.length > 0;
  $('learned').replaceChildren(...rules.map(([description, category]) => {
    const text = document.createElement('span');
    text.textContent = `${description} → ${category}`;
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Elimina';
    button.setAttribute('aria-label', `Elimina la regola per ${description}`);
    button.addEventListener('click', guard(async () => {
      const current = await db.getSetting('learned') ?? {};
      delete current[description];
      await db.setSetting('learned', current);
      await showLearned();
      onChange();
    }));
    const li = document.createElement('li');
    li.append(text, button);
    return li;
  }));
}

// La versione è quella del service worker che sta servendo l'app.
function showVersion() {
  $('app-version').textContent = 'Versione: —';
  const worker = navigator.serviceWorker?.controller;
  if (!worker) return;
  const channel = new MessageChannel();
  channel.port1.onmessage = ({ data }) => { $('app-version').textContent = `Versione: ${data}`; };
  worker.postMessage('VERSION', [channel.port2]);
}

export async function openSettings() {
  clearRestore();
  status('');
  await refresh();
  if (!$('settings').open) $('settings').showModal();
}

// Un errore si mostra nella schermata, che copre il toast.
const guard = (action) => async () => {
  try {
    await action();
  } catch (error) {
    console.error(error);
    status('Errore: operazione non riuscita.');
  }
};

export function initSettings(options) {
  onChange = options.onChange;
  $('backup-json').addEventListener('click', guard(backupNow));
  $('export-excel').addEventListener('click', guard(exportExcel));
  $('restore-pick').addEventListener('click', () => $('restore-file').click());
  $('restore-file').addEventListener('change', guard(async () => {
    const [file] = $('restore-file').files;
    $('restore-file').value = ''; // così si può scegliere di nuovo lo stesso file
    if (file) await readBackup(file);
  }));
  $('restore-merge').addEventListener('click', guard(() => restore('merge')));
  $('restore-replace').addEventListener('click', guard(() => restore('replace')));
  $('restore-cancel').addEventListener('click', clearRestore);
}
