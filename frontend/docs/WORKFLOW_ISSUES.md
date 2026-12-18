# Probleme și blocaje — instalare fără hooks

Componenta server rulează în Next.js, local sau pe Vercel. PocketBase rămâne pe PikaPods; **nu este necesar accesul la `pb_hooks`**. Implementarea a fost verificată pe PocketBase **0.40.6**, într-o bază locală izolată. Baza firmei și configurarea Vercel nu au fost modificate automat.

## 1. Importă cele două colecții

Înainte de import, creează un backup din panoul PocketBase. În **Settings → Import collections**, selectează:

`E:\Aplicatie Productie\pocketbase\workflow-issues\collection.json`

În PocketBase **0.40.6**, bifează **Merge with the existing collections**, aflat imediat sub câmpul mare **Collections**, deasupra listei **Detected changes**. În această interfață nu există un checkbox separat numit „Delete missing collections”. După bifare trebuie să dispară toate intrările **Deleted**, iar pentru acest import să rămână numai cele două intrări **Added**. Abia apoi apasă **Review** și verifică din nou înainte de confirmare. Fișierul conține numai:

- `workflow_issues`: problemele, responsabilul, starea și istoricul;
- `workflow_issue_commits`: registru tehnic privat pentru revizii, reluarea sincronizării și coordonarea verificărilor automate.

Relațiile folosesc ID-urile din proiect: `users` → `_pb_users_auth_`, `comenzi` → `pbc_2171490564`. Dacă instanța are alte ID-uri, adaptează copia de import. Nu modifica celelalte colecții.

**Păstrează regulile incluse în schemă.** Utilizatorii autentificați din `users` citesc problemele. Scrierea este blocată și trece prin serverul aplicației. Colecția tehnică este accesibilă numai superuserului; nu îi deschide regulile API și nu șterge înregistrările de tip `revision`.

### Repararea unui import incomplet al colecției tehnice

Prima variantă a fișierului nu avea ID-uri explicite pentru câmpurile colecției tehnice. Interfața de import PocketBase 0.40.6 a păstrat doar ultimul câmp. Simptomul a fost eroarea 400 la „citirea verificărilor vechi”, iar verificarea structurii a identificat lipsa câmpurilor `kind`, `issue_key`, `revision`, `cursor`.

Fișierele actuale au ID-uri distincte pentru toate câmpurile. Pentru o instanță deja instalată, importă numai `pocketbase/workflow-issues/repair-commits.json` cu **Merge with the existing collections**. Previzualizarea trebuie să arate doar `workflow_issue_commits — Changed`, fără ștergeri. Nu șterge colecția și nu recrea problemele. Repararea păstrează înregistrările existente și câmpul `fingerprint`.

Utilizatorul a confirmat că după reparare sincronizarea afișează „100 surse verificate”. Acesta este un rezultat reușit: surse verificate nu înseamnă număr de probleme. Loturile următoare continuă automat sau la apăsarea repetată a butonului.

## 2. Activează Batch API în PocketBase

În setările PocketBase, găsește secțiunea **Batch requests / Batch API** și configurează:

- Enabled: activat;
- Maximum requests: **200** (minimum acceptat de modul: 120);
- Timeout: **10 secunde**;
- Maximum body size: **8 MB** sau mai mult.

Salvează setările. Nu este necesară încărcarea de fișiere pe PikaPods.

