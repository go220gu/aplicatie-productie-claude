# Verificare și optimizări de performanță

Implementare începută la 24 noiembrie 2026, verificată la 25 noiembrie 2026. Au fost analizate traseele de încărcare pentru calendar, workflow-uri, lista de comenzi, modul operator, căutarea globală, estimările de materiale și serviciile comune de permisiuni, notificări și disponibilitate a materialelor.

Nu au fost schimbate regulile de planificare, calcul, progres, notificare sau drepturile configurate. Nu sunt necesare colecții, indexuri sau variabile Vercel noi. Verificările au folosit date fictive și o instanță PocketBase locală izolată; baza de producție nu a fost modificată.

## Cauze găsite și schimbări

### Workflow-uri și ceasurile din calendar

- Citirea unui lot repeta interogările pentru aliasuri, definiții și sursele comenzilor pentru fiecare cartonaș. Aceste citiri sunt acum grupate și refolosite **numai în cererea curentă**. Citirile comenzilor folosesc în continuare clientul autentificat, iar verificările de acces individual rămân active.
- Drepturile și catalogul de utilaje se citesc în paralel. Citirea unei definiții și a sursei sale nu mai așteaptă inutil una după alta.
- Pentru comenzile obișnuite se refolosește sursa citită în lot în locul recitirii acelorași planificări. Ramurile speciale pentru taskuri convertite, aliasuri și lipsa accesului își păstrează verificările.
- Clientul folosește loturi de maximum 50 de lucrări, cu maximum două loturi în paralel. Ceasurile apar când sosește fiecare lot; nu mai așteaptă toate loturile.
- Vizualizările încărcate se păstrează într-un cache în memoria sesiunii, cu maximum 200 de intrări inactive/active combinate, sau numărul de intrări active dacă acesta este mai mare. Revenirea la o săptămână deja citită afișează datele disponibile și le reverifică. Cache-ul nu se scrie pe disc și nu este folosit pentru alt cont.
- O actualizare publicată de editor/progres nu poate fi suprascrisă de o citire mai veche începută înaintea salvării.
- Calendarul indexează pozițiile și operațiile pe comandă, în loc să le caute și să le recalculeze de mai multe ori pentru fiecare celulă, la fiecare randare. Dacă planificarea este deja inclusă în comanda extinsă a calendarului, poate fi folosită ca afișare inițială în timp ce se încarcă lista completă a utilajelor.

### Actualizări în fundal

- Indicatorii de workflow, materiale și pregătire a producției folosesc invalidări pe comenzile afectate. Evenimentele apropiate se grupează într-o singură listă de ID-uri; dacă o citire devine veche în timpul execuției, ID-urile ei se reunesc cu schimbările noi și sunt reverificate, fără cereri paralele nelimitate.
- Workflow-urile urmăresc și rădăcinile comune, operațiile legate și aliasurile taskurilor convertite. O comandă neafișată și fără legături cunoscute nu reîncarcă workflow-urile afișate. Când nu există suficiente informații despre un alias, sistemul păstrează revalidarea completă.
- Modificările de stoc/formate sau de catalog de utilaje pot afecta mai multe comenzi și declanșează în continuare o verificare completă. Estimările fără o legătură identificabilă și semnalele vechi fără ID-uri sunt tratate conservator.
- Verificarea de rezervă este la **60 de secunde**, cât aplicația este vizibilă și online; evidențele private nu sunt expuse prin Realtime. Revenirea după evenimente ratate în fundal sau după reconectare reverifică datele. Pentru câte un lot de maximum 50 de comenzi în fiecare dintre cele trei mecanisme principale, apelurile periodice în repaus scad orientativ de la 600 la 180/oră/filă, separat de încărcarea inițială și schimbările reale. Aceasta nu este o măsurătoare a CPU totale Vercel.
- Semnalele locale de progres și de salvare workflow includ țintele afectate, inclusiv în celelalte file. Sunt acceptate și semnalele vechi, care cer verificare completă. Curățarea notificărilor nu confirmă reviziile de producție și nu le reîncarcă inutil.
- Dashboard, Aprovizionare și pagina veche de producție își închid numai propriul abonament la comenzi; nu mai dezabonează providerii globali de la același subiect PocketBase.

