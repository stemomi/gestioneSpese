# Spiccioli – Piano di progetto (PWA solo telefono)

> Piano generale. Le istruzioni per le singole fasi sono in `docs/fasi/`.

## 1. Obiettivo e vincoli

Una **PWA personale per Android** per registrare spese ed entrate scrivendo frasi brevi, come in una chat:

- `12.50 pizza` → spesa di 12,50 € in *Ristoranti*, oggi
- `ieri 60 benzina` → spesa in *Trasporti*, ieri
- `+1500 stipendio` → entrata
- `annulla`, `mese`, `ristoranti`… → comandi

**Vincoli:**

- **I dati restano solo sul telefono** (IndexedDB): niente server, niente database online, niente login.
- **Niente IA e niente token**: il riconoscimento delle frasi usa solo regole scritte nel codice.
- **Niente API esterne e niente script da CDN**: ogni file è servito dal sito stesso.
- **Funziona sempre offline.**
- **Il PC serve solo per sviluppare.**
  - Docker per provare l'app in locale.
  - Git (GitHub) per il codice, in un **repo pubblico**: contiene solo codice, nessun dato.
  - **GitHub Pages** solo per **pubblicare i file dell'app** in HTTPS, senza dati.
- **Backup** in file che io salvo dove voglio (Drive, email…), con ripristino.

## 2. Architettura

```
PC (sviluppo)                          Telefono (uso)
VS Code                                PWA installata da Chrome
Docker → http://localhost:8080         ├─ app (HTML/CSS/JS) in cache dal service worker
   │ git push                          ├─ dati in IndexedDB (solo qui)
   ▼                                   └─ Backup/Ripristino → file JSON/Excel
GitHub ──► GitHub Actions ──► GitHub Pages (solo file statici) ──► aggiornamenti dell'app
          https://<utente>.github.io/gestioneSpese/
```

GitHub Pages non riceve mai dati: distribuisce solo il codice dell'app.

**Attenzione: l'app sta in una sottocartella (`/gestioneSpese/`).** Tutti i percorsi devono essere **relativi**:

Il percorso distingue maiuscole e minuscole: `/gestioneSpese/` funziona, `/gestionespese/` no.

- `start_url: "./"` e `scope: "./"` nel manifest;
- `navigator.serviceWorker.register("./sw.js")`;
- link e file scritti come `./app.js`, mai come `/app.js`.

**I dati sono legati all'indirizzo dell'app.** Se un giorno cambi hosting o nome del repo, la nuova app parte vuota: prima fai un backup e poi lo ripristini.

## 3. Stack

| Parte | Scelta |
|---|---|
| UI | HTML + CSS + JavaScript (moduli ES), **senza build** |
| Dati | IndexedDB con un piccolo wrapper scritto a mano (`db.js`), senza dipendenze |
| Excel | SheetJS (community, licenza Apache-2.0) **copiato in `public/vendor/`**, non da CDN |
| Grafici | barre e anello in CSS/SVG fatti a mano |
| Test | `node --test` (parser, logica dei riepiloghi, formato del backup) |
| Sviluppo | Docker: `nginx:alpine` per servire `public/`, container `node:22-alpine` per i test |
| Deploy | GitHub Pages tramite GitHub Actions (pubblica la cartella `public/`): nessun server, nessuna variabile d'ambiente |

## 4. Struttura del repo

```
gestioneSpese/
├─ public/
│  ├─ index.html
│  ├─ styles.css
│  ├─ app.js            # UI e stato
│  ├─ parser.js         # parseEntry() + parseCommand(), puro e testabile
│  ├─ db.js             # wrapper IndexedDB (versioni dello schema e migrazioni)
│  ├─ stats.js          # totali, per categoria, confronto col mese prima (puro)
│  ├─ backup.js         # export/import JSON, export Excel, condivisione
│  ├─ sw.js             # service worker
│  ├─ manifest.webmanifest
│  ├─ vendor/xlsx.mini.min.js
│  └─ icons/            # 192, 512, maskable
├─ tests/               # parser.test.mjs, stats.test.mjs, backup.test.mjs
├─ .github/workflows/
│  └─ deploy.yml        # test + pubblicazione su GitHub Pages a ogni push su main
├─ docker-compose.yml   # web (nginx) + test (node)
├─ nginx.conf           # niente cache in sviluppo, MIME corretto per .webmanifest;
│                       # serve l'app anche su /gestioneSpese/ come online
├─ package.json         # solo per gli script di test
├─ .gitignore
└─ README.md
```

