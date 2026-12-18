# Colecție PocketBase: stoc_miscari

Crează în Admin → Collections → New collection: **stoc_miscari**

## Câmpuri

| Câmp          | Tip      | Opțional | Detalii |
|---------------|----------|----------|--------|
| tip           | Select   | Nu       | Opțiuni: `intrare`, `iesire` |
| material_id   | Relation | Nu       | Relation → materiale (single) |
| format_id     | Relation | Da       | Relation → formate (single). Pentru intrări/ieșiri pe format. |
| cantitate    | Number   | Nu       | Cantitate (buc pentru format, sau unitate material pentru vrac) |
| comanda_id   | Relation | Da       | Relation → comenzi (single). Doar pentru ieșiri. |
| user_id      | Relation | Da       | Relation → users (single). Cine a făcut mișcarea. |
| created      | DateTime | Auto     | Data/ora (auto) |

Permisiuni: List/View/Create pentru utilizatorii autentificați (sau după regulile tale de magazie).