Verificări pentru sincronizarea selectivă: `node --test scripts/calendar-refresh.test.mjs scripts/performance.test.mjs scripts/machine-calendar.test.mjs scripts/calendar-operations.test.mjs`. Nu sunt necesare alte colecții, reguli API sau variabile de mediu.

- Reîmprospătările suprapuse sunt grupate: un grup activ de citiri și cel mult un grup de urmărire. Rezultatele devenite vechi printr-un eveniment nou sau prin demontarea componentei nu se aplică.
- Workflow-urile, dependențele, disponibilitatea materialelor și pregătirea producției păstrează identitatea obiectelor cu date identice. Un poll fără schimbări nu mai retransmite un context nou tuturor cartonașelor.
- Aceeași protecție se aplică setărilor globale ale funcțiilor, dreptului de ajustare a progresului și personalizării meniurilor. Reverificarea periodică sau revenirea în fereastră nu mai produce un context nou dacă valorile sunt identice.
- Pentru disponibilitate/pregătire, o eroare rămâne „necunoscut”, fără să se presupună că materialele sunt asigurate. Pentru workflow, o eroare temporară de reîmprospătare nu golește ultima vizualizare reușită. Salvările continuă să valideze datele pe server.
- Hook-ul de utilaje grupează rafalele de evenimente în 160 ms și nu reîncarcă toate planificările când se mută sau editează un cartonaș obișnuit din calendar. Evenimentele taskurilor de utilaj rămân urmărite.
- Catalogul utilajelor poate fi afișat imediat ce sosește, fără să aștepte lista completă a comenzilor.

### Servicii comune și încărcarea inițială

- Componentele care cer simultan aceleași definiții de permisiuni împart o singură cerere. Cache-ul este în memorie, are 5 secunde și este separat după cont, token și roluri. O eroare nu acordă drepturi și un răspuns din sesiunea veche nu poate umple cache-ul noii sesiuni. Funcția `can()` este stabilă cât timp drepturile nu se schimbă.
- Sidebar-ul păstrează în mod normal verificarea notificărilor la 5 secunde. Nu mai reface afișarea pentru răspunsuri identice, nu mai recitește repetat metadatele acelorași comenzi din cauza unei închideri vechi și oprește polling-ul vizual când fereastra nu este vizibilă. Revenirea în fereastră verifică imediat. Sistemele de alerte/overlay și sunete nu au fost dezactivate.
- Bibliotecile PDF se încarcă la export în calendar, lista de comenzi și modul operator. ExcelJS și XLSX se încarcă la descărcarea/importul din estimările de materiale. Generatoarele și formatul fișierelor rămân aceleași.
- Meniul contextual și editorul de acțiuni rapide din căutare sunt încărcate când sunt folosite, împreună cu dependențele lor. Prima folosire a unui modul amânat poate presupune descărcarea unui chunk; modulele sunt refolosite ulterior de browser.

### Autentificarea tehnică a serverului — 3 decembrie 2026

- Serviciile care folosesc `workflowServerAccess.administrator()` reutilizează numai
  tokenul contului tehnic. Autentificările simultane împart aceeași promisiune;
  fiecare cerere primește un client PocketBase și un `BaseAuthStore` separate,
  fără anularea reciprocă a cererilor și fără stocare în browser, cookie sau disc.
- Cache-ul există în memoria instanței serverului, maximum 5 minute, cu o marjă
  de 30 de secunde înainte de expirarea JWT. Schimbarea URL-ului, emailului sau
  parolei invalidează configurația memorată. Instanțele Vercel distincte și pornirile
  noi au propriul cache; nu este o sesiune unică garantată pentru toate funcțiile.
- La un răspuns HTTP 401, reînnoirea este grupată și cererea se reîncearcă cel mult
  o dată, cu noua autorizare. Nu se reîncearcă automat răspunsurile 400/403/429/5xx,
  erorile de rețea, cererile anulate sau corpurile de tip stream. O eroare de
  autentificare introduce o pauză de 5 secunde înaintea unei noi încercări, pentru
  a evita rafalele de login. Nu se memorează un rezultat nereușit ca sesiune validă.
