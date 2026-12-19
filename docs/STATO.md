# Stato del progetto

**Fase attuale:** 3 – completata. La Fase 4 parte solo su richiesta.

| Fase | Stato | Completata il |
|---|---|---|
| 1 Fondamenta | ✅ fatta | 19/12/2026 |
| 2 App base | ✅ fatta | 19/12/2026 |
| 3 Backup | ✅ fatta | 19/12/2026 |
| 4 PWA online | ⬜ da fare | |
| 5 Comfort | ⬜ da fare | |
| 6 Budget e ricorrenti | ⬜ da fare | |

Legenda: ⬜ da fare · 🟡 in corso · ✅ fatta

## Compiti della fase in corso

Fase 3 – Backup e ripristino:

- [x] `public/backup.js`
- [x] `tests/backup.test.mjs`
- [x] SheetJS **0.20.3** (`xlsx.mini.min.js`, da cdn.sheetjs.com, licenza in `public/vendor/xlsx.LICENSE`)
- [x] Export Excel
- [x] Condivisione o download
- [x] Schermata Impostazioni
- [x] Promemoria del backup
- [x] Comando `backup`
- [x] `lastBackupAt` salvato dopo il backup

Verifiche (19/12/2026), con Edge headless in formato telefono:

- [x] Backup, database cancellato, ripristino: dati identici
- [x] Due ripristini con **Unisci**: nessun doppione
- [x] Il file Excel si apre in Excel, con importi e date numerici
- [x] 96 test su 96
- [ ] Menu Condividi di Android: solo simulato, da provare sul telefono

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

## Problemi aperti

_(Bug noti, cose rimandate, domande per l'utente.)_

- **Ramo Git (per la Fase 4):** il ramo locale è `master`, ma il deploy descritto nel piano parte dai push su `main`. Va rinominato prima di pubblicare.
- **`start_url` (per la Fase 4):** `PIANO.md` §9 dice `"/"`, ma `PIANO.md` §2 dice `"./"`. Va usato `"./"`.
