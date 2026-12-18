# Tipologii taskuri personale

## Colecție nouă: `personal_task_typologies`

| Câmp        | Tip              | Opțiuni                          |
|-------------|------------------|----------------------------------|
| `user`      | Relation         | Collection: `users`, Max: 1      |
| `name`      | Text             | Required                         |
| `sort_order`| Number           | Default: 0                       |
| `color`     | Text             | Opțional (hex, ex. `#6366f1`)    |

### API Rules (per user)

- **List / View / Create / Update / Delete:** `user = @request.auth.id`

## Câmp nou pe `personal_tasks`

| Câmp       | Tip      | Opțiuni                                      |
|------------|----------|----------------------------------------------|
| `typology` | Relation | Collection: `personal_task_typologies`, Max: 1, **opțional** |

Regulile existente pentru `personal_tasks` rămân neschimbate; utilizatorul poate seta `typology` la create/update dacă are dreptul de update pe task.

## După configurare

1. Redeploy / refresh aplicația.
2. Pagina **Taskuri personale** → panoul din stânga pentru tipologii.
3. Adaugă tipologii (ex. Proiectare, DTP) și atribuie taskurile din detaliile fiecărui task sau la creare (`+ q`).