- Sesiunile utilizatorilor continuă să fie verificate prin `users.authRefresh()`
  la fiecare cerere. Drepturile și accesul la înregistrări rămân verificate în
  serviciile existente; cache-ul tehnic nu conține rezultate sau permisiuni de utilizator.
- În testul cu SDK PocketBase real și transport fictiv, 100 de apeluri simultane
  au produs o autentificare tehnică și 100 de clienți izolați. Acesta este numărul
  de autentificări din scenariul controlat, nu reducerea măsurată a CPU Vercel.
- Nu sunt necesare alte variabile de mediu, colecții sau modificări în PikaPods.
  Verificări: `node --test scripts/pocketbase-administrator.test.mjs` și suitele
  existente pentru probleme, revizii/confirmări, recepții, transferuri și rezervări.

### Indicatorii de pregătire a producției — 3 decembrie 2026

- `ProductionRevisionsService.calendarStatus()` solicită numai câmpurile necesare
  semnăturilor, confirmărilor și accesului operatorului. Se păstrează clientul
  utilizatorului pentru comenzi, articole și estimări. Evidențele private sunt
  citite prin serviciul server, fără a le expune browserului.
- Opțiunea de proiecție din `loadProductionTargets()` este folosită numai de acest
  rezumat. Citirile pentru editor, detalii, capturi și istoric păstrează datele
  complete. Taskurile fără comandă și cele convertite includ câmpurile necesare
  pentru identitate, instrucțiuni, căi și planificare.
- Articolele, versiunile, confirmările, reviziile și confirmările de primire sunt
  indexate o singură dată în cererea curentă. Nu se introduc cache-uri de rezultate
  între utilizatori sau cereri și nu se schimbă algoritmul semnăturilor.
- Se păstrează toate reviziile istorice: o secțiune neconfirmată dintr-o revizie
  veche poate menține avertismentul. Numărul total de confirmări în așteptare
  include și ceilalți colegi; scurtătura de deschidere rămâne asociată celei mai
  vechi revizii încă neconfirmate de utilizatorul curent. Datele invalide rămân
  „necunoscute”, iar erorile de citire nu devin artificial confirmări valide.
- Test comparativ cu metoda anterioară, 50 de comenzi fictive cu câmpuri nefolosite
  voluminoase: **6.702.011 → 228.211 bytes** returnați de citiri și
  **73.624 → 2.325** accesări ale câmpurilor folosite la asocierea datelor.
  Numărul interogărilor a rămas **8 → 8**. Sunt măsurători ale transportului și
  parcurgerilor din scenariul controlat, nu ale CPU Vercel sau timpului în producție.
- Rezultatele complete înainte/după sunt comparate în
  `scripts/production-calendar-summary.test.mjs`, inclusiv drepturi, comenzi
  ascunse, taskuri convertite, date nevalide și timpi de revizie egali. Verificarea
  integrării folosește un PocketBase local separat, fără acces la baza găzduită.
  Măsurătoarea este scrisă în `Test_Output/production-calendar-summary-measurement.json`.
  Nu sunt necesare alte colecții, variabile Vercel sau configurări PocketBase.

### Citiri comune pentru operațiile workflow — 3 decembrie 2026

- `WorkflowsService.readBatch()` preîncarcă operațiile programate și comenzile
  referite de grafice în loturi de maximum 50 de ID-uri, cu cel mult două loturi
  simultane. Recordurile lipsă și rezultatele se memorează numai în cererea curentă.
  Citirile de comenzi și taskuri folosesc în continuare clientul utilizatorului.
- Workflow-urile/aliasurile cu aceeași rădăcină împart o singură promisiune de citire.
  Rezolvarea fiecărui task direct își păstrează verificarea proprie înaintea acestei
  reutilizări. Gruparea definițiilor și a surselor este făcută prin indexuri locale,
  în loc de filtrarea repetată a întregului lot pentru fiecare cartonaș.
- O comandă deja citită din listă înlocuiește recitirea individuală numai dacă
  regulile PocketBase de listare și vizualizare sunt șiruri identice și nu depind
  de `@request` în afara datelor de autentificare. Schema este verificată în cererea
  curentă. Pentru reguli diferite, Locked, dependente de query/context sau când schema
  nu poate fi verificată se păstrează citirea individuală. Nu se introduc presupuneri
  de acces pe baza rolului sau a cache-ului altui utilizator.
