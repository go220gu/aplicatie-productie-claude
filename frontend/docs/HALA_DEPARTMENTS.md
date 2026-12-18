# Mod hală: responsabilități pe departamente

Implementat la 7 decembrie 2026. Nu sunt necesare colecții sau câmpuri PocketBase noi. Acțiunile serverului folosesc accesul PocketBase deja configurat și Batch Web API, iar istoricul protejat folosește `workflow_issue_commits`.

## Utilizare

În **Mod hală → Proiectele mele**, fiecare comandă arată departamentele/utilajele care sunt atât în comandă, cât și asociate utilizatorului. Sunt acceptate tagurile de persoane din `linked_operators`, legăturile expandate și asocierea `assigned_machines` a contului. Dacă utilizatorul este trecut direct în comandă, dar nu aparține unui departament al ei, comanda rămâne vizibilă cu o explicație.

Fiecare operație are Pornește, Pauză, Terminat și Problemă. Operațiile repetate ale aceluiași departament rămân separate și își păstrează instrucțiunile din workflow. Acțiunile se aplică operației comune a departamentului, nu unui progres separat pentru fiecare operator.

- **Pornește:** pentru o operație neprogramată salvează începutul și sfârșitul în ziua curentă din `Europe/Bucharest` și o adaugă după operațiile existente în programul utilajului. Activează `in_productie`, pentru ca încărcarea calendarului și modul operator să o poată vedea. Pentru operațiile deja programate păstrează intervalul stabilit. Repornește o operație terminată cu progres 0.
- **Pauză:** schimbă numai operația selectată; nu întrerupe celelalte departamente sau lucrările colegilor.
- **Terminat:** setează progresul la 100% și salvează data finalizării. Comanda trece în istoricul utilizatorului când toate departamentele lui sunt terminate, independent de departamentele altor colegi. Marcarea personală a proiectului din interfața existentă rămâne valabilă.
- **Problemă:** solicită o descriere, colorează operația prin mecanismul existent și trimite alertele obligatorii către destinatarii configurați pentru operatori. Apăsarea pe o problemă activă permite marcarea ei ca rezolvată. Fără destinatari configurați, problema se salvează și se afișează un avertisment.

## Drepturi și sincronizare

Citirea păstrează regulile PocketBase ale contului. Modificările necesită acces la Mod hală și drept de editare în Mod hală sau Mod operator. Pe server se verifică din nou apartenența la departamentul concret; un coleg din Electrica nu poate modifica Branding doar pentru că vede aceeași comandă. Comenzile livrate/anulate nu pot fi modificate prin aceste acțiuni.

Se reutilizează legăturile existente din workflow, inclusiv operațiile programate ca taskuri separate. Programarea unei operații nelegate se salvează atomic împreună cu legarea cartonașului existent, păstrând relațiile, zonele și celelalte departamente. Nu se creează o clonă vizuală. Etapele anterioare neterminate solicită confirmare dacă verificarea dependențelor este activată.

Fiecare acțiune are identificator de reîncercare, control al stării observate și protecție pentru acțiunile simultane din Mod hală. O eroare de răspuns nu trebuie rezolvată prin porniri repetate cu identificatori noi. Scrierile vechi directe din alte module nu participă toate la această protecție tranzacțională; sursa este recitită înainte de salvare pentru a detecta modificările deja observabile.

Lista folosește Realtime și reconciliere la un minut doar când pagina este vizibilă și online. Datele workflow se citesc în loturi prin providerul comun; dacă editorul opțional este dezactivat, Mod hală își poate citi operațiile prin endpointul propriu, tot în loturi. Nu se pornește un polling separat pentru fiecare cartonaș.

## Verificare locală

- `node --test scripts/hala-departments.test.mjs`: apartenență, Denis/Dona, legături ciclice, prefixe similare, operații multiple, instrucțiuni și randarea butoanelor mobile.
- `node --test scripts/hala-operations.test.mjs`: PocketBase local izolat, autorizare, programare automată, legarea fără clone, taskuri separate, concurență, reîncercare, probleme, istoric, fus orar și funcționarea fără editorul opțional.
- `node --test scripts/workflows.test.mjs`: regresie pentru workflow-uri și planificare.

Datele firmei și baza găzduită nu sunt folosite de aceste teste.
