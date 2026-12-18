# Echipă și utilaje — punctul 12

Pagina comună este `/admin/team-machines`. În sidebar, cele trei intrări separate pentru etichete, asocierea persoană–cont și operatorii utilajelor sunt înlocuite cu Echipă și utilaje. Administrarea generală a conturilor rămâne disponibilă separat.

## Secțiuni și compatibilitate

- **Utilaje**: denumire, culoare, activ/inactiv, operatori prin etichete de persoană, accesul efectiv salvat și atribuiri directe pe cont.
- **Persoane și conturi**: etichetele de persoană și contul asociat fiecăreia.
- **Toate etichetele**: păstrează accesul la toate tipurile existente, inclusiv etichetele de comandă, creare și ștergere.

Paginile vechi redirecționează către secțiunea potrivită:

| Rută veche | Destinație |
| --- | --- |
| `/admin/machine-operators` | `/admin/team-machines?tab=machines` |
| `/admin/tag-mapping` | `/admin/team-machines?tab=people` |
| `/admin/tags` | `/admin/team-machines?tab=tags` |

Etichetele și conturile nu se recreează și nu se migrează. ID-urile, culorile HSL/hex, câmpurile neatinse și legăturile existente sunt păstrate. Ca în vechiul editor, schimbarea denumirii etichetei nu migrează cheile operațiilor deja planificate; interfața explică acest lucru la redenumirea unui utilaj.

## Cele două surse de acces

Logica existentă a modului operator rămâne neschimbată. Un cont primește un utilaj dacă:

1. utilajul este în `users.assigned_machines`; sau
2. utilajul are în `global_tags.linked_operators` o persoană al cărei `user_associated` este contul respectiv.

Fișa arată distinct Atribuire directă și Prin persoană. Dacă sunt prezente ambele, același cont apare o singură dată în lista accesului efectiv. Eliminarea unei surse nu elimină implicit și cealaltă sursă. Persoanele fără cont asociat rămân configurabile, dar nu produc singure acces pentru un utilizator.

Datele etichetei și operatorii prin persoană se salvează cu **Salvează datele**. Atribuirile directe au propriul buton **Salvează atribuirile directe** și propria stare de salvare. Nu se salvează la simpla bifare.

Actualizarea directă a unui cont citește întâi lista proaspătă de utilaje și adaugă/elimină doar utilajul curent. Nu scrie roluri, email, parolă, pagina de start sau alte date ale contului. Dacă o actualizare dintre mai multe eșuează, interfața păstrează selecția și permite continuarea prin reîncercare. Nu se încearcă anularea automată a modificărilor deja reușite.

Crearea reține un ID de încercare pentru recuperarea unui răspuns pierdut, evitând etichete duplicate. Numele este obligatoriu; tipurile sunt cele existente: utilaj, persoană și comandă. Paleta, culoarea aleatorie, starea activă și ștergerea sunt păstrate.

## Navigare și permisiuni

Zona verifică `zona_admin` înainte de citirea etichetelor și conturilor. Accesul view permite doar vizualizare; editarea, crearea, ștergerea și atribuirea sunt dezactivate. Fără acces nu se cer datele. Conturile sunt citite doar cu câmpurile necesare acestei interfețe.

Modificările nesalvate și salvările în curs sunt protejate la schimbarea fișei, a secțiunii, la reîncărcare și la ieșirea din pagină. Filtrarea listei păstrează fișa deschisă. Reîncărcarea manuală blochează controalele până la final și păstrează datele precedente dacă citirea eșuează.

Legăturile către conturile utilizatorilor duc la rândul corespunzător din `/admin/users`, printr-o ancoră vizuală. Nu deschid și nu salvează automat formularul de cont. Funcțiile existente de administrare a conturilor rămân neschimbate.

## Verificări

- Șase teste de logică: reuniunea surselor de acces, păstrarea metadatelor și culorilor, citirea proaspătă a atribuirilor, păstrarea rolurilor/altor utilaje, reîncercare parțială, recuperarea creării și refuzul scrierilor fără drepturi. Rulare: `node --test scripts/team-machines.test.mjs`, din frontend.
- Browser cu pagina și editorul reale: salvare și eroare/reîncercare, ambele surse de acces, asociere persoană–cont, recuperarea creării și ștergere, redirecționări vechi, ancore de cont, mod view/fără acces, reîncărcare și telefon. Exclusiv servicii și date simulate.
- Fișierele noi trec ESLint. TypeScript păstrează cele 27 de erori cunoscute din alte fișiere, fără erori în această etapă.

Nu sunt necesare colecții, câmpuri noi sau modificări ale regulilor PocketBase. Checkpoint: `Rollback/2026-11-10-team-machines`.
