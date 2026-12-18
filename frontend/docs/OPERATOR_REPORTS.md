# Semnalări și mențiuni de la operatori

## Activare pe PocketBase 0.40.6

1. În PocketBase, deschide importul colecțiilor și încarcă `pocketbase/operator-reports/collections.json` (folderul `pocketbase` este în rădăcina proiectului, lângă `frontend`).
2. Selectează **Merge with the existing collections**. Previzualizarea trebuie să arate numai adăugarea colecției `operator_reports` (sau completarea ei dacă există). Dacă apar ștergeri ale altor colecții, anulează importul.
3. Colecția are câmpurile `reporter` (Text), `target` (Text), `status` (Select: new/resolved/not_needed), `submitted` (Text), `revision` (Number), `data` (JSON) și `images` (File, maximum 6, Protected).
4. Toate regulile API ale colecției trebuie să rămână **Locked**, nu Public. Accesul este mediat exclusiv de API-ul aplicației.
5. Se reutilizează colecția privată `workflow_issue_commits` și **Batch Web API**, deja folosite la probleme și workflow. Nu șterge și nu recrea acea colecție.
6. Nu sunt necesare alte variabile Vercel. API-ul folosește accesul server existent la PocketBase; cheia/parola tehnică nu ajunge în browser. Publică versiunea nouă prin procedura obișnuită.

Codul nu creează sau modifică automat schema PocketBase.

## Configurare și utilizare

1. În aplicație: **Administrare → Utilizatori → Semnalări și mențiuni**.
2. Bifează persoanele care pot verifica semnalările și apasă **Salvează accesul**. Bifează-te și pe tine dacă dorești acces. Dreptul de administrare permite configurarea; nu acordă implicit drept de vizualizare a semnalărilor.
3. Reîncarcă pagina Calendar. Pe bara de sus apare **Semnalări**, cu numărul semnalărilor active.
4. Operatorul intră în **Mod hală → Semnalează / mențiune**, sau deschide direct `/semnaleaza`. Alege lucrarea, adaugă opțional fotografii și scrie/dictează textul, apoi trimite.
5. Lista include comenzile active în care este inclus printr-un tag personal, prin apartenența la un utilaj/departament sau prin utilajele atribuite contului. Include și taskurile fără comandă de pe utilajele sale. Căutarea este paginată; nu se descarcă toate comenzile.
6. În calendar, deschide semnalarea, verifică fotografiile și alege **Rezolvată** sau **Nu este necesară**. Elementul dispare din lista activă și rămâne în Istoric cu numele persoanei care l-a verificat și data.

În fișa comenzii, în zona **Comentarii & Fișiere**, butonul **Istoric semnalări** afișează toate semnalările trimise pentru acea comandă, inclusiv cele active și închise. Sunt păstrate textul, fotografiile, autorul, data și decizia de verificare. Apar și semnalările deja existente, fără migrare sau import suplimentar. Accesul rămâne limitat la utilizatorii bifați în administrare și necesită și acces la comanda respectivă; conținutul privat nu este copiat în comentariile generale. Semnalările taskurilor fără comandă rămân în panoul general de semnalări.

Semnalarea nu schimbă statusul/progresul comenzii, nu înlocuiește mențiunile existente și nu creează automat un blocaj. Panoul nu adaugă automat reguli push sau overlay-uri în vechiul sistem de notificări.

## Confirmarea rezolvării către autor

La **Rezolvată**, autorul primește o notificare în clopoțel, cu lucrarea și numele persoanei care a rezolvat mențiunea. Notificarea deschide `/semnaleaza/<id>`, o pagină mobilă de consultare cu textul original, fotografii, rezultat și data verificării. Autorul poate consulta numai propriile semnalări, chiar dacă nu este bifat între verificatori; nu primește acces la lista celorlalți sau drept de închidere. Se păstrează accesul verificatorilor desemnați.

