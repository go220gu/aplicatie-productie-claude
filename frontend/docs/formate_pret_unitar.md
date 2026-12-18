# Câmpuri PocketBase – preț per format (magazie)

Pentru transferul prețului din **Aprovizionare** pe formatul specific (ex. placă 2070×2800), adaugă în colecția **`formate`**:

| Câmp | Tip | Obligatoriu | Note |
|------|-----|-------------|------|
| `pret_unitar` | Number | Nu | Preț per unitatea formatului (ex. 130 EUR / placă) |
| `moneda` | Text | Nu | `EUR` sau `RON` |

Câmpurile existente rămân neschimbate: `nume`, `factor_conversie`, `material_id`, `stoc`.

## Comportament transfer (buton 🗄️)

1. Preț pe **UM de bază** (format gol sau = `unitate_masura`, ex. mp, buc, ml) → se salvează pe `materiale.pret_unitar`.
2. Preț pe **format specific** (ex. `2070x2800`, `rola`) → se salvează pe `formate.pret_unitar` pentru acel material.
3. Dacă formatul nu există pe material → se creează automat (`factor_conversie` estimat din dimensiuni sau copiat din alte formate cu același nume).
4. În **Magazie**, prețul per format apare lângă numele formatului.
5. În **Proiectare**, butonul verde de preț folosește `pret_unitar` de pe format dacă există.
