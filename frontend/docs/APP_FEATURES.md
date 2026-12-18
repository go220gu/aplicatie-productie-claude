# Funcții și automatizări

Panoul `/admin/features` configurează global funcțiile opționale, pentru toată firma. Este accesibil din administrarea din sidebar și din Personalizare. Meniul, ordinea și scurtăturile individuale rămân în Personalizare.

## Ce poate fi configurat

Catalogul inițial conține 17 comutatoare: instrumente din comenzi/calendar și dashboard, panoul activității colegilor, indicatorii dashboard, previzualizarea articolelor cu Ctrl, editarea din căutarea universală, probleme și blocaje, overlay-ul de verificare a problemelor, pregătirea producției, comunicarea modificărilor, recepții parțiale, rezervări, transferul recepțiilor în stoc, bara utilajelor, controlul operațiilor din calendar, ferestre separate de calendar, Browse și Explorer.

Acesta este catalogul funcțiilor opționale conectate în această etapă, nu un mecanism de restaurare a versiunilor vechi de interfață. Aspectul actual, formularele compacte, sortarea, corecțiile de erori, protecția drafturilor și integritatea datelor se păstrează. Modulele comerciale existente (AI, oferte, transport etc.) păstrează configurarea și permisiunile lor; nu sunt prezentate ca funcții dezactivate de acest catalog. Configurarea opțiunilor istorice rămase se extinde explicit, împreună cu conectarea lor efectivă, fără comutatoare decorative.

Implicit, înainte de prima salvare a configurației, toate opțiunile sunt activate. La pornire clientul așteaptă încărcarea configurației înainte de montarea ajutoarelor opționale. O eroare inițială nu activează arbitrar funcții; apare o notificare cu reîncercare. Dacă există o configurare deja încărcată, aceasta este păstrată la o eroare de reîmprospătare.

## Salvare și sincronizare

- Administratorii cu rol `admin`, contul `username=admin` și utilizatorii cu drept efectiv `zona_admin=edit` pot modifica setările. Drepturile sunt reverificate pe server pe utilizatorul autentificat, inclusiv când are mai multe roluri. Adresa de email nu acordă drepturi.
- Salvarea este explicită și cere confirmare când oprește funcții. Schimbările locale nesalvate nu afectează funcționarea aplicației.
- Alte ferestre din același browser primesc un semnal de invalidare fără date sensibile. Alte calculatoare preiau setările prin verificarea la un minut, cât pagina este vizibilă și browserul online. La revenire/focus se recitesc numai datele care nu mai sunt proaspete.
- Dacă formularul unui administrator este deschis când altcineva salvează, modificările lui nu sunt suprascrise. Este afișată existența versiunii noi, cu posibilitate de reîncărcare. Serverul refuză o salvare pe o versiune veche.
- O eroare de salvare păstrează draftul configurării. Dacă răspunsul s-a pierdut după salvare, reîncărcarea arată versiunea persistată; repetarea nu suprascrie o versiune mai nouă.

Panoul folosește `/api/app-features`, cu autentificare, verificarea originii, răspunsuri `no-store` și validarea listei complete de valori booleene. Configurația este în colecția privată existentă `workflow_issue_commits`, înregistrare `app-features:state`, cu versiune, autor și dată. Gărzile `app-features:guard` serializează salvările simultane prin Batch API.

### Citire comună pentru configurarea interfeței

- Providerul global folosește `GET /api/app-features?runtime=1`: o singură autentificare a utilizatorului și a serverului pentru opțiuni, aspectul efectiv al contului și accesul său la ajustarea progresului. Panourile de administrare păstrează endpointurile și validările existente pentru citire/editare.
- Aspectul și accesul la progres nu mai au timere independente la 30 de secunde și nu sunt recitite după fiecare modificare de workflow. În repaus, cele trei mecanisme trec de la aproximativ 360 la 60 de cereri/oră/filă, în afara încărcării inițiale, salvărilor și erorilor temporare.
- Cât o funcție este dezactivată, nu se încarcă datele sale suplimentare de prezentare. Drepturile comune necesare unui alt modul activ sunt în continuare verificate.
- Cache-ul este numai în memoria providerului autentificat, separat de fiecare cont. Nu se persistă profiluri sau drepturi în localStorage; acolo sunt doar semnale de invalidare. Logout-ul invalidează răspunsurile întârziate. Răspunsurile HTTP rămân `no-store`.
- Salvarea opțiunilor, aspectului sau accesului la progres invalidează imediat cache-ul local și notifică celelalte file. Un cache încă proaspăt este reutilizat la focus, evitând apeluri duble la revenire în pagină.
- O eroare de fonturi nu blochează încărcarea funcțiilor firmei; ultimul aspect al aceluiași cont poate fi păstrat. Un acces la progres neverificat nu activează editarea. Verificarea globală eșuată poate fi reluată la 15 secunde; verificările periodice sunt suspendate în fundal/offline.
- Moștenirea aspectului personal/global reutilizează accesul deja verificat numai în cererea curentă. Nu există un cache comun de autorizare între utilizatori. Salvările continuă să verifice pe server drepturile, activarea funcției și versiunile concurente.

