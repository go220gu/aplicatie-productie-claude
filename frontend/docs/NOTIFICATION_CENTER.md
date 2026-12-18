# Centrul de notificări V2

Modulul nou este în **Administrare → Notificări**. Se configurează global, cu drept de administrare verificat pe server. Pagina veche rămâne la `/admin/notificari/legacy`, pentru tranziție. Nu s-au modificat automat baza firmei, cheile sau programarea Vercel.

## Ce oferă

- Reguli active/inactive, titlu și mesaj cu variabile, destinatari individuali sau dinamici, sunet solicitat și push opțional. Notificarea normală se păstrează și în aplicație.
- Editor separat: eveniment → condiții TOATE/ORICARE → destinatari și mesaj. Nu execută cod JavaScript, SQL sau expresii introduse de utilizator.
- Alerte zilnice pentru comenzi, cu oră și zile ale săptămânii în `Europe/Bucharest`; funcționează și la schimbarea orei. Se trimit la prima verificare după ora aleasă, cel mult o dată pe regulă/comandă/zi. Adaugă condiții pentru statusurile active dacă nu vrei să incluzi comenzi livrate/anulate.
- Test către propriul cont și toate dispozitivele sale, indiferent de destinatarii configurați. Testul funcționează înaintea activării pentru firmă, după activarea serverului V2. Nu golește coada altor destinatari când centrul este pus pe pauză.
- Jurnal pentru mesajul salvat în aplicație și fiecare dispozitiv push, încercări, erori, abonamente expirate și confirmări de afișare/deschidere. „Acceptată de serviciul push” nu înseamnă că telefonul a afișat-o.
- Recipienții operatori se rezolvă atât prin `assigned_machines`, cât și prin `global_tags.linked_operators → tag de persoană → user_associated`. Administratorii sunt recunoscuți și când au mai multe roluri.

## Temporizare după ultima salvare

În **Reguli → Editează logica**, câmpul **Așteaptă după ultimul eveniment (minute)**
acceptă 0–1440 minute întregi. `0` păstrează trimiterea imediată. Pentru aprovizionare,
setează `3`, apasă **Păstrează în configurare**, apoi **Salvează configurația**.

Fiecare nou eveniment acceptat pentru aceeași regulă, comandă și tip de eveniment
înlocuiește fereastra anterioară, inclusiv dacă salvează alt coleg. Alte comenzi
și alte reguli au temporizări independente. Reîncercarea aceluiași eveniment nu
resetează intervalul. La final se folosesc datele curente ale comenzii, ultimul autor
și destinatarii actuali ai regulii; condițiile sunt reverificate. Nu este un sumar
al tuturor mesajelor sau al tuturor autorilor din interval.

Temporizarea este persistentă în `notification_outbox`, folosind înregistrări
`cursor` și preluare tranzacțională. Nu necesită colecții/câmpuri noi, timer în browser,
serviciu plătit nou sau alte variabile de mediu. Jobul server deja configurat trebuie
să continue să apeleze ruta cron. Cu verificare la fiecare minut, livrarea are loc la
prima rulare după expirarea intervalului, deci nu se promite secunda exactă; volumele
mari sau erorile temporare pot adăuga întârziere. Recuperarea din aplicația deschisă
folosește același mecanism când cronul nu este disponibil.

În **Livrări** apar și ferestrele care așteaptă, cu canalul **Temporizare** și ora
de la care devin eligibile. Pregătirea eșuată temporar se reîncearcă; un eșec definitiv
poate fi reluat de administrator. Un eveniment mai nou suprimă inclusiv mesajele
pregătite dar încă nelivrate ale ferestrei vechi. O notificare deja livrată rămâne
validă: o salvare ulterioară începe un interval nou. Dezactivarea/ștergerea regulii
sau oprirea temporizării anulează ferestrele ei încă neexpediate. Schimbarea numărului
de minute se aplică evenimentelor noi; intervalele deja începute își păstrează durata.

Testul **Testează pe contul meu** rămâne imediat. Alertele zilnice programate și
regula sistemelor existente nu folosesc această opțiune, pentru a păstra mecanismele
lor de programare și confirmare obligatorie.

