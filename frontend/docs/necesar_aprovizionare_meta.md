# Câmp în colecția `comenzi`: necesar_aprovizionare_meta

La fiecare modificare a listei de materiale din centralizatorul de aprovizionare se salvează automat cine a modificat și când.

## Pași în PocketBase Admin

1. Deschide **Collections** → **comenzi**.
2. **New field**.
3. Setări:
   - **Name:** `necesar_aprovizionare_meta`
   - **Type:** JSON
   - **Optional:** da (bifat)

## Structură JSON

```json
{
  "la": "2026-03-20T14:30:00.000Z",
  "de": "user_id_pocketbase",
  "nume": "Ion Popescu"
}
```

- `la` – data și ora ultimei modificări (ISO)
- `de` – ID utilizator
- `nume` – nume afișat la momentul salvării (snapshot)

Câmpul se actualizează doar când conținutul listei se schimbă efectiv (adăugare, ștergere, cantitate, status etc.).