Verificări: `node --test scripts/settings-refresh.test.mjs scripts/ui-typography.test.mjs`; regresia API și a aspectului personal/global: `node scripts/app-features.test.mjs` și `node scripts/mobile-procurement.test.mjs`, pe PocketBase izolat în `Test_Output`. Nu sunt necesare alte colecții sau variabile de mediu.

Nu sunt necesare colecții, câmpuri sau variabile Vercel noi față de instalarea etapelor precedente. Sunt necesare accesul server PocketBase și Batch API deja configurate. Configurarea nu este în JSON-ul global de preferințe `app_settings.comenzi_defaults`, astfel încât o salvare independentă a logo-ului, monedei sau personalizării nu o poate suprascrie.

## Dependențe și date existente

Overlay-ul problemelor depinde de modulul Probleme și blocaje. Comunicarea reviziilor depinde de pregătirea producției. Transferurile în magazie depind de recepții. Alegerea subfuncției rămâne memorată când părintele este oprit; panoul arată motivul suspendării. Reactivarea părintelui restabilește alegerea anterioară.

Dezactivarea nu șterge sau modifică recepții, stocuri, rezervări, probleme, confirmări, programări, notificări ori căi. Nu marchează automat o problemă ca verificată sau rezolvată. Oprirea barei utilajelor ascunde bara din calendarul principal; programările și modul operator sunt păstrate. Oprirea ferestrelor separate elimină comenzile de deschidere, fără să închidă forțat ferestre deja deschise. Oprirea Browse/Explorer păstrează câmpurile de cale și completarea manuală.

Rezervările existente continuă să protejeze stocul chiar dacă interfața rezervărilor este oprită. Serverul păstrează citirile necesare verificărilor și selectorului de destinație pentru recepții. Un transfer nu poate ignora o rezervare prin oprirea comutatorului. Corecțiile, istoricul, gărzile tranzacționale, precizia și validările nu sunt configurabile.

API-urile de recepții, transferuri, rezervări, confirmări, notificări de revizie și probleme verifică opțiunile pe server, independent de ascunderea butoanelor. Verificarea este la intrarea cererii; o cerere deja autorizată și pornită nu este anulată retroactiv. Comutatoarele de prezentare (de exemplu bara utilajelor și editarea rapidă din calendar) controlează interfața și nu înlocuiesc drepturile PocketBase ori API. Funcțiile nu constituie un sistem de licențiere sau de securizare a accesului direct la PocketBase.

Urmărirea reviziilor nu începe capturi noi cât funcția este oprită. Coada existentă cu identificatori este păstrată și reîncercată la reactivare. Modificările efectuate deliberat în perioada opririi nu sunt reconstruite retroactiv. Panoul de pregătire rămâne utilizabil dacă doar comunicarea reviziilor este oprită.

## Extindere și verificare

O funcție viitoare se adaugă în `lib/appFeatures.ts`, cu grup, explicație și dependențe. Componentele folosesc `FeatureGate`/`useAppFeature`, iar operațiile server folosesc `enforceAppFeature`. Timerele, subscrierile și urmăririle SDK trebuie de asemenea suspendate; ascunderea unui buton singură nu este suficientă pentru un proces automat.

Testele folosesc PocketBase 0.40.6 local izolat și Chrome cu servicii fictive. Acoperă roluri multiple, valori implicite, salvare simultană, dependențe, protecția endpoint-urilor, păstrarea evidențelor, reactivare, erori de salvare, reîncărcare, actualizări externe, panoul mobil și cont fără drept de administrare. Nu s-a modificat baza găzduită și nu s-a făcut deploy.

Punct de revenire al codului: `Rollback/2026-11-17-app-features`. Configurarea globală salvată rămâne în PocketBase dacă revii la codul precedent și este reluată dacă reactivezi această implementare ulterior. Versiunea precedentă a codului nu citește comutatoarele.
