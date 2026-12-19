# Stato del progetto

**Fase attuale:** tutte le fasi del piano sono completate.

| Fase | Stato | Completata il |
|---|---|---|
| 1 Fondamenta | ✅ fatta | 19/12/2026 |
| 2 App base | ✅ fatta | 19/12/2026 |
| 3 Backup | ✅ fatta | 19/12/2026 |
| 4 PWA online | ✅ fatta | 19/12/2026 |
| 5 Comfort | ✅ fatta | 19/12/2026 |
| 6 Budget e ricorrenti | ✅ fatta | 19/12/2026 |

Legenda: ⬜ da fare · 🟡 in corso · ✅ fatta

## Compiti della fase in corso

Fase 6 – Budget, ricorrenti e confronto:

- [x] Budget per categoria, con barre e avviso
- [x] Voci ricorrenti
- [x] Confronto col mese prima
- [x] Budget e ricorrenti nel backup e nel ripristino
- [x] Test di soglie, ricorrenti e confronto a gennaio

Verifiche (19/12/2026), con Edge headless e data di sistema simulata: barra arancione e avviso oltre l’80%; 3 voci dopo 3 mesi e nessuna in più ricaricando; confronto corretto a gennaio; backup, cancellazione e ripristino con dati identici; 118 test su 118.

Fase 5 – Comfort:

- [x] Grafico ad anello con legenda, percentuali e filtro
- [x] Modifica di una voce
- [x] Categorie imparate, con l’elenco nelle Impostazioni
- [x] Ricerca in tutti i mesi, anche dall’icona 🔍
- [x] Comandi completi ed esempi toccabili in `aiuto`
- [x] Suggerimenti nella barra
- [x] Test di `learned`, ricerca e completamento

Verifiche (19/12/2026), con Edge headless in formato telefono: categoria corretta e ricordata, `cerca amazon` su più mesi con totale, grafico che filtra, 108 test su 108.

Fase 4 – PWA installabile e online:

- [x] Icone, con lo script `scripts/icone.mjs`
- [x] `manifest.webmanifest`
- [x] `sw.js`
- [x] Registrazione e banner di aggiornamento
- [x] Memoria persistente mostrata nelle Impostazioni
- [x] `.github/workflows/deploy.yml`
- [x] README: installazione e prova via USB
- [x] Controllo dei percorsi

Verifiche (19/12/2026):

- [x] Installabile e manifest senza errori (controllo di Chromium in Edge headless; Lighthouse non ha più la sezione PWA)
- [x] Offline, con il server spento: l’app si apre, salva una spesa ed esporta in Excel
- [x] Aggiornamento: banner, "Aggiorna", nuova versione e dati conservati
- [x] 100 test su 100
- [x] Pubblicata su https://stemomi.github.io/gestioneSpese/ : Action verde, app installabile e funzionante senza rete
- [x] Telefono: app installata; prove confermate dall’utente

## Decisioni

_(Scelte prese durante lo sviluppo non coperte dal piano, con data e motivo.)_

19/12/2026 – Fase 1:

- **Comando dei test:** `node --test "tests/*.test.mjs"` al posto di `node --test tests/`, che con Node 22 e 24 fallisce (`Cannot find module`).
- **`.gitattributes`** con `* text=auto eol=lf`, perché si sviluppa su Windows con `core.autocrlf=true`.
- **Importo:** si accettano anche `€ 12`, `12 €`, `+ 12`, `12 euro` / `12 eur` e la punteggiatura finale della dettatura. Oltre 1 miliardo è un errore.
- **Date:** vale la prima data valida. Il formato con il trattino richiede l'anno a 4 cifre. Si accetta anche `l'altro ieri`.
- **`#tag`:** vale solo se l'abbreviazione indica una sola categoria (`#sp` sì, `#s` no); altrimenti resta nella descrizione.
- **Categoria:** precedenza `#tag`, poi categoria imparata, poi parole chiave. Vince la prima parola riconosciuta e, per quella, la chiave più lunga.
- **Entrate:** una voce in categoria `Entrate` ha sempre `kind: "income"`, anche senza `+`.
- **Comandi:** `tutto` è `{ command: 'filter', category: null }`; `oggi` / `ieri` sono `{ command: 'day', offset: 0 | -1 }`.
- **Categorie:** si modificano solo nel codice (`CATEGORIES` e `KEYWORDS` in `parser.js`), non dall’app sul telefono.

19/12/2026 – Fase 2:

