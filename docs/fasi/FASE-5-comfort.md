# Fase 5 – Comfort

**Obiettivo:** l'app diventa piacevole da usare ogni giorno: grafico, modifica delle voci, ricerca, tutti i comandi, e categorie che si imparano dalle correzioni.

Riferimenti: `docs/PIANO.md` sezioni 6 e 7.

## Compiti

- [ ] **Grafico ad anello SVG** per categoria, fatto a mano, con legenda e percentuali. Toccando uno spicchio o una voce della legenda si filtra la lista.
- [ ] **Modifica di una voce:** dal pannello di dettaglio si cambiano importo, categoria, descrizione e data, e si aggiorna `updated_at`.
- [ ] **L'app impara le categorie:**
  - quando cambio la categoria di una voce, salva in `settings.learned` la descrizione normalizzata (minuscole, senza accenti) con la nuova categoria;
  - `parseEntry` usa `learned` **prima** di `KEYWORDS`;
  - in Impostazioni c'è la lista delle regole imparate, ciascuna eliminabile.
- [ ] **Ricerca:** `cerca <testo>` cerca nelle descrizioni di **tutti** i mesi e mostra i risultati con il totale. C'è anche un'icona 🔍 nell'intestazione.
- [ ] **Comandi completi** come nella tabella di PIANO §6. `aiuto` mostra esempi che si possono toccare per inserirli nella barra.
- [ ] **Suggerimenti nella barra:** mentre scrivo, propone le 3 descrizioni usate più spesso che iniziano con quel testo. Toccandone una si completa la frase.
- [ ] **Test:** `parseEntry` con `learned`, ricerca senza distinzione di maiuscole e accenti, completamento.

## Fatto quando…

- [ ] Correggo `esselunga` da Altro a Spesa: la volta dopo `30 esselunga` va da solo in Spesa.
- [ ] `cerca amazon` trova le voci di mesi diversi e mostra il totale.
- [ ] Il grafico è corretto e filtra la lista.
- [ ] Tutti i test passano, `docs/STATO.md` è aggiornato e i commit sono fatti.
