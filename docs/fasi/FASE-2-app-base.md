# Fase 2 – App base

**Obiettivo:** su `localhost` l'app si usa davvero. Scrivo una spesa, la vedo nella lista del mese con i totali, la elimino o la annullo, e i dati restano dopo il ricaricamento.

Riferimenti: `docs/PIANO.md` sezioni 5, 6, 7.

## Compiti

- [ ] **`public/db.js`:** wrapper IndexedDB basato su Promise, senza librerie.
  - database `spiccioli`, versione 1;
  - store `expenses` (`keyPath: "id"`, indici `spent_on`, `category`, `created_at`) e store `settings` (chiave-valore);
  - funzioni: `addExpense`, `updateExpense`, `deleteExpense`, `getExpense`, `listByMonth("YYYY-MM")`, `lastCreated()`, `allExpenses()`, `getSetting`, `setSetting`;
  - `onupgradeneeded` gestisce le versioni con uno `switch` additivo, senza perdere dati.
- [ ] **`public/stats.js`** (puro): `monthSummary(expenses)` restituisce `{ spese, entrate, saldo, perCategoria: [{category, totale, percentuale}] }`, ordinato per totale. Più `groupByDay(expenses)`.
- [ ] **`tests/stats.test.mjs`:** totali, saldo negativo, categorie, mese vuoto, arrotondamenti a 2 decimali (es. 0.1 + 0.2).
- [ ] **UI in `index.html`, `styles.css`, `app.js`** (mobile-first, tema chiaro e scuro automatico):
  - intestazione con il mese e le frecce ‹ ›;
  - tre numeri: Spese, Entrate, Saldo;
  - lista per categoria con barre semplici in CSS, grafico vero in Fase 5;
  - lista delle voci raggruppate per giorno (Oggi, Ieri, poi `gio 17 dic`);
  - **barra di inserimento fissa in basso**, con `enterkeyhint="send"`;
  - **anteprima dal vivo** sopra la barra (`12,50 € · Ristoranti · oggi`) oppure il messaggio d'errore del parser;
  - toccando la categoria nell'anteprima si sceglie un'altra categoria prima di inviare;
  - all'invio: salva con `crypto.randomUUID()`, `created_at`, `updated_at`, svuota la barra e mostra un **toast** "Salvato: 12,50 € · Ristoranti" con il pulsante **Annulla** per 5 secondi;
  - toccando una voce: pannello in basso con i dettagli e il pulsante **Elimina** (con conferma);
  - comandi gestiti in questa fase: `annulla`, `mese`, `mese scorso`, `oggi`, `ieri`, filtro per categoria, `tutto`, `aiuto` (pannello con gli esempi). Gli altri comandi rispondono "Disponibile presto".
- [ ] **Sicurezza:** tutto il testo dell'utente si mostra con `textContent`.
- [ ] **Accessibilità minima:** etichette sui pulsanti, focus visibile, contrasto sufficiente, area di tocco di almeno 44px.

## Fatto quando…

- [ ] Da `http://localhost:8080/gestioneSpese/` (anche in modalità dispositivo mobile di Chrome):
  - aggiungo 5 spese e 1 entrata con frasi diverse;
  - totali e categorie sono corretti;
  - ricarico la pagina e i dati ci sono ancora;
  - `annulla` e il pulsante del toast eliminano l'ultima voce;
  - elimino una voce dal pannello;
  - le frecce cambiano mese;
  - scrivo `ristoranti` e la lista si filtra.
- [ ] Tutti i test passano e non ci sono errori in console.
- [ ] `docs/STATO.md` aggiornato e commit fatti.
