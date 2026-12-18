# Plan: Multi-tenant Varianta B (o bază, firma_id)

Un singur PocketBase. Toate datele „de business” au câmpul **`firma_id`**. Fiecare user aparține unei firme; regulile API filtrează după `@request.auth.firma_id`.

---

## 1. Colecție nouă: `firme`

| Câmp      | Tip     | Detalii                          |
|-----------|--------|-----------------------------------|
| nume      | Text   | Denumire firmă (ex. "Firma X SRL") |
| slug      | Text   | Unic, pentru URL / identificare   |
| activ     | Bool   | Default true                      |
| (opțional)| ...    | logo_url, domeniu, setări JSON    |

- **Permisiuni**: List poate fi publică (ca să poți afișa selectorul de firme la login). Create/Update/Delete doar admin (sau super-admin).
- **Index**: slug (unique).

---

## 2. Colecții care primesc `firma_id`

Toate datele „per firmă” trebuie să aibă **firma_id** (Relation → firme sau Text cu ID).

| Colecție                   | Observații |
|---------------------------|------------|
| **users**                 | Obligatoriu. Userul e al unei singure firme. `firma_id` = Relation → firme. |
| **comenzi**               | |
| **clienti**               | |
| **materiale**            | |
| **categorii_materiale**   | |
| **formate**               | Firma se moștenește din material_id (sau denormalizat: firma_id pe formate). |
| **stoc_miscari**          | Firma din material_id sau firma_id denormalizat. |
| **material_stock_alerts** | |
| **notificari**            | Firma din user_id (user are firma_id) sau firma_id denormalizat. |
| **comentarii**            | Firma din comanda_id sau firma_id denormalizat. |
| **agenti_vanzari**        | |
| **global_tags**           | Tag-uri per firmă (utilaje, persoane). |
| **workflow_statuses**     | Statusuri per firmă (sau partajate – vezi mai jos). |
| **workflow_priorities**   | Priorități per firmă (sau partajate). |
| **notification_rules**    | Reguli notificări per firmă. |
| **status_notification_rules** | |
| **personal_tasks**        | Firma din user (user.firma_id). |
| **comenzi_simulari**      | Firma din comanda. |
| **configuratii_productie**| |

**Formate**: fie adaugi `firma_id` pe formate (redundant dar simplu pentru reguli), fie la reguli folosești expand material → material.firma_id.

**Workflow statuses/priorities**: fie per firmă (fiecare firmă își definește statusurile), fie „global” cu firma_id null = partajate. Pentru simplitate: **per firmă**.

---

## 3. Ce poate rămâne fără firma_id (opțional)

- **app_settings**: poate fi global (o singură înregistrare) sau per firmă. Dacă vrei setări per firmă (ex. cale NAS), adaugi firma_id și faci List/View filtrat după firmă.

---

## 4. Reguli PocketBase (API Rules)

Idee: **toate** list/view/create/update/delete pe colecțiile cu firma_id sunt restricționate la firma utilizatorului.

**Exemplu (comenzi):**
- List: `firma_id = @request.auth.firma_id`
- View: `firma_id = @request.auth.firma_id`
- Create: (backend setează automat `firma_id = @request.auth.firma_id` sau rule: câmpul firma_id trebuie egal cu `@request.auth.firma_id`)
- Update: `firma_id = @request.auth.firma_id`
- Delete: `firma_id = @request.auth.firma_id`

**Users**: 
- List: doar useri din aceeași firmă: `firma_id = @request.auth.firma_id`
- View: id = @request.auth.id SAU firma_id = @request.auth.firma_id (în funcție de rol)
- Create: doar admin; la create, firma_id din request sau = @request.auth.firma_id

**Firme**:
- List: poate fi „@request.auth.id != ''” (orice user logat) sau chiar public pentru pagina de login (doar câmpuri: id, nume, slug).
- View: id = @request.auth.firma_id (userul vede doar firma lui) sau public doar pentru câmpuri limitate.

La **create** pe orice colecție cu firma_id: fie frontend trimite firma_id (din auth), fie rule: `firma_id = @request.auth.firma_id` (și câmpul obligatoriu completat automat).

**Index**: pe toate colecțiile mari pune **index pe firma_id** pentru performanță.

---

## 5. Login: selector de firmă

