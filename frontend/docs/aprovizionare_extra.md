# Câmp în colecția `comenzi`: aprovizionare_extra

Setări UI pentru dashboard-ul de aprovizionare: screenshot produs și afișare coloane preț.

## Pași în PocketBase Admin

1. **Collections** → **comenzi** → **New field**
2. Setări:
   - **Name:** `aprovizionare_extra`
   - **Type:** JSON
   - **Optional:** da

## Structură JSON

```json
{
  "screenshot": "data:image/jpeg;base64,...",
  "show_preturi": true,
  "moneda_preturi": "EUR"
}
```

- `screenshot` – imagine comprimată (paste Ctrl+V), pentru identificare produs
- `show_preturi` – dacă e `true`, tabelul afișează coloanele **Preț/unitate** și **Preț total** (+ rând TOTAL)
- `moneda_preturi` – `"EUR"` (implicit) sau `"RON"` pentru etichete și export PDF

Prețurile pe rând se salvează în `necesar_aprovizionare` → câmp `pret_unitate` pe fiecare material.
