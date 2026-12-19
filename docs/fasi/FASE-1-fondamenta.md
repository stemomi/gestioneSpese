# Fase 1 – Fondamenta

**Obiettivo:** il progetto si avvia con Docker, i test girano e il **parser delle frasi** è completo e testato. In questa fase non c'è ancora l'interfaccia vera.

Riferimenti: `docs/PIANO.md` sezioni 3, 4, 6, 11, 14.

## Compiti

- [ ] **Struttura del repo** come in `docs/PIANO.md` §4, con:
  - `package.json`: `"type": "module"`, script `"test": "node --test tests/"`, nessuna dipendenza;
  - `.gitignore`: `node_modules/`, `.DS_Store`, `*.xlsx`, `spese-backup-*`, `backup/`;
  - `.editorconfig`: 2 spazi, UTF-8, LF.
- [ ] **`docker-compose.yml`** con due servizi:
  - `web`: `nginx:alpine`, porta `8080:80`, volume `./public:/usr/share/nginx/html/gestioneSpese:ro`, più `nginx.conf`;
  - `test`: `node:22-alpine`, `working_dir: /app`, volume `.:/app`, comando `node --test tests/`.
- [ ] **`nginx.conf`:**
  - serve `/gestioneSpese/` e reindirizza `/` → `/gestioneSpese/`;
  - header `Cache-Control: no-store`, per vedere subito le modifiche;
  - MIME `application/manifest+json` per `.webmanifest`.
- [ ] **`public/index.html` provvisorio:**
  - titolo "Spiccioli", `<meta charset>`, viewport;
  - CSP in `<meta>` come in PIANO §10;
  - carica `./app.js` come modulo;
  - `app.js` per ora mostra solo "Spiccioli – in costruzione".
- [ ] **`public/parser.js`:** implementa `parseEntry(text, today)` e `parseCommand(text)` come in PIANO §6.
  - esporta `CATEGORIES`, `KEYWORDS`, `parseEntry`, `parseCommand`, `isoDate`;
  - `parseEntry` restituisce `{ amount, kind, category, description, spent_on }` oppure `{ error }`;
  - `parseCommand` restituisce `{ command, ... }` oppure `null`; i comandi sono undo, help, month (offset), day, filter (category), search (query), backup;
  - `today` si passa come parametro, così i test sono deterministici;
  - accetta un terzo parametro facoltativo `learned` (mappa descrizione → categoria), che servirà nella Fase 5.
- [ ] **`tests/parser.test.mjs`:** almeno 30 casi, tra cui:
  - importi: `12`, `12.5`, `12,50`, `1.500`, `1.234,56`, `€12`, `12€`, `+1500`, `0` (errore), testo senza numeri (errore);
  - date: `oggi`, `ieri`, `altroieri`, `15/12`, `15/12/25`, `15-12-2025`, `31/02` (non è una data, resta nella descrizione), `28/12` scritto il 05/01 → anno precedente;
  - categorie: `pizzeria` → Ristoranti, `caffè` → Ristoranti, `#sva` → Svago, `bar` → Ristoranti ma `barbiere` → non Ristoranti, nessuna parola chiave → Altro, `+50 rimborso` → Entrate;
  - comandi: `annulla`, `/annulla`, `mese scorso`, `ristoranti`, `quanto ho speso in svago`, `cerca amazon`, e il fatto che `12 pizza` non sia un comando.
- [ ] **`README.md`:** cos'è l'app, come avviarla con Docker, come eseguire i test, link a `docs/PIANO.md`.

## Fatto quando…

- [ ] `docker compose up web` → `http://localhost:8080/gestioneSpese/` mostra la pagina provvisoria, senza errori in console (CSP compresa).
- [ ] `docker compose run --rm test` → tutti i test passano.
- [ ] `docs/STATO.md` aggiornato e commit fatti.