Decizia și notificarea din colecția existentă `notificari` sunt salvate în același Batch: dacă notificarea eșuează, semnalarea rămâne activă. Guard-ul de revizie și identificatorul determinist al notificării împiedică duplicarea la reîncercări. Dacă autorul a fost șters din aplicație, decizia poate fi salvată fără notificare. **Nu este necesară** nu trimite această confirmare. Mențiunile închise anterior acestei modificări nu generează retrospectiv notificări.

Notificarea în aplicație nu necesită o regulă nouă. Push-ul pentru aplicația închisă urmează mecanismul existent: regula activă **Push pentru alertele existente (probleme, utilaje, stoc)**, serviciul cron funcțional și dispozitivul conectat pentru push. Nu se activează automat acea regulă și nu se introduc timere noi. Nu este necesar un import PocketBase suplimentar.

## Acces rapid Android

Manifestul PWA conține scurtătura roșie **Semnalează / mențiune**, care deschide direct `/semnaleaza`. După publicare și actualizarea aplicației instalate, ține apăsat pe pictograma aplicației pentru a vedea scurtătura. Unele launchere permit tragerea acesteia separat pe ecranul principal. Apariția și posibilitatea de a o fixa depind de browser/launcher; actualizarea scurtăturilor PWA poate întârzia.

În Mod hală există și un buton roșu mare, disponibil imediat după actualizarea paginii. Acesta este un acces rapid web, **nu un widget Android redimensionabil**. Pentru un widget nativ este necesar un APK separat, care nu face parte din această etapă.

## Fotografii, dictare și fiabilitate

- Maximum 6 fotografii; captură cu camera sau selecție multiplă din galerie/fișiere. Se comprimă în browser la JPEG, maximum 550 KB/fotografie, înainte de upload. Limita totală a formularului este 3,8 MB, sub limita de payload Vercel.
- Originalele HEIC necesită suport de decodare în browser; dacă nu sunt acceptate, folosește JPEG/PNG. Imaginile sunt salvate în PocketBase; încărcarea lor consumă spațiu pe PikaPods.
- Imaginile sunt protejate; tokenurile de fișiere sunt folosite exclusiv pe server. Utilizatorii selectați le pot descărca prin API; autorul poate descărca numai imaginile propriei semnalări. O imagine deschisă separat/descarcată de un utilizator autorizat nu poate fi revocată retroactiv din calculatorul lui.
- Microfonul folosește recunoașterea vocală a browserului, în română, similar mecanismului existent. Permisiunea pentru microfon și suportul browserului sunt necesare; serviciul de dictare al browserului poate transmite audio furnizorului său. Microfonul tastaturii telefonului rămâne alternativă. Nu se salvează înregistrări audio în aplicație.
- La eroare de trimitere, formularul și fotografiile rămân în pagina deschisă. Reîncercarea aceleiași cereri nu creează duplicate. Nu există coadă offline sau persistență a pozelor după închiderea/reîncărcarea paginii; se confirmă trimiterea numai după salvarea efectivă.
- Verificarea simultană de către doi colegi folosește un guard tranzacțional: nu se suprascriu deciziile fără avertisment.
- Contorul se reconciliază la 60 de secunde numai când Calendar este vizibil și browserul este online, precum și la revenirea în pagină. Există și Reîncarcă manual. Nu se adaugă procese cron sau polling global în fundal. Lista se citește la deschidere/reîncărcare, iar fotografiile numai la deschiderea unui element.

## Validare locală

`node --test scripts/operator-reports.test.mjs` din `frontend` pornește un PocketBase 0.40.6 izolat, cu date fictive. Verifică importul Merge fără pierderea colecțiilor existente, atribuirea comenzilor/taskurilor, drepturile de acces, protecția imaginilor, validarea multipart, retry idempotent, verificarea concurentă, istoricul și revocarea accesului. Nu accesează baza firmei.

Test manual recomandat: operatorul trimite o semnalare cu două fotografii și dictare; un utilizator selectat o vede în Calendar și o închide; un utilizator nebifat nu vede butonul și nu poate cere datele prin API. Verifică separat camera, dictarea și scurtătura pe dispozitivele reale.
