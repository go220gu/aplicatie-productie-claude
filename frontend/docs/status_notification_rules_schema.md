# Colecție PocketBase: status_notification_rules

Crează în Admin → Collections → New collection: **status_notification_rules**

## Câmpuri

| Câmp          | Tip  | Opțional | Detalii |
|---------------|------|----------|--------|
| label         | Text | Da       | Nume descriptiv al regulii (ex: "Livrat → Depozit"). |
| status_slugs  | JSON | Nu       | Array de slug-uri de status, ex: `["livrat","anulata"]`. Când unei comenzi i se setează oricare dintre aceste statusuri, se trimite notificarea. |
| user_ids      | JSON | Nu       | Array de ID-uri useri, ex: `["id1","id2"]`. Cine primește notificarea. |
| template      | Text | Da       | Template mesaj. Variabile: `{titlu}`, `{client}`, `{status}`. Ex: "Comandă {titlu} – status: {status}". |
| active        | Bool | Da       | Default: true. |

Permisiuni: List/View/Create/Update/Delete pentru admin (sau zona de notificări).