Rolurile/destinatarii sunt reuniți prin ID de utilizator: administrator + aprovizionare
+ selectare explicită + autor înseamnă un singur mesaj în aplicație pentru evenimentul
și regula respectivă. Două salvări distincte sau două reguli distincte pot genera
mesaje separate; push-urile către dispozitive diferite sunt livrări ale aceluiași mesaj.

## Instalare PocketBase 0.40.6

1. Fă backup din PocketBase.
2. Importă `pocketbase/notification-center/collections.json` prin **Merge with the existing collections**. Previzualizarea trebuie să adauge numai:
   - `notification_center_config`: configurație și protecție împotriva salvărilor simultane;
   - `notification_devices`: abonamente native Web Push, asociate utilizatorului autentificat;
   - `notification_outbox`: mesaje de trimis, identificatori de deduplicare, confirmări și cursoare de procesare.
3. **Anulează dacă importul propune ștergeri.** Nu folosi un import care înlocuiește schema întregii baze. Fișierul include identificatori de colecții și câmpuri, necesari și pentru validarea din panoul de administrare. Dacă ai încărcat versiunea inițială și vezi „Invalid collections configuration”, apasă **Clear**, apoi **Load from JSON file** și selectează din nou fișierul corectat.
4. Toate regulile API ale celor trei colecții trebuie să rămână **Locked (`null`)**. Browserul nu primește endpointurile, cheile de abonament sau acces direct la coadă. Accesul este verificat prin API-ul serverului.
5. **Batch Web API** trebuie activat. Este folosit pentru preluarea exclusivă a unei trimiteri și pentru salvarea configurației.
6. Panoul verifică existența câmpurilor și regulile Locked. Dacă după import apar doar `id` și `created`, reimportă fișierul complet cu Merge, fără să ștergi înregistrările.

Se reutilizează colecția `notificari` pentru istoricul vizibil și sistemele existente de probleme/utilaje. Confirmările obligatorii și overlay-urile lor rămân independente. Deschiderea unui push **nu** apasă „Confirm” și nu închide un blocaj.

## Configurare server / Vercel

Sunt necesare variabilele deja folosite pentru accesul serverului la PocketBase:

- `POCKETBASE_URL` sau `NEXT_PUBLIC_POCKETBASE_URL`;
- `POCKETBASE_ADMIN_EMAIL` și `POCKETBASE_ADMIN_PASSWORD` — numai pe server.

Pentru modulul nou:

- `NOTIFICATIONS_V2_ENABLED=true` — activează mecanismul nou și retrage endpointurile vechi de trimitere/test. Fără această variabilă, sistemul existent rămâne disponibil.
- `NEXT_PUBLIC_VAPID_PUBLIC_KEY` și `VAPID_PRIVATE_KEY` — o pereche validă pentru native Web Push. Cheia privată nu primește prefixul `NEXT_PUBLIC_`. Păstrează perechea existentă dacă este validă; schimbarea ei cere reactivarea dispozitivelor.
- `VAPID_SUBJECT` — contact `mailto:...` sau URL HTTPS al firmei; poate folosi `NEXT_PUBLIC_APP_URL` dacă acesta este configurat corect.
- `CRON_SECRET` — secret aleator de minimum 32 caractere, utilizat de programator.

Nu sunt necesare Firebase/Firestore/OneSignal pentru traseul nou. Abonamentele vechi nu se convertesc automat: fiecare coleg activează dispozitivul din clopoțel. Serviciul worker nou nu cache-uiește paginile aplicației.

### Jobul de fundal este obligatoriu pentru funcționare cu aplicația închisă

Apel autorizat:

```text
GET https://domeniul-aplicatiei/api/notification-center/cron
Authorization: Bearer <CRON_SECRET>
```

Frecvență recomandată: la fiecare minut. Nu pune secretul în URL și nu îl trimite în chat.