1. **Pagina login**: mai întâi se afișează **selectorul de firme** (listă din colecția `firme`, doar nume + slug/id).
2. Utilizatorul alege o firmă (ex. din dropdown).
3. Apoi se afișează formularul clasic: email + parolă.
4. La submit: `pb.collection("users").authWithPassword(email, password)`.
5. După auth reușit: verifici că `user.firma_id` = firma selectată (sau că userul are acces la acea firmă). Dacă nu, deconectezi și afișezi eroare „Contul nu aparține acestei firme”.
6. Salvezi în context/localStorage **firma curentă** (id + nume) pentru afișare în header/sidebar.

**Alternativă**: nu trimiți firma la login; userul introduce doar email/parolă, iar firma se citește din `user.firma_id` după auth. Atunci selectorul de firmă la login nu mai e obligatoriu, doar „Bine ai venit, ești la Firma X”. Dacă vrei neapărat selector: îl poți folosi ca „schimbă firma” pentru useri care au acces la mai multe firme (caz avansat).

Pentru început: **selector la login + validare** că user.firma_id = firma selectată.

---

## 6. Frontend

- **AuthProvider** (sau context existent): după login, păstrezi `user` + `firma` (obiect firma curentă: id, nume). Firma vine din `user.firma_id` expandat sau din selector.
- **PocketBase**: nu e nevoie să trimiți firma_id la fiecare request; regulile din PocketBase folosesc `@request.auth.firma_id`. La **create** trebuie să trimiți `firma_id: user.firma_id` dacă regula nu îl completează automat (verifică în admin cum e setată regula).
- **Pagini**: nu trebuie să adaugi filter manual în fiecare `.getList()` pentru firma_id dacă regulile API restricționează deja la firma userului. Doar la **create** pasezi `firma_id` unde e cazul (sau te bazezi pe regula care îl setează).

---

## 7. Migrare date existente

1. Creezi colecția **firme** și înregistrezi o firmă (ex. „Firma mea”, slug „default”).
2. Adaugi câmpul **firma_id** la toate colecțiile din tabelul de mai sus (Relation → firme sau Text).
3. Rulezi o migrare (script sau manual în PocketBase): pentru fiecare înregistrare, pui `firma_id = id-ul firmei default`.
4. Apoi pui **index** pe firma_id la colecțiile mari.
5. Actualizezi **regulile API** pentru List/View/Create/Update/Delete cu condițiile pe firma_id.
6. La **users**: adaugi firma_id și îl completezi pentru toți userii existenți cu firma default.

---

## 8. Ordine recomandată de implementare

1. **PocketBase**: colecție `firme` + o firmă default.
2. **PocketBase**: adaugi `firma_id` la **users**, completezi toți userii cu firma default, apoi pui reguli pe users.
3. **PocketBase**: adaugi `firma_id` la **comenzi**, **clienti**, **materiale**, **categorii_materiale**, **formate**, **agenti_vanzari**, **global_tags**, **workflow_statuses**, **workflow_priorities**, **notification_rules**, **status_notification_rules**, **material_stock_alerts**, **app_settings** (dacă e per firmă), **comenzi_simulari**, **configuratii_productie**.
4. Migrezi datele: toate înregistrările primesc firma_id = firma default.
5. Adaugi **firma_id** la **notificari**, **comentarii**, **stoc_miscari**, **personal_tasks** (sau le legi prin expand; pentru reguli simple e mai ușor cu firma_id denormalizat).
6. Reguli API: pui pe fiecare colecție filtrele/crearea cu firma_id.
7. **Frontend – Login**: selector firme (listă din `firme`), apoi email/parolă, validare user.firma_id = firma selectată, salvare firmă în context.
8. **Frontend**: la create (comenzi, materiale, etc.) trimiți `firma_id: currentFirmaId` dacă regula nu îl setează automat.
9. **Index** pe firma_id la: comenzi, materiale, users, clienti, notificari, etc.

---

## 9. Rezumat

- **Nu** îngreunezi PocketBase doar prin varianta B; filtrarea după firma_id cu index e rapidă.
- **Izolarea** se face la nivel de reguli API; frontend-ul nu trebuie să filtreze manual peste tot, doar să trimită firma_id la create unde e necesar și să ofere selector la login + context cu firma curentă.

Dacă vrei, următorul pas poate fi: schema exactă (tip câmp, optional) pentru `firme` și pentru un exemplu de colecție (ex. comenzi) cu reguli copy-paste pentru PocketBase.
