# Fase 6 – Budget, ricorrenti e confronto

**Obiettivo:** tenere sotto controllo le spese mese per mese.

## Compiti

- [ ] **Budget per categoria** (in Impostazioni, salvati in `settings.budgets`):
  - nel riepilogo, ogni categoria con budget mostra una barra: verde fino all'80%, arancione dall'80% al 100%, rossa oltre;
  - quando una spesa fa superare l'80% o il 100%, il toast lo segnala ("Ristoranti: 85% del budget").
- [ ] **Voci ricorrenti** (in Impostazioni, salvate in `settings.recurring`):
  - ogni voce ha `{ id, amount, kind, category, description, day_of_month, active }` (es. affitto il giorno 1, Netflix il giorno 15);
  - all'avvio dell'app crea le voci dei mesi mancanti fino a oggi, **senza doppioni**: memorizza per ogni ricorrente l'ultimo mese generato;
  - le voci generate hanno `recurring_id` e si possono modificare o eliminare come le altre.
- [ ] **Confronto col mese scorso:**
  - sotto il totale spese: "+12% rispetto a novembre";
  - per ogni categoria, una freccia ↑↓ con la differenza in euro.
- [ ] **Backup:** budget e ricorrenti sono già in `settings`. Verifica che backup e ripristino li includano.
- [ ] **Test:** soglie dei budget; ricorrenti (mesi saltati, giorno 31 in un mese di 30 giorni → ultimo giorno del mese, nessun doppione dopo due avvii); confronto con il mese precedente a gennaio (dicembre dell'anno prima).

## Fatto quando…

- [ ] Con budget Ristoranti a 100 €, superando 80 € la barra diventa arancione e il toast avvisa.
- [ ] Una ricorrente "affitto giorno 1", creata con data di sistema simulata 3 mesi più avanti, genera 3 voci e, ricaricando, non ne crea altre.
- [ ] Il confronto mese su mese è corretto anche a gennaio.
- [ ] Tutti i test passano, `docs/STATO.md` è aggiornato e i commit sono fatti.