- O eroare 403 a colecției de taskuri nu ascunde workflow-urile independente care
  nu folosesc taskuri. Înregistrările șterse rămân marcate ca lipsă. Ordinea citirii
  vechi se păstrează în cazurile în care primul task furnizează titlul de rezervă.
- Test pe PocketBase local izolat: **25 de workflow-uri salvate, 75 de operații
  distincte → 9 cereri HTTP în total**, dintre care **2** citiri pentru operații,
  față de câte o citire pentru fiecare dintre cele 25 de grafice pe traseul anterior.
  Rezultatele complete sunt comparate cu citirile individuale. Nu este o măsurătoare
  a CPU Vercel. Detalii în `Test_Output/workflow-operation-batch-measurement.json`.
- `scripts/workflows.test.mjs` verifică și reguli list/view diferite, reguli dependente
  de query, aliasuri cu acces restrâns, refuzul colecției de taskuri, ștergeri și
  actualizări de progres între două cereri. Nu sunt necesare alte colecții, indexuri
  sau variabile de mediu. Citirile individuale/editorii își păstrează verificările.

### Rezervările de stoc din magazie și fișa comenzii — 3 decembrie 2026

- `StockReservationsProvider` folosește aceeași coadă de invalidări ca indicatorii
  calendarului: evenimentele apropiate se grupează, citirile nu se suprapun, iar
  un rezultat invalidat în timpul execuției este ignorat și reverificat. Materialele
  se cer în loturi de maximum 50, cu cel mult două loturi simultane.
- Realtime pentru materiale/formate și semnalele locale/din celelalte file pentru
  rezervări/recepții declanșează recitirea. Verificarea pentru evidențele private ale
  colegilor este la **60 de secunde**, cât aplicația este vizibilă și online.
  Revenirea în fereastră sau online reverifică datele. Regulile API private nu se
  relaxează și nu se introduce un abonament Realtime la evidențele private.
- Hook-ul rezervărilor din fișa comenzii folosește aceeași verificare la minut,
  grupare și protecție pentru cererile vechi. O schimbare publică a comenzii
  deschise este urmărită și prin Realtime; o comandă fără legătură nu declanșează
  recitirea acelui formular. Semnalele vechi, fără ID-uri, rămân acceptate.
- Contextul și obiectele materialelor își păstrează identitatea pentru rezultate
  identice. Cache-ul materialelor este numai în memorie, separat prin identitatea
  utilizatorului, cu maximum 200 de intrări sau numărul de materiale active dacă
  acesta este mai mare. Schimbarea contului ascunde imediat datele contului anterior.
- O eroare păstrează starea explicit „neverificată”; nu transformă rezervările
  necunoscute în zero sau în disponibil fals. Requesturile au limită de 20 de secunde
  inclusiv când primesc un semnal de anulare de la componentă. Nu se introduc retry-uri
  automate pentru operațiile de scriere. Validarea stocului și tranzacțiile de
  rezervare, eliberare, recepție și retur rămân pe server, fără modificări.
- Test controlat al providerului real: o oră vizibilă în repaus produce o citire
  inițială plus **60** de verificări, față de cele **240** periodice de la 15 secunde,
  pentru fiecare lot. Aceasta este reducerea frecvenței verificărilor, nu o măsurătoare
  a CPU Vercel. Evenimentele reale și revenirea în aplicație pot adăuga citiri.
- Verificare: `node --test scripts/warehouse-reservations-refresh.test.mjs` și
  suitele locale `stock-reservations.test.mjs`, `receipt-stock-transfers.test.mjs`.
  Nu sunt necesare alte colecții, variabile Vercel sau configurări PocketBase.

## Măsurători

Comparație cu sursa anterioară din punctul de revenire, pe **25 de comenzi fictive**, PocketBase local izolat, cu **8 ms latență adăugată fiecărei citiri**. Răspunsurile înainte/după au fost comparate integral:

| Indicator | Înainte | După |
| --- | ---: | ---: |
| Citiri PocketBase pentru lotul de workflow-uri | 178 | 31 |
| Timp în testul controlat | 700 ms | 90 ms |

