# Fase 3 – Backup e ripristino

**Obiettivo:** prima di usare l'app sul telefono, i dati devono potersi salvare e recuperare. I dati esistono solo nel telefono, quindi questa fase è fondamentale.

Riferimenti: `docs/PIANO.md` sezione 8.

## Compiti

- [ ] **`public/backup.js`** (logica pura, testabile):
  - `buildBackup(expenses, settings, now)` restituisce l'oggetto `{ app: "spiccioli", schema: 1, exported_at, expenses, settings }`;
  - `validateBackup(obj)` restituisce `{ ok, errors[], count, from, to }`:
    - rifiuta un'app diversa o uno `schema` maggiore di quello supportato;
    - controlla tipo e range di ogni voce: importo > 0, categoria valida, date valide, `id` stringa;
  - `mergeExpenses(current, incoming)` unisce per `id`; se un `id` esiste già vince la voce con `updated_at` più recente.
- [ ] **`tests/backup.test.mjs`:** andata e ritorno identici, merge senza doppioni, file di un'altra app rifiutato, schema futuro rifiutato, voce corrotta segnalata.
- [ ] **SheetJS** copiato in `public/vendor/xlsx.mini.min.js` (scaricato con npm o dal sito ufficiale, versione annotata in `docs/STATO.md`). Si carica **solo quando serve**, con `import()` dinamico o un tag script aggiunto al momento, rispettando la CSP.
- [ ] **Export Excel:** un foglio per anno (Data, Tipo, Categoria, Descrizione, Importo, con importi numerici) e un foglio "Riepilogo" con mese × categoria. Nome file `spiccioli-AAAA-MM-GG.xlsx`.
- [ ] **Condivisione:**
  - se `navigator.canShare({ files })` è disponibile, usa `navigator.share` (menu Condividi di Android → Drive, Gmail…);
  - altrimenti scarica il file con un link `download`.
- [ ] **Schermata Impostazioni** (icona ⚙), con:
  - "Fai backup (JSON)" e "Esporta Excel";
  - "Ripristina da file": scelta del file → anteprima "312 voci, dal … al …" → **Unisci** oppure **Sostituisci tutto** (doppia conferma);
  - data dell'ultimo backup.
- [ ] **Promemoria:** se l'ultimo backup ha più di 7 giorni e ci sono voci create dopo, compare il banner "Ultimo backup N giorni fa – Fai backup". Si chiude per 24 ore con ✕.
- [ ] Il comando `backup` scritto nella barra apre la sezione backup.
- [ ] `lastBackupAt` va salvato in `settings` dopo un export JSON riuscito.

## Fatto quando…

- [ ] Su localhost:
  - aggiungo voci;
  - faccio il backup JSON;
  - svuoto il database (DevTools → Application → IndexedDB → Delete);
  - ripristino il file e i dati tornano identici.
- [ ] Ripristinando due volte lo stesso file con **Unisci** non nascono doppioni.
- [ ] Il file Excel si apre correttamente, con importi numerici e non testo.
- [ ] Tutti i test passano.
- [ ] `docs/STATO.md` aggiornato e commit fatti.