Modulul folosește [Batch API PocketBase](https://pocketbase.io/docs/api-records/): problema, registrul reviziei, eventuala actualizare a sursei și notificările se salvează într-o singură tranzacție. Dacă una eșuează, întreaga tranzacție este anulată.

## 3. Configurează și testează local

În `frontend/.env.local`, adaugă sau verifică următoarele variabile **server**, fără prefix `NEXT_PUBLIC_` pentru credențiale:

```dotenv
WORKFLOW_ISSUES_ENABLED=true
POCKETBASE_URL=https://ADRESA-PODULUI-TAU
POCKETBASE_ADMIN_EMAIL=EMAILUL-SUPERUSERULUI-POCKETBASE
POCKETBASE_ADMIN_PASSWORD=PAROLA-SUPERUSERULUI-POCKETBASE
```

Completează valorile numai pe calculatorul tău. Nu le trimite în chat și nu publica `.env.local`. Dacă variabilele există deja, verifică valorile fără să creezi duplicate. `POCKETBASE_URL` și `NEXT_PUBLIC_POCKETBASE_URL` trebuie să indice aceeași instanță: serverul scrie în prima, interfața citește din a doua. Nu schimba instanța folosită de restul aplicației din greșeală.

Repornește `npm run dev` din `frontend`, apoi autentifică-te și deschide **Probleme și blocaje** din sidebar sau din meniul **Instrumente și echipă** al calendarului/listei de comenzi. Pagina afișează explicații dacă modulul, colecțiile, Batch API sau accesul server nu sunt configurate.

Cu două conturi:

1. Raportează o problemă și desemnează celălalt utilizator ca responsabil. Titlul este obligatoriu, detaliile sunt opționale. Toți destinatarii unei probleme noi primesc overlay indiferent de importanță.
2. Pe contul responsabilului apasă **Deschide Probleme și blocaje**, citește fișa și apasă **Am verificat problema**. Problema trebuie să rămână „Nouă”. Dacă mai sunt probleme noi, overlay-ul rămâne și le prezintă pe rând. Marcarea globală a notificărilor drept citite nu înlocuiește această verificare.
3. Apasă **Preiau eu**: devine „Preluată”. Adaugă o actualizare, apoi rezolvă cu o explicație.
4. Verifică istoricul și redeschiderea din lista „Rezolvate”.
5. Pentru escaladare, creează altă problemă cu un coordonator, termen apropiat și las-o nepreluată. Verificările automate se fac aproximativ o dată pe minut, nu exact la secundă.
6. Raportează o problemă pe un utilaj din modul operator. Ar trebui să apară și în panoul comun. **Sincronizează utilajele** verifică imediat un lot; dacă există multe înregistrări, procesul continuă din poziția salvată.

Activarea locală cu URL-ul podului înseamnă că **testele manuale creează date reale în acea instanță**. Pentru o probă complet separată folosește o copie de test PocketBase și configurează ambele URL-uri către aceasta. Testele automate incluse folosesc exclusiv baze izolate sub `Test_Output`.

### Opțiunile formularului

- **ASAP**: preluare cât mai repede. Pe server termenul este momentul raportării/reasignării, iar în interfață apare eticheta ASAP. Cu coordonator ales, escaladarea este eligibilă de la următoarea verificare automată. Fără coordonator nu se produce escaladare automată.
- Căutarea comenzilor afișează mai întâi rezultatele cele mai recente și permite sortare după data creării, deadline, IBEE sau client. Un al doilea clic schimbă sensul sortării. Se cer primele 30 de rezultate în ordinea aleasă. Comanda selectată se afișează prin număr, client și titlu, nu prin ID-ul PocketBase.
- **Informează și alți colegi**: listă pe două coloane, filtrare după nume și grupuri de destinatari salvate per utilizator. Bifează colegii, dă un nume grupului și apasă **Salvează selecția**. Apăsarea unui grup adaugă colegii la selecția curentă; × șterge grupul. Grupurile folosesc colecția tehnică existentă, fără colecții sau câmpuri noi. Nu se scriu peste preferințele existente ale utilizatorului.
- O comandă cu cel puțin o problemă activă asociată apare în roșu în calendar și în lista de comenzi, pe desktop și mobil. Culoarea este o suprapunere vizuală temporară; starea comenzii și culoarea salvată rămân intacte. După rezolvarea ultimei probleme revine afișarea normală.
- Rezolvarea scoate problema imediat din lista Active. Răspunsurile mai vechi ale încărcărilor din fundal nu pot înlocui o revizie deja confirmată de server.
- **Șterge problema** apare în fișa problemelor active și rezolvate pentru autor, responsabil, coordonator și administratorii autorizați. Cere confirmare și șterge definitiv înregistrarea; nu este o arhivare și nu are buton de restaurare. Dispare imediat din listă, inclusiv dacă o încărcare veche răspunde ulterior.
- Ștergerea unei probleme active provenite de pe utilaj elimină și semnalarea sursă, păstrând comanda/taskul, progresul și celelalte operații. Ștergerea unei probleme rezolvate nu schimbă o eventuală problemă nouă a aceleiași operații.
- Notificările problemei șterse sunt marcate citite și redirecționate către lista de probleme; nu rămâne un overlay imposibil de închis. Un registru tehnic minimal păstrează cine și când a șters problema. Ștergerea verifică revizia și drepturile pe server, iar prima curățare a notificărilor, eliminarea semnalării și ștergerea problemei sunt tranzacționale. Istoricul foarte mare de notificări se curăță în loturi, cu protecție suplimentară împotriva alertelor către probleme inexistente.

### Raportare din meniurile contextuale și căutarea universală

În meniul contextual al unei comenzi, din calendar sau lista de comenzi, apasă **Semnalează problemă**. Se închide meniul și se deschide formularul existent, cu comanda asociată și denumirea ei afișată. Pagina de lucru rămâne deschisă. Acțiunea este disponibilă și în meniul comenzilor de pe utilaje.

În căutarea universală, selectează o comandă, apasă **←**, navighează cu **↑ / ↓** la **Semnalează problemă**, apoi apasă **→ / Enter**. Se închid căutarea și meniul rapid; formularul primește comanda selectată și focus pe titlu. Meniul complet deschis prin click dreapta folosește aceeași acțiune. Pentru un rezultat de tip material, raportarea începe fără comandă asociată; aceasta poate fi aleasă ulterior în formular.

Formularul este găzduit global și randat direct în `document.body`, evitând ferestrele rămase în spatele meniului contextual sau limitate de containerul calendarului. Sunt refolosite aceeași validare, salvare, reguli de destinatari și notificări. Nu sunt necesare colecții, reguli PocketBase sau variabile Vercel suplimentare.

Paginile propuse în căutarea universală respectă **ordinea și vizibilitatea** configurate per utilizator în Administrare → Personalizare, inclusiv după actualizarea preferințelor. Conform alegerii utilizatorului, ascunderea unei pagini elimină numai scurtătura acelei pagini: **rezultatele comenzilor, clienților și materialelor rămân căutabile**, în limitele permisiunilor existente. Ascunderea nu acordă și nu retrage drepturi de acces.

## 4. Activează pe Vercel

Adaugă aceleași variabile în proiectul frontend din Vercel, pentru mediul Production; adaugă-le și în Preview numai dacă vrei să testezi acel mediu. Credențialele PocketBase sunt variabile server și pot fi marcate Sensitive. Publică din nou aplicația după configurare, apoi repetă o raportare cu două conturi.

Nu este necesară o cheie OpenAI și nu se consumă credite AI pentru acest modul.

## 5. Escaladări și sincronizare când aplicația este închisă

Fără o programare externă, verificările rulează cât timp există o sesiune vizibilă a aplicației. Browserul verifică o dată pe minut și ascultă în timp real modificările problemelor pe utilaje. Nu este promisă verificare continuă atunci când toate sesiunile sunt închise.

Pentru verificare independentă de browsere:

1. Configurează pe Vercel o variabilă server **`CRON_SECRET`**, cu o valoare aleatorie de minimum 32 de caractere. Dacă există deja, păstreaz-o și folosește aceeași valoare.
2. Configurează un apel o dată pe minut către **`GET https://DOMENIUL-APLICATIEI/api/workflow-issues/cron`**, cu antetul `Authorization: Bearer VALOAREA_CRON_SECRET`. Secretul se transmite în antet, nu în URL.
3. Pentru Vercel Pro, poți integra conținutul `pocketbase/workflow-issues/vercel-cron.example.json` în `frontend/vercel.json`, păstrând orice setări existente, apoi republici. Exemplul nu este activat automat.

Conform [limitelor Vercel Cron](https://vercel.com/docs/cron-jobs/usage-and-pricing), Hobby permite minimum o zi între execuții, iar Pro permite un minut. Pe Hobby folosește un programator extern care acceptă antete de autorizare dacă vrei verificare la minut. **Simpla adăugare a secretului nu creează o programare.**

Endpoint-ul este protejat; fără secretul corect răspunde 401. Cu aplicația deschisă, modulul funcționează și fără acest pas. Notificările existente sunt păstrate pentru afișare la următoarea accesare; nu s-a adăugat livrare push cu browserul închis.

## Comportament și limite

- Verificarea unei probleme în overlay, preluarea responsabilității și rezolvarea sunt acțiuni distincte. O problemă verificată poate rămâne nouă sau preluată. Verificarea este păstrată în notificările existente. Alertele istorice deja confirmate înaintea acestei schimbări nu sunt redeschise automat.
- Autorul, responsabilul și coordonatorul pot redistribui/rezolva. Preluarea unei probleme atribuite altcuiva cere mai întâi reasignare. Comentariile sunt disponibile colegilor autentificați.
- Escaladarea automată cere termen și coordonator și se aplică problemelor nepreluate. O problemă preluată nu escaladează automat pentru depășirea unui termen de rezolvare; acel termen nu face parte din această etapă.
- Problemele de pe utilaje folosesc destinatarii configurați deja la „Alerte operatori”. Primul utilizator valid devine responsabil, ceilalți sunt informați. Coordonatorul și termenul se aleg ulterior în fișa problemei. Alerta inițială existentă nu se dublează.
- Numărătoarea confirmărilor include notificările acestei probleme din toate actualizările, nu alerta inițială veche a operatorului. Pentru alertele blocante se numără verificarea explicită a problemei, iar pentru notificările obișnuite de actualizare se numără citirea.
- Rezolvarea/redeschiderea din panou actualizează semnalarea problemei pe sursă și păstrează progresul, celelalte operații și metadatele citite. Lucrările deja finalizate rămân finalizate.
- Protecția tranzacțională a reviziilor acoperă noul panou și verificările sale automate, inclusiv între instanțe Vercel. Editoarele vechi ale calendarului/operatorului continuă să scrie JSON-ul planificării prin mecanismul existent; nu au fost convertite în această etapă la același protocol de revizii. O editare simultană a sursei între citire și salvare rămâne o limită a acelui mecanism.
- Sincronizarea este pe loturi, cu poziția memorată în PocketBase. Baza mare sau conexiunea lentă poate necesita mai multe verificări. Problemele active și termenele depășite sunt verificate înaintea scanării generale.
- Nu rula simultan vechea variantă cu hooks și noul server Vercel asupra aceleiași baze. Fișierele vechi au fost retrase din pachetul activ și rămân în copia de revenire.

## Verificări și revenire

Au trecut verificările pe PocketBase local 0.40.6 fără hooks: autentificare HTTP, reguli blocate, conflicte simultane, recuperarea creării după un răspuns pierdut, anulare atomică la eșecul notificării, confirmări, escaladare fără declanșare înaintea orei, sincronizare/deduplicare și scanare dincolo de prima pagină. Chrome cu servicii fictive verifică formularul, erorile, preluarea/rezolvarea/redeschiderea, comentariile, alertele vechi/noi și afișarea mobilă.

Comandă: `node --test scripts/workflow-issues.test.mjs scripts/global-search.test.mjs`, din `frontend`. Implicit folosește executabilul local existent. Pentru aceeași versiune ca podul, setează `WORKFLOW_TEST_POCKETBASE_BINARY` la `Test_Output/pocketbase-0.40.6/pocketbase.exe` cu cale absolută. Testul nu citește `.env` și nu contactează podul.

Feedback-ul a fost verificat suplimentar pe PocketBase 0.40.6 și în Chrome: detalii opționale, ASAP, grupuri multiple în limita JSON existentă, izolare per utilizator, ștergere/conflicte de grupuri, verificarea obligatorie a tuturor problemelor, imposibilitatea de a ocoli verificarea prin marcarea ca citit, revenirea culorii din calendar și liste, protecția la răspunsuri vechi și repararea schemei fără pierderea datelor. Au trecut testele native de probleme și cele pentru căutarea globală.

ESLint este curat pentru componentele modulului și server. Lista de comenzi are aceleași 60 de erori de lint existente înaintea schimbării; comparația cu copia anterioară nu arată diagnostice noi. Verificarea TypeScript globală rămâne limitată de cele 27 de erori existente în alte fișiere; nu există erori noi în fișierele acestei etape. Suita veche de calendar rămâne la 93/99, cu aceleași șase eșecuri anterioare.

Ștergerea a fost verificată suplimentar pe PocketBase 0.40.6 și în Chrome: probleme active/rezolvate, refuzul accesului neautorizat, administrator cu roluri multiple, conflicte de revizie, anularea întregii operații la eșecul notificărilor, peste 100 de notificări asociate, păstrarea progresului și a noii probleme sursă și eliminarea overlay-ului după ștergere. Nu sunt necesare colecții, câmpuri sau reguli API noi.

Raportarea contextuală a trecut verificări Chrome cu servicii fictive pentru meniurile listei/calendarului/calendarului de utilaj, asocierea corectă a comenzii, salvare, focus, formular fără comandă și mobil. Căutarea a trecut verificarea noii acțiuni cu tastatura, actualizarea live a preferințelor și regresia completă a editărilor rapide. Cele 12 teste pentru căutare și editare rapidă au trecut. Modulul nou are lint curat; meniul contextual păstrează aceleași 25 de erori existente, fără diagnostice noi. TypeScript nu raportează erori în fișierele acestei modificări; cele 27 de erori globale anterioare rămân.

Punctul curent de revenire pentru integrarea meniurilor este **`Rollback/2026-11-10-workflow-issue-menu`**. Pentru ștergere: **`Rollback/2026-11-10-workflow-issues-delete`**; pentru feedback-ul anterior: **`Rollback/2026-11-10-workflow-issues-feedback`**. Începe cu `restore.ps1 -CheckOnly`. Revenirea codului nu restaurează problemele șterse și nu modifică datele sau variabilele din Vercel. Păstrează structura PocketBase deja reparată; nu reimporta vechiul fișier incomplet. Pentru oprirea modulului setează `WORKFLOW_ISSUES_ENABLED=false` și oprește programarea externă dacă a fost activată.
# Rezolvare direct din meniul contextual — 11 noiembrie 2026

- „Problemă rezolvată” apare numai pentru comenzi/taskuri cu probleme active asociate: meniul comun al comenzilor (inclusiv calendar), acțiunile din căutarea universală și meniul taskurilor fără comandă de pe utilaje.
- O singură problemă se închide direct; pentru mai multe se deschide un selector. Responsabilul poate închide fără confirmare suplimentară. Alt coleg trebuie să confirme explicit; în istoricul existent sunt păstrate actorul, responsabilul de la închidere și confirmarea intervenției.
- Serverul verifică din nou asocierea, accesul la comandă/task, responsabilul și revizia. Închiderea păstrează progresul și fișierele operației și elimină semnalul de problemă al sursei, prin tranzacția existentă. Celelalte probleme ale comenzii rămân active.
- „Sarcinile mele” din dashboard oferă Manual/drag, Data creării, Deadline, IBEE, Client, Agent, Prioritate și Status; sensul sortării și criteriul se memorează local per utilizator.
- Nu sunt necesare colecții, câmpuri sau variabile Vercel noi.

Validare: testele native `scripts/workflow-issues.test.mjs` pe PocketBase 0.40.6 izolat; 15 teste de sortare/căutare/acțiuni rapide; teste Chrome cu servicii fictive pentru selector, confirmare/anulare, erori concurente, taskuri fără comandă, raportarea existentă și sortarea dashboardului pe desktop/telefon. Fără diagnostice ESLint noi; cele 27 de erori TypeScript existente în alte zone rămân.

Punct de revenire: `Rollback/2026-11-11-workflow-resolve-sort`. Revenirea privește codul; problemele deja rezolvate și istoricul lor rămân în baza de date.

