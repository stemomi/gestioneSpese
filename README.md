# Spiccioli

PWA personale per Android per registrare spese ed entrate scrivendo frasi brevi:

- `12.50 pizza` → spesa di 12,50 € in *Ristoranti*, oggi
- `ieri 60 benzina` → spesa in *Trasporti*, ieri
- `+1500 stipendio` → entrata

I dati restano **solo sul telefono** (IndexedDB): niente server, login, API esterne o IA.

Il progetto è in costruzione: per lo stato vedi [docs/STATO.md](docs/STATO.md).

## Cosa si può fare ora

Inserire voci, vedere il mese con totali e grafico, filtrare, cercare, modificare, annullare ed eliminare. L’app ricorda le categorie che correggi, controlla i budget mensili, crea le voci ricorrenti e confronta il mese con quello prima. Scrivi `aiuto` nella barra per gli esempi. Da ⚙ si fanno il backup, il ripristino e l’esportazione in Excel. L’app si può installare sul telefono e funziona offline.

## Avvio con Docker

```bash
docker compose up web
```

Poi apri <http://localhost:8080/gestioneSpese/>.

## Test

```bash
docker compose run --rm test
# oppure, se Node è installato sul PC:
npm test
```

## Modificare l'app

Dopo aver cambiato un file in `public/`:

```bash
npm run versione   # aggiorna la versione in sw.js
npm test
```

Senza una nuova versione il telefono continua a usare i file che ha in cache, e il test fallisce.

In locale il service worker serve i file dalla cache: per vedere subito le modifiche, in Chrome vai su
F12 → Application → Service workers e attiva **Bypass for network**.

Le icone si ridisegnano con `node scripts/icone.mjs`.

## Pubblicare

Ogni push su `main` esegue i test e pubblica `public/` su GitHub Pages.
La prima volta: nel repo, **Settings → Pages → Source: GitHub Actions**.

## Installare sul telefono

1. Apri <https://stemomi.github.io/gestioneSpese/> con Chrome (le maiuscole contano).
2. Menu ⋮ → **Installa app** (o **Aggiungi a schermata Home** → **Installa**).

L'app funziona anche in modalità aereo. Quando c'è una versione nuova compare il banner **Aggiorna**.

I dati sono legati a quell'indirizzo: prima di cambiare hosting o nome del repo, fai un backup.

## Provare sul telefono via USB

1. Sul telefono attiva le opzioni sviluppatore e il **debug USB**, poi collegalo al PC.
2. Sul PC avvia `docker compose up web` e apri `chrome://inspect` in Chrome.
3. **Port forwarding** → `8080` → `localhost:8080`, e attivalo.
4. Sul telefono apri <http://localhost:8080/gestioneSpese/>.

## Documentazione

Il piano del progetto è in [docs/PIANO.md](docs/PIANO.md).
