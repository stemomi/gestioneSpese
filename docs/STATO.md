# Stato del progetto

**Fase attuale:** 1 – completata. La Fase 2 parte solo su richiesta.

| Fase | Stato | Completata il |
|---|---|---|
| 1 Fondamenta | ✅ fatta | 19/12/2026 |
| 2 App base | ⬜ da fare | |
| 3 Backup | ⬜ da fare | |
| 4 PWA online | ⬜ da fare | |
| 5 Comfort | ⬜ da fare | |
| 6 Budget e ricorrenti | ⬜ da fare | |

Legenda: ⬜ da fare · 🟡 in corso · ✅ fatta

## Compiti della fase in corso

Fase 1 – Fondamenta:

- [x] Struttura del repo: `package.json`, `.gitignore`, `.editorconfig` (più `.gitattributes`)
- [x] `docker-compose.yml` con i servizi `web` e `test`
- [x] `nginx.conf`
- [x] `public/index.html` e `app.js` provvisori
- [x] `public/parser.js`
- [x] `tests/parser.test.mjs`
- [x] `README.md`

Verifiche (19/12/2026):

- [x] `http://localhost:8080/gestioneSpese/` mostra la pagina provvisoria, senza errori in console (controllato con un browser headless)
- [x] 75 test su 75 passano, sia con `npm test` (Node 24) sia con `docker compose run --rm test` (Node 22)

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

## Problemi aperti

_(Bug noti, cose rimandate, domande per l'utente.)_

- **Ramo Git (per la Fase 4):** il ramo locale è `master`, ma il deploy descritto nel piano parte dai push su `main`. Va rinominato prima di pubblicare.
- **`start_url` (per la Fase 4):** `PIANO.md` §9 dice `"/"`, ma `PIANO.md` §2 dice `"./"`. Va usato `"./"`.