- **Categorie e barre:** contano solo le spese. Un’entrata in un’altra categoria (`+20 pizza`) entra in "Entrate" e compare filtrando quella categoria.
- **Totali in alto:** sono sempre quelli del mese; il totale delle voci filtrate è nella riga del filtro.
- **Dopo un salvataggio** l’app mostra il mese della nuova voce e toglie i filtri.
- **Importi:** separatore delle migliaia sempre presente (`1.500,00 €`).
- **Scelta categoria nell’anteprima:** menu nativo (`<select>`).
- **Eliminazione:** conferma con un secondo tocco sul pulsante, nel pannello.
- **Memoria persistente:** richiesta già all’avvio; lo stato si vedrà nelle Impostazioni (Fase 3).

19/12/2026 – Fase 3:

- **Condivisione del backup:** il menu Condividi di Chrome non accetta `.json`, quindi si condivide una copia identica chiamata `spese-backup-AAAA-MM-GG.json.txt`. Il download resta `.json` e il ripristino accetta entrambi.
- **Excel:** neanche `.xlsx` è condivisibile, quindi di fatto viene scaricato.
- **Data dell’ultimo backup:** si aggiorna dopo una condivisione o un download; non se la condivisione è annullata. Con il download non si può sapere se il file viene conservato.
- **File con errori:** se anche una sola voce non è valida, si rifiuta tutto il file.
- **Impostazioni nel backup:** tutte, tranne `reminderHiddenUntil` (vale solo per questo telefono). Al ripristino, con **Unisci** vincono quelle presenti.
- **Promemoria senza nessun backup:** compare quando la voce più vecchia è stata inserita da più di 7 giorni.
- **Codice:** la schermata Impostazioni è in `public/settings.js`, per lasciare `backup.js` senza DOM. La versione dell’app nelle Impostazioni arriverà con il service worker (Fase 4).

19/12/2026 – Fase 4:

- **Versione:** un numero solo, in `sw.js`; le Impostazioni lo chiedono al service worker.
- **`npm run versione`:** aggiorna elenco dei file, impronta e versione. Un test fallisce se ci si dimentica, così non si pubblica un aggiornamento che il telefono non vedrebbe.
- **Primo avvio:** il service worker prende subito il controllo (`clients.claim`), senza banner né ricarica.

19/12/2026 – Fase 5:

- **Si impara** dalla modifica di una voce e anche dalla categoria cambiata nell’anteprima. Senza descrizione non si impara; annullare la voce non toglie la regola (si elimina dalle Impostazioni).
- **Tipo nella modifica:** c’è un campo Spesa / Entrata; scegliendo la categoria `Entrate` diventa Entrata.
- **Grafico:** spicchi in ordine fisso di categoria, legenda ordinata per importo con percentuali e cifre; colori verificati per tema chiaro e scuro, "Altro" in grigio.
- **Ricerca:** solo nelle descrizioni, in una vista che sostituisce totali e grafico.

19/12/2026 – dopo la Fase 6:

- **Nota facoltativa** sulle voci (richiesta dall’utente): campo `note`, massimo 500 caratteri, cercato anche da `cerca`. Il backup passa a `schema: 2`; i file di schema 1 si importano ancora.

- **Prezzo nell’anteprima:** l’importo si può correggere prima di inviare; se la frase non ha numeri (`caffè`), si scrive lì. Riscrivendo la frase vale di nuovo il suo numero.

19/12/2026 – Fase 6:

- **Ricorrente nuova o riattivata:** non crea le date già passate. Se il giorno è oggi, la voce si crea subito.
- **Doppioni:** ogni voce generata ha id `<ricorrente>:<mese>`. Eliminata a mano, non si ricrea.
- **`annulla`** salta le voci ricorrenti: elimina l’ultima scritta a mano.
- **Modificare una ricorrente:** si elimina e si aggiunge di nuovo (c’è Pausa / Riattiva).
- **Backup:** `schema` resta 1, perché `recurring_id` e le nuove impostazioni sono aggiunte facoltative. Un file con budget o ricorrenti non validi viene rifiutato. Con **Unisci** restano le ricorrenti di entrambi.
- **Confronto:** con il mese precedente intero; non compare se uno dei due mesi non ha spese. Le frecce sono solo sulle categorie in elenco.

## Problemi aperti

_(Bug noti, cose rimandate, domande per l'utente.)_

- **Indirizzo condiviso:** i dati sono legati a `stemomi.github.io`. Un altro sito pubblicato sotto lo stesso dominio potrebbe leggerli: lì vanno messe solo cose tue e fidate.
