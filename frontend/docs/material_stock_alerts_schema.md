# Colecție PocketBase: material_stock_alerts

Crează în Admin → Collections → New collection: **material_stock_alerts**

## Câmpuri

| Câmp            | Tip    | Opțional | Detalii |
|-----------------|--------|----------|--------|
| material_id     | Relation | Nu     | Relation → materiale (single) |
| prag_min        | Number | Nu       | Prag minim (în unitatea de măsură a materialului). Când stocul total scade sub acest nivel se trimite notificare. |
| notify_user_ids | JSON   | Da       | Array de ID-uri useri, ex: `["id1","id2"]`. Cine primește notificarea. |
| active          | Bool   | Da       | Default: true. Dezactivează alarma fără ștergere. |

Permisiuni: List/View/Create/Update/Delete conform drepturilor (ex: utilizatori cu acces aprovizionare/magazie).
Recomandare: un singur record per material (un prag + listă useri); dacă ai nevoie de mai multe praguri, poți extinde cu un câmp `nume` opțional pentru a diferenția regulile.
