# Estimare și materiale — punctul 7, etapa 1

## Navigare

Fișa comenzii are o singură intrare „Deschide estimarea și materialele”.
Pagina `/comenzi/[id]/estimari` prezintă permanent trei secțiuni:

- **Consumuri**: editorul existent pe articole și variante. Lista articolelor este afișată doar aici. Revenirea dintr-o altă secțiune selectează ultimul articol folosit, dacă mai există.
- **Prețuri și ofertă**: editorul comercial și exportul PDF existente, pe toată lățimea disponibilă.
- **Aprovizionare**: centralizatorul existent, cu import explicit din articole/variante și salvare proprie.

Legăturile existente rămân valabile. `?tab=oferta` deschide direct ofertarea, iar `?tab=aprovizionare` deschide aprovizionarea. „Copiază Link” include secțiunea afișată.

Schimbarea din Consumuri folosește salvarea existentă: eșecul sau modificările apărute în timpul cererii împiedică plecarea din editor. Ieșirea din Aprovizionare păstrează confirmarea existentă pentru modificări nesalvate. Această etapă nu schimbă mecanismele de salvare ale editorului comercial.

## Legăturile dintre date

| Zonă | Date persistente | Relație |
| --- | --- | --- |
| Consumuri | `estimari_articole`, `estimari` | Articole legate de comandă; variante cu `json_materiale`, `json_procese`, `json_ambalare` și `setari_financiare`. |
| Prețuri și ofertă | Aceleași estimări | Folosește consumurile variantelor și informațiile comerciale: `formula_config`, `price_grid`, `detalii_livrare`. |
| Aprovizionare | `comenzi.necesar_aprovizionare`, metadate și `aprovizionare_extra` | Importul ales de utilizator transformă consumurile în necesar în funcție de tirajul cerut X și tirajul de calcul Y. Editarea necesarului rămâne independentă. |
| Necesar anterior | `comenzi_iteme`, `comenzi_materiale` | Sistem separat, accesibil în continuare la `/comenzi/[id]/necesar`, inclusiv din „Instrumente anterioare” în Consumuri. |

Nu se fac migrări, importuri automate, schimbări de formule sau de colecții. Nu se presupune că necesarul anterior și consumurile actuale sunt echivalente.

## Limitele etapei și pașii următori

Aceasta este unificarea accesului și navigării. Datele și editorii existenți nu au fost înlocuiți. Pentru o unificare ulterioară trebuie stabilite separat regulile de sincronizare a necesarului, păstrarea ajustărilor manuale și tratamentul listelor din sistemul anterior. Păstrarea și semnalarea modificărilor nesalvate din editorul comercial merită o etapă dedicată înainte de modificarea mecanismului său de salvare.

Revenire: `Rollback/2026-11-09-estimate-workspace-navigation/restore.ps1`.
