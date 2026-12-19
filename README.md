# Spiccioli

PWA personale per Android per registrare spese ed entrate scrivendo frasi brevi:

- `12.50 pizza` → spesa di 12,50 € in *Ristoranti*, oggi
- `ieri 60 benzina` → spesa in *Trasporti*, ieri
- `+1500 stipendio` → entrata

I dati restano **solo sul telefono** (IndexedDB): niente server, login, API esterne o IA.

Il progetto è in costruzione: per lo stato vedi [docs/STATO.md](docs/STATO.md).

## Cosa si può fare ora

Inserire voci, vedere il mese con totali e categorie, filtrare, annullare ed eliminare. Scrivi `aiuto` nella barra per gli esempi. Da ⚙ si fanno il backup, il ripristino e l’esportazione in Excel. Installazione e uso offline arrivano nelle prossime fasi.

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

## Documentazione

Il piano del progetto è in [docs/PIANO.md](docs/PIANO.md).