## 5. Dati (IndexedDB)

Database `spiccioli`, versione 1.

- **Store `expenses`:** `keyPath: "id"`, con indici `spent_on`, `category` e `created_at`.
  ```js
  {
    id: "uuid",                // crypto.randomUUID()
    amount: 12.5,              // numero positivo, max 2 decimali
    kind: "expense" | "income",
    category: "Ristoranti",
    description: "pizza",
    spent_on: "2026-12-19",    // YYYY-MM-DD
    created_at: "ISO", updated_at: "ISO"
  }
  ```
- **Store `settings`:** coppie chiave-valore (`lastBackupAt`, `budgets`, `learned` (categorie imparate), `recurring`…).
- **Migrazioni:** si fanno in `onupgradeneeded` in base alla versione, **senza mai cancellare dati**.
- **All'avvio** si chiama `navigator.storage.persist()`, che chiede a Chrome di non cancellare mai i dati. Il risultato si mostra nelle Impostazioni.

## 6. Il "bot" nella barra di inserimento (senza IA)

In basso c'è una barra stile chat. Il testo passa prima da `parseCommand()` e, se non è un comando, da `parseEntry()`. Sopra la barra un'**anteprima dal vivo** mostra `12,50 € · Ristoranti · oggi`, e toccando la categoria la si può cambiare prima di inviare.

**Regole di `parseEntry`:**

- **Importo:** il primo numero valido.
  - Formati: `12`, `12.5`, `12,50`, `1.500`, `1.234,56`, `€12`, `12€`.
  - Il `+` iniziale indica un'entrata.
- **Data:**
  - parole: `oggi`, `ieri`, `altroieri`;
  - formati: `dd/mm`, `dd/mm/yy`, `dd-mm-yyyy`;
  - un `dd/mm` senza anno che cade nel futuro vale per l'anno scorso.
- **Categoria:**
  - `#tag` esplicito, anche abbreviato (`#sva` → Svago);
  - altrimenti una parola chiave. Le parole di 4+ lettere valgono anche come inizio di parola (`pizzeria` → `pizza`) e gli accenti non contano;
  - se non trova niente: `Altro`, oppure `Entrate` con il `+`.
- **Descrizione:** il resto del testo, massimo 200 caratteri.

**Categorie:** Spesa, Ristoranti, Trasporti, Casa, Salute, Svago, Shopping, Entrate, Altro.

**Parole chiave:**

- Stanno nell'oggetto `KEYWORDS`. Esempi: `conad, esselunga, lidl, migros` → Spesa; `benzina, treno, sbb, autostrada` → Trasporti; `pizza, bar, ristorante, sushi` → Ristoranti.
- **L'app impara:** se correggo la categoria di una descrizione, quella descrizione viene salvata in `settings.learned` e dalla volta dopo va da sola nella categoria giusta.

**Comandi:**

| Scrivo | Succede |
|---|---|
| `annulla` / `cancella ultima` | elimina l'ultima voce inserita, con il messaggio "Annullato: 12,50 € pizza" |
| `mese` / `totale` / `quanto ho speso` | riepilogo del mese corrente |
| `mese scorso` | va al mese precedente |
| `oggi` / `ieri` | filtra per giorno |
| `ristoranti` / `spese trasporti` / `quanto ho speso in svago` | filtra per categoria |
| `cerca amazon` | cerca nelle descrizioni di tutti i mesi |
| `tutto` | toglie i filtri |
| `backup` | apre il backup |
| `aiuto` | lista dei comandi |

