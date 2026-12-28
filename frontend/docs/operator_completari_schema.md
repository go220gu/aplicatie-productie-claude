# Colecție PocketBase: operator_completari

Istoric persistent al task-urilor finalizate pe utilaj. Folosit ca la „Task finalizat” să rămână cartonasul în secțiunea **Completate Azi** și după ce comanda este scoasă din calendar.

**Crează în Admin → Collections → New collection: `operator_completari`**

## Câmpuri

Toate sunt câmpuri separate (câte un câmp per coloană). `titlu`, `client`, `ibee_id` = 3 câmpuri de tip Text.

| Câmp            | Tip      | Opțional | Detalii |
|-----------------|----------|----------|---------|
| utilaj          | Text     | Nu       | Numele utilajului (ex: „Masina 1”) |
| comanda_id      | Relation | Da       | Relation → comenzi (single). Comanda finalizată. |
| data_finalizare | DateTime | Nu       | Data/ora când a apăsat „Task finalizat” |
| titlu           | Text     | Da       | Denumirea comenzii (snapshot la finalizare) |
| client          | Text     | Da       | Numele clientului (snapshot la finalizare) |
| ibee_id         | Text     | Da       | IBEE sau Cotatie (snapshot la finalizare) |
| machine_key     | Text     | Da       | Cheia din planificare_resurse (ex: „Masina1” sau „Masina1_1”) |

**Permisiuni:** List/View/Create pentru utilizatorii autentificați (sau după regulile tale pentru mod operator).