Citirile au scăzut cu aproximativ 83%. Timpul este o măsurătoare locală controlată, nu o promisiune de timp pe Vercel/PikaPods. Numărul exact de citiri depinde și de taskuri independente, legături, numărul de operații și paginarea PocketBase.

În Chrome, cu componentele reale și servicii fictive:

- 60 de lucrări → două cereri de workflow, cel mult două simultane; primul lot devine vizibil cât timp al doilea încă se încarcă.
- 20 de consumatori ai permisiunilor → o citire, nu 20.
- Un refresh cu răspuns identic → zero randări suplimentare ale consumatorilor workflow-urilor din scenariul testat.
- 40 de evenimente succesive de comandă → o reîncărcare a utilajelor.
- 20 de editări/mutări ale celulelor obișnuite → zero reîncărcări complete ale planificărilor utilajelor.
- Progresul publicat apare imediat; revenirea după vizitarea altei grupe reutilizează cache-ul și verifică serverul; schimbarea contului elimină imediat vizualizările contului precedent.

Analiza importurilor statice arată că `jspdf`, `jspdf-autotable`, `exceljs` și `xlsx` nu mai sunt pe traseele inițiale ale ecranelor optimizate. Este o analiză de dependențe din sursă, nu o măsurătoare a dimensiunii finale a bundle-urilor de producție.

Rezultatele detaliate ale acestei sesiuni sunt în `Test_Output/performance-workflow-measurement.json`, `performance-static-imports.json` și `quick-quotes-preview/performance-browser-measurement.json`.

## Verificare

- Toate cele 43 de fișiere de teste: **438 de teste trecute**. Sunt incluse drepturi, concurență, planificare, conversii task/comandă, calcule, exporturi, aprovizionare, disponibilitate și notificări.
- Verificări în Chrome pentru loturile și cache-ul workflow-urilor, permisiuni, actualizările utilajelor, calendar/drag-and-drop/editor/ștergere, căutare și editare din tastatură, modul operator și mobil.
- Panoul real de funcții globale: salvare, reactivare, dependențe, modificări externe, erori/reîncercare și acces doar pentru citire. Exportul PDF al operatorului a fost verificat și cu bibliotecile reale: același număr de pagini și aceeași dimensiune a rezultatului pentru comanda fictivă comparată.
- ESLint: fără diagnostice suplimentare față de punctul de revenire. TypeScript: cele **27 de erori preexistente**, fără erori noi.
- Nu s-a făcut deploy și nu s-a măsurat direct infrastructura de producție.

Teste uzuale:

```powershell
cd frontend
node --test scripts/performance.test.mjs scripts/workflows.test.mjs
node --test --test-concurrency=1 (Get-ChildItem -LiteralPath scripts -Filter *.test.mjs | ForEach-Object { $_.FullName })
```

Comparația cu sursa veche, disponibilă cât timp există punctul de revenire:

```powershell
node scripts/workflows.test.mjs --measure-performance
```

## Limite și urmărire

Prima deschidere a unei lucrări necitite trebuie în continuare să obțină date autorizate. Nu afișăm progres inventat pentru a masca încărcarea. Testarea în `next dev` include și costurile compilării dezvoltării; experiența finală trebuie comparată și pe build-ul publicat, pe aceleași săptămâni și aceleași conturi.

Pentru volume mult mai mari, următoarele puncte de măsurat sunt listele complete de comenzi/planificări, paginarea cataloagelor și numărul de celule montate în calendarul pe mai multe săptămâni. Virtualizarea calendarului sau filtrarea agresivă a planificărilor nu au fost introduse: trebuie verificate separat ca să nu afecteze drag-and-drop-ul, restanțele și comenzile de pe zile nevizibile. Accesul la folderele NAS și timpul de răspuns al modelelor AI sunt trasee separate de randarea calendarului și nu pot fi eliminate prin cache-ul workflow-urilor.

Punctul de revenire: `Rollback/2026-11-24-performance/restore.ps1`. Parametrul `-CheckOnly` verifică restaurarea fără modificări. Restaurarea privește codul, nu înregistrările PocketBase.