Dopo ogni azione compare una risposta breve, per esempio "Salvato: 12,50 € · Ristoranti", con il pulsante **Annulla** attivo per 5 secondi. Per dettare si usa il microfono della tastiera Android, senza servizi aggiuntivi.

## 7. Interfaccia (mobile-first)

- **In alto:** il mese con le frecce ‹ ›.
- **Tre numeri:** Spese, Entrate, Saldo, più la variazione rispetto al mese prima.
- **Grafico per categoria** (anello o barre): toccandolo si filtra.
- **Lista delle voci** raggruppate per giorno (Oggi, Ieri, 17 dic…). Toccando una voce si apre un pannello per modificarla o eliminarla.
- **Barra di inserimento** fissa in basso.
- **Impostazioni** (⚙):
  - backup e ripristino;
  - stato della memoria persistente;
  - budget (Fase 6);
  - voci ricorrenti (Fase 6);
  - versione dell'app.
- **Stile:**
  - tema chiaro e scuro automatico;
  - importi formattati con `Intl.NumberFormat('it-IT', {style:'currency', currency:'EUR'})`;
  - spazi sicuri con `env(safe-area-inset-*)`.

## 8. Backup e ripristino (molto importante: i dati esistono solo sul telefono)

- **Backup completo (JSON):**
  - nome file `spese-backup-AAAA-MM-GG.json`;
  - contiene `{ app: "spiccioli", schema: 2, exported_at, expenses: [...], settings: {...} }`.
- **Excel (.xlsx):** solo per consultare i dati. Ha un foglio per anno e un foglio "Riepilogo" con i totali per mese e categoria.
- **Condivisione:**
  - con `navigator.share({ files: [...] })` si apre il menu Condividi di Android, da cui scelgo Google Drive, Gmail o altro;
  - se non è supportato, il file si scarica normalmente.
- **Promemoria:** se `lastBackupAt` ha più di 7 giorni e ci sono voci nuove, compare il banner "Ultimo backup 9 giorni fa – Fai backup".
- **Ripristino:**
  1. scelgo un file JSON;
  2. l'app controlla `app` e `schema`;
  3. mostra un'anteprima, per esempio "312 voci, dal 01/01/2026 al 19/12/2026";
  4. propone due modalità: **Unisci** (gli `id` già presenti non vengono duplicati) o **Sostituisci tutto** (chiede una conferma esplicita).
- **Test obbligatorio:** backup → svuotare il DB → ripristino → dati identici.

## 9. PWA, offline e aggiornamenti

- **`manifest.webmanifest`:**
  - `display: "standalone"`, `start_url: "./"`, `lang: "it"`, `theme_color`;
  - icone 192, 512 e maskable.
- **Service worker:**
  - pre-carica tutti i file dell'app con una cache che ha la versione nel nome (`spese-v1`, `spese-v2`…);
  - all'`activate` cancella le cache vecchie.
- **Aggiornamenti:**
  - quando c'è una nuova versione compare il banner "Nuova versione disponibile – Aggiorna", che fa `skipWaiting` e ricarica;
  - nessun aggiornamento forzato a metà di un inserimento.
- **Installazione:** Chrome su Android → menu ⋮ → "Installa app".

## 10. Sicurezza

- I dati non lasciano mai il telefono, salvo i backup che faccio io.
- **GitHub Pages non permette header personalizzati,** quindi la protezione va messa con tag `<meta>` in `index.html`:
  - `<meta http-equiv="Content-Security-Policy" content="default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; connect-src 'self'">`;
  - `<meta name="referrer" content="no-referrer">`.
  - `frame-ancestors` e `X-Frame-Options` non funzionano via `<meta>`. Per un'app senza login e con i dati nel telefono è un rischio accettabile.
