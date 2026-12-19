# Fase 4 – PWA installabile e online

**Obiettivo:** l'app si installa sul telefono Android, funziona in modalità aereo, si aggiorna da sola a ogni push e viene pubblicata su GitHub Pages.

Riferimenti: `docs/PIANO.md` sezioni 9, 10, 11, 12.

## Compiti

- [ ] **Icone:** in `public/icons/` crea `icon-192.png`, `icon-512.png`, `maskable-512.png` (soggetto entro il 80% centrale) e `favicon.svg`. Il disegno è semplice e originale: una moneta stilizzata con una "S". Generale con uno script in `scripts/` e committa sia lo script sia i PNG.
- [ ] **`manifest.webmanifest`:**
  - `name: "Spiccioli"`, `short_name: "Spiccioli"`, `lang: "it"`;
  - `start_url: "./"`, `scope: "./"`, `display: "standalone"`;
  - `theme_color`, `background_color` e le icone;
  - in `index.html`: `<link rel="manifest" href="./manifest.webmanifest">`.
- [ ] **`sw.js`:**
  - nome cache con la versione (`spiccioli-v1`, da cambiare a ogni rilascio, insieme alla versione mostrata nelle Impostazioni);
  - `install` pre-carica tutti i file dell'app, SheetJS compreso;
  - `activate` cancella le cache vecchie;
  - `fetch` risponde prima dalla cache e poi dalla rete, solo per le richieste dello stesso sito.
- [ ] **Registrazione e aggiornamenti in `app.js`:**
  - `navigator.serviceWorker.register("./sw.js")`;
  - quando c'è un worker nuovo in attesa compare il banner "Nuova versione disponibile – Aggiorna";
  - il tocco invia `postMessage("SKIP_WAITING")` e, al `controllerchange`, ricarica la pagina;
  - mai ricaricare mentre la barra di inserimento contiene testo.
- [ ] **Memoria persistente:** al primo avvio chiama `navigator.storage.persist()` e mostra l'esito nelle Impostazioni ("Dati protetti dalla pulizia automatica: sì/no").
- [ ] **`.github/workflows/deploy.yml`:**
  - trigger `push` su `main` più `workflow_dispatch`;
  - job `test`: `actions/checkout`, `actions/setup-node` (Node 22), `npm test`;
  - job `deploy` (`needs: test`): permessi `pages: write` e `id-token: write`, `actions/configure-pages`, `actions/upload-pages-artifact` con `path: public`, `actions/deploy-pages`;
  - `concurrency` per non sovrapporre i deploy.
- [ ] **README:** sezione "Installare sul telefono" e sezione "Provare sul telefono via USB" (`chrome://inspect` → Port forwarding 8080).
- [ ] **Controllo dei percorsi:** nessun percorso deve iniziare con `/`. Cercalo con grep e correggi.

## Cosa fa l'utente (a mano)

1. Crea su GitHub il repo **pubblico** `gestioneSpese`, se non esiste già, e fa il push.
2. Nel repo va su **Settings → Pages → Source: GitHub Actions**.
3. Al termine dell'Action apre `https://<utente>.github.io/gestioneSpese/` da Chrome sul telefono → menu ⋮ → **Installa app**.

## Fatto quando…

- [ ] **Lighthouse** (DevTools) su localhost: la PWA risulta installabile e non ci sono errori nel manifest.
- [ ] **Offline:** DevTools → Network → Offline, ricarico e l'app funziona; aggiungo una spesa e viene salvata.
- [ ] **Aggiornamenti:** cambio la versione, ricarico e compare il banner; dopo "Aggiorna" vedo la nuova versione.
- [ ] **Deploy:** l'Action è verde e il sito risponde su GitHub Pages.
- [ ] **Telefono:** l'app è installata, si apre a schermo intero e funziona in modalità aereo.
- [ ] `docs/STATO.md` aggiornato e commit fatti. Il push lo fa l'utente, o si fa su sua richiesta.