Vercel Pro permite cron la minut; Hobby limitează cron-urile tradiționale la o execuție pe zi, cu precizie redusă. Pe Hobby, acest cron zilnic nu este suficient pentru alerte prompte; trebuie ales un programator extern care poate trimite antetul Authorization, sau o infrastructură/plan potrivit. Vezi [limitele oficiale Vercel](https://vercel.com/docs/schedules/cron-jobs/usage-and-pricing). Nu s-a adăugat automat un `vercel.json` care ar putea bloca publicarea pe Hobby.

Pentru un proiect unde frecvența la minut este permisă, configurația cron poate include:

```json
{"crons":[{"path":"/api/notification-center/cron","schedule":"* * * * *"}]}
```

Cron-ul procesează pe loturi, reia trimiterile și alertele programate și verifică notificările durabile ale subsistemelor existente. Ultima execuție confirmată apare în panou. Cu aplicația deschisă există și verificare periodică plus realtime pentru inbox; acestea nu înlocuiesc jobul de fundal.

### Sincronizare optimizată și rezervă pentru cron

- Inboxul se actualizează prin PocketBase Realtime, la revenirea în aplicație și la mesajele service worker-ului. Evenimentele apropiate sunt comasate, iar citirile concurente nu rulează în paralel.
- Verificarea periodică a inboxului rulează la **60 de secunde**, numai cu pagina vizibilă și browserul online, în loc de două cereri la fiecare 15 secunde.
- Răspunsul autentificat al inboxului include `cronHealthy`, calculat pe server din ultima execuție reușită a cron-ului. Dacă aceasta este mai recentă de **3 minute**, browserul nu mai apelează workerul `pulse`.
- Dacă heartbeat-ul lipsește sau este mai vechi, verificarea browserului poate executa workerul de rezervă. După procesarea unor notificări, inboxul este recitit. Această rezervă nu actualizează heartbeat-ul cron-ului și nu înlocuiește jobul extern când aplicația este închisă.
- Serverul verifică heartbeat-ul și pe `pulse`, pentru a opri procesarea redundantă inclusiv din file deschise pe versiuni vechi. Apelurile vechilor file dispar după reîncărcarea lor.
- Evenimentele și testele continuă să trimită imediat; livrarea push, retry-ul durabil, alertele programate și confirmările obligatorii sunt păstrate.
- Nu sunt necesare alte colecții, variabile Vercel sau modificări la cron. Păstrează frecvența acestuia la un minut.

Verificări locale: `node --test scripts/notification-sync.test.mjs` folosește doar simulări în memorie; `node scripts/notification-center.test.mjs` rulează regresia pe PocketBase izolat în `Test_Output`, fără datele firmei și fără trimiteri push reale.

## Activare și testare pe telefon

1. Deschide panoul și verifică starea serverului, a push-ului și ultimul cron.
2. Adaugă exemplele sau deschide **Editor logic · notificare nouă**. Exemplele vin dezactivate. Verifică destinatarii, statusurile și condițiile, apoi salvează configurația.
3. Pentru notificările existente de probleme, utilaje și stoc, activează regula separată **Push pentru probleme, utilaje și alerte de stoc**. Aceasta păstrează destinatarii și logica lor existente și controlează doar push-ul. Nu înlocuiește confirmările obligatorii.
4. Pe fiecare dispozitiv: clopoțel → **Activează pe acest dispozitiv**. Solicitarea permisiunii se face numai după apăsare.
5. Pe iPhone/iPad: iOS/iPadOS 16.4 sau mai nou, Safari → Partajare → Adaugă pe ecranul principal; deschide aplicația din pictogramă și apoi activează notificările. [Cerințele WebKit](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/).
6. Administratorul apasă **Testează pe contul meu**. Testează cu aplicația deschisă, apoi în fundal și cu ecranul blocat. Compară stările din jurnal.
7. Activează centrul pentru firmă numai după verificarea regulilor și a livrării. Fiecare coleg trebuie să acorde permisiunea pe dispozitivele sale; administratorul nu poate acorda permisiunea în numele lor.

Sunetul în aplicație necesită o interacțiune care permite audio. În fundal, browserul și iOS/Android decid sunetul final; modul silențios, Focus/Nu deranja, lipsa conexiunii sau restricțiile sistemului nu pot fi ocolite. Nu există garanție absolută de livrare instantanee. Istoricul salvat în aplicație este canalul durabil.

## Fiabilitate și limite practice

### Panoul de la clopoțel

- Curățarea unui istoric mare afișează progresul și continuă pe pagini de 10; scrierile sunt împărțite în loturi de maximum 5, respectând și limita Batch Web API configurată în PocketBase. Există o pauză de 250 ms între pagini. Întreruperile temporare sunt reîncercate de maximum 3 ori, după 1, 2 și 4 secunde; validarea datelor și lipsa accesului nu sunt reîncercate automat.
- Pentru „Curăță toate”, limita temporală este stabilită pe server înainte de prima scriere și rămâne aceeași la reluări, indiferent de ceasul telefonului. Notificările sosite ulterior nu sunt curățate. Dacă Batch API este dezactivat sau respinge lotul cu 400/404/413, curățarea încearcă actualizări individuale pe aceleași înregistrări ale utilizatorului. O notificare veche care nu mai trece validarea PocketBase produce un mesaj cu etapa, codul și numele câmpurilor semnalate; nu se modifică automat conținutul ei pentru a ocoli validarea. Curățarea nu mai citește configurația regulilor de livrare și se oprește dacă se schimbă contul autentificat.
- Evenimentele de citire/curățare a notificărilor obișnuite nu mai reîncarcă alertele utilajelor sau reviziile de producție. Evenimentele relevante sunt filtrate și comasate, cu maximum o citire activă și o continuare. Astfel, un istoric mare nu produce câte o cerere API pentru fiecare notificare curățată în fiecare cont conectat.
- Nici simpla citire/curățare a unei notificări de revizie nu reîncarcă reviziile neconfirmate. Confirmarea explicită, identificată prin `production_revision_ack=1`, continuă să actualizeze indicatorii și lista de confirmări.

- Panoul compact se deschide lângă clopoțelul apăsat, fără blur sau blocarea paginii. Se închide cu Escape, prin butonul X sau prin click în afară.
- Notificările aceleiași comenzi sunt grupate împreună, inclusiv cele din estimări și aprovizionare. Grupul arată numărul comenzii, clientul și titlul, când comanda este accesibilă utilizatorului.
- **Curăță toate**, butonul X al grupului și **Curăță selectate** marchează notificările ca citite; nu le șterg definitiv. Curățarea unui grup include și notificările mai vechi ale comenzii, din paginile care nu sunt încă afișate.
- Fila **Istoric** păstrează și notificările curățate, cu **Încarcă mai vechi** pentru paginare. Panoul activ încarcă cele mai recente 100 de notificări necitite; curățarea tuturor parcurge și înregistrările mai vechi.
- Alertele de probleme/utilaje care necesită confirmare obligatorie nu pot fi confirmate prin curățarea notificărilor.
- Activarea dispozitivului este disponibilă din butonul cu opțiuni de lângă titlul panoului. Nu sunt necesare colecții sau variabile noi pentru acest panou.

- Butonul **Preia regulile vechi** copiază regulile compatibile în configurarea nesalvată. Ele vin dezactivate; verifică destinatarii și condițiile înainte de salvare și activare. Regulile incompatibile sunt raportate, fără a fi schimbate în sistemul vechi.
- Dezactivarea sau ștergerea unei reguli oprește și trimiterile ei încă neexpediate. Mesajele deja salvate în inbox rămân în istoric.
- Evenimentele din interfață sunt păstrate în IndexedDB înaintea cererii. Reîncercarea refolosește același ID. Pentru trimiterea imediată, serverul îngheață valorile și destinatarii evenimentului; pentru temporizare păstrează contextul original și reevaluează comanda și destinatarii după interval. Dacă un eveniment este respins definitiv, nu blochează evenimentele următoare; poate fi reîncercat sau abandonat explicit din clopoțel.
- Salvarea lucrării și notificarea sunt operații distincte în codul existent. Dacă aplicația se închide înaintea confirmării serverului, evenimentul local va fi reluat la revenirea pe același cont/dispozitiv. Nu se pretinde o tranzacție unică pentru toate salvările istorice ale aplicației.
- După confirmarea serverului, trimiterea rămâne în PocketBase și poate fi reluată fără browserul expeditorului. Procesele concurente folosesc preluare tranzacțională și o perioadă de recuperare pentru un proces întrerupt.
- Erorile temporare au pauze progresive; după opt încercări se afișează eșecul și o acțiune manuală de reîncercare. Abonamentele 404/410 sunt dezactivate.
- Confirmările de afișare/deschidere sunt semnate și legate de destinatar și dispozitiv. O nouă încercare folosește același tag pe telefon, reducând dublurile vizibile. Se pot produce retransmiteri dacă un serviciu acceptă mesajul, dar răspunsul se pierde.
- Deconectarea contului dezactivează abonamentul nativ al acestui browser și cere dezactivarea înregistrării serverului, pentru a evita notificările altui cont pe un dispozitiv partajat.
- Nicio notificare push reală și nicio bază a firmei nu sunt folosite de testele automate.

Verificări locale: `node frontend/scripts/notification-center.test.mjs`, plus testele de service worker și scenariile Chrome cu servicii fictive din `Test_Output`.
# Optimizarea verificărilor de fundal — 3 decembrie 2026

Regulile din centru și alertele obligatorii de utilaje/probleme/producție au responsabilități distincte. O singură regulă activă nu dezactivează confirmările obligatorii ale celorlalte module.

- Cozile obligatorii folosesc Realtime și o reconciliere la 60 de secunde, doar în pagini vizibile și cu conexiune. La revenirea în pagină sau online se recuperează starea. Cererile suprapuse se grupează; răspunsurile de după demontare/schimbarea contului sunt ignorate.
- Dialogul de confirmare a modificărilor de producție, istoricul lor, lista problemelor și situația confirmărilor unei probleme folosesc același mecanism, în locul verificărilor la 15–30 de secunde. Actualizările Realtime și acțiunile explicite continuă să actualizeze datele fără a aștepta minutul următor.
- Verificarea confirmărilor problemelor scade de la 240 la 60 cereri periodice/oră/fereastră; cea a modificărilor de producție de la 120 la 60. Evenimentele relevante continuă să actualizeze imediat interfața, cu debounce de 180 ms.
- Mentenanța problemelor păstrează reconcilierea la un minut și protecția comună împotriva procesării simultane. Nu mai solicită separat `/health` la fiecare minut; diagnosticul explicit rămâne disponibil. Taburile ascunse nu pornesc sincronizări de surse.
- Noul centru nu mai citește inboxul ca reacție la Realtime cât timp tabul este ascuns/offline. Push-ul serverului și confirmările service worker-ului rămân independente.
- Evenimentele fără reguli active se opresc pe server după autentificare și validarea tipului/identificatorilor. Nu încarcă datele comenzii, nu rezolvă destinatarii, nu salvează cadre goale și nu pornesc livrarea. Decizia folosește configurația curentă de pe server, fără liste locale expirate care ar putea pierde notificări după activarea unei reguli.
- Fazele cronului împart aceeași configurație numai în interiorul cererii curente. Nu există cache comun pentru datele sau drepturile utilizatorilor. Interogările care nu folosesc numărul total de rezultate omit calculul lui; curățarea verificărilor vechi folosește un batch.
- Expeditorii vechi rămân blocați de `NOTIFICATIONS_V2_ENABLED=true`. Un eșec al încărcării centrului nu activează automat înregistrarea push veche.

Nu este necesară modificarea colecțiilor, cheilor sau frecvenței cronului. Schimbările intră în producție după publicare și reîncărcarea aplicației pe dispozitive. Procentele de mai sus descriu numărul cererilor periodice, nu o reducere măsurată a Active CPU.

Verificări: `notification-refresh.test.mjs`, `notification-sync.test.mjs`, `notification-center.test.mjs`; integrare pe PocketBase local izolat pentru probleme și blocaje, modificări de producție și confirmări. Testele acoperă recuperarea după ascundere/offline, concurența, anularea răspunsurilor vechi, lipsa procesării evenimentelor dezactivate, temporizările, deduplicarea și autorizarea.