- **Nessuno script inline:** tutto il JavaScript sta in file `.js`, così la CSP resta stretta.
- **Contro l'XSS:** i testi scritti da me si mostrano sempre con `textContent`, mai con `innerHTML`.
- **Validazione del backup prima di importarlo:**
  - tipi e range corretti;
  - categorie dalla lista;
  - date valide;
  - dimensione massima del file 20 MB.
- **Blocco app (opzionale, dopo la Fase 6):** il telefono è già protetto dal suo blocco schermo, quindi non serve un login.

## 11. Sviluppo in locale con Docker

- **`docker compose up web`:** nginx serve `public/` su `http://localhost:8080/gestioneSpese/` (stessa sottocartella di GitHub Pages), con la cache disattivata per vedere subito le modifiche.
- **`docker compose run --rm test`:** esegue `node --test`.
- **Prova sul PC:** Chrome → DevTools → modalità dispositivo mobile, per controllare installazione, offline e IndexedDB.
- **Prova sul telefono vero, prima del deploy:**
  1. collega il telefono via USB con il debug USB attivo;
  2. apri `chrome://inspect` → **Port forwarding** `8080 → localhost:8080`;
  3. sul telefono apri `http://localhost:8080/gestioneSpese/`. Essendo "localhost" conta come sicuro, quindi service worker e installazione funzionano.

## 12. Deploy (Git + GitHub Pages)

1. Crea su GitHub un repo **pubblico** chiamato `gestioneSpese` e fai il push.
2. Nel repo vai su **Settings → Pages → Source: GitHub Actions**.
3. Il file `.github/workflows/deploy.yml`, a ogni push su `main`:
   1. esegue `node --test`; se i test falliscono, non pubblica;
   2. carica la cartella `public/` con `actions/upload-pages-artifact`;
   3. pubblica con `actions/deploy-pages`.
4. L'app è online su `https://<utente>.github.io/gestioneSpese/`. A ogni nuova versione la PWA sul telefono mostra "Nuova versione disponibile".
5. La prima volta: apri l'indirizzo da Chrome sul telefono → menu ⋮ → "Installa app".
6. **Regola di sicurezza del repo:** mai committare backup o file di dati. Nel `.gitignore` vanno `*.json` dentro `backup/`, i file `spese-backup-*` e `*.xlsx`.

## 13. Fasi di lavoro

Ogni fase ha il suo file in `docs/fasi/` con compiti, criteri di "fatto" e verifiche. Lo stato è in `docs/STATO.md`.

| Fase | File | Risultato |
|---|---|---|
| 1 | `FASE-1-fondamenta.md` | repo, Docker, test, parser completo |
| 2 | `FASE-2-app-base.md` | app usabile su localhost: inserisci, vedi, elimini, annulli |
| 3 | `FASE-3-backup.md` | backup JSON/Excel, condivisione, ripristino, promemoria |
| 4 | `FASE-4-pwa-online.md` | PWA installabile, offline, aggiornamenti, GitHub Pages |
| 5 | `FASE-5-comfort.md` | comandi completi, grafico, modifica, ricerca, categorie che si imparano |
| 6 | `FASE-6-budget-ricorrenti.md` | budget, voci ricorrenti, confronto col mese scorso |

Il backup (Fase 3) arriva **prima** della messa online (Fase 4): quando inizi a usare l'app sul telefono, puoi già salvare i dati.

## 14. Test minimi

- **Parser:**
  - gli esempi della sezione 6;
  - `1.500` = 1500, `12,5` = 12,50, `31/02` non valido, testo senza numeri → errore, `caffè` → Ristoranti;
  - i comandi non vengono scambiati per spese.
- **Stats:**
  - totali, saldo, somme per categoria, confronto mese su mese;
  - il cambio d'anno da dicembre a gennaio.
- **Backup:**
  - export e import producono gli stessi dati;
  - "Unisci" non crea doppioni;
  - un file di un'altra app o di uno schema futuro viene rifiutato con un messaggio chiaro.

## 15. Fuori dal progetto (per scelta)

- server, database online, login
- IA, bot Telegram, API esterne
- import di CSV della banca o collegamento alla banca
