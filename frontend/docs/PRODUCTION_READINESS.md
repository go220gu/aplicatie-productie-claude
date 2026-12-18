# Pregătire producție — rezumat, confirmări și comunicarea modificărilor

Panoul se află în **Comenzi → fișa comenzii → Producție**, înaintea controalelor existente. Centralizează dovezile disponibile și confirmările echipei. Lansarea în producție rămâne disponibilă.

## Informații afișate

- **Fișiere:** prelucrare (`manual_path`, exact câmpul afișat în Fișiere) și print (`path_nas_print`). Calea NAS veche (`path_nas`) nu completează automat indicatorul pentru prelucrare. Arată dacă este completată calea; existența, conținutul și versiunea fișierelor trebuie verificate de echipă. Ștergerea unei căi este reflectată și la actualizări în timp real.
- **Consumuri:** articolele din `estimari_articole`, variantele `estimari.selectata=true` asociate lor, pozițiile din `json_materiale` și `json_ambalare`. Variantele neselectate și cele ale altor comenzi sunt excluse. Articolele fără variantă selectată sunt vizibile prin raportul selectate/total; mai multe selecții pentru același articol sunt semnalate, fără alegere automată.
- **Aprovizionare:** rezumatul listei existente `comenzi.necesar_aprovizionare`. „Comandat” și „în stoc” rămân distincte. Acestea sunt stările declarate ale necesarului, fără verificare de stoc fizic, rezervări sau recepții parțiale. Consumurile estimate și necesarul existent sunt prezentate separat; nu se transferă și nu se însumează automat.
- **Detalii și flux:** detaliile și articolele din fișa comenzii, numărul etapelor declarate terminate și etapele oprite. Controalele existente se accesează prin „Actualizează fluxul”. Panoul nu presupune că toate cele patru etape sunt necesare pentru fiecare proiect.
- **Probleme:** problemele active asociate comenzii din `workflow_issues`, plus semnalele pe utilaje care nu au încă o problemă centralizată corespondentă. O problemă și semnalul ei nu sunt numărate de două ori.

Fișierele, detaliile, articolele și fluxul urmăresc formularul curent, inclusiv editările nesalvate; acest lucru este indicat în panou. Consumurile, necesarul și problemele provin din datele salvate. Navigarea spre alte pagini păstrează avertizarea existentă pentru editări nesalvate. Schimbarea filelor din aceeași fișă păstrează editorii și valorile introduse.

## Confirmări explicite

Zona „Confirmări echipă” are trei secțiuni: **Fișiere**, **Detalii tehnice**, **Materiale**. Pentru fiecare, un coleg cu drept de editare a fișei sau calendarului poate alege „Confirmă” sau „Nu este necesar”. Sunt afișate numele colegului și momentul acțiunii. „Retrage” revine la Neconfirmat, cu confirmare explicită și păstrarea acțiunii în istoric. Colegii cu drept de vizualizare văd confirmările și istoricul fără acțiuni de modificare.

Confirmările se referă la datele **salvate**. Editările nesalvate dezactivează acțiunile și afișează un mesaj pentru salvarea comenzii. După salvare, butonul de reverificare poate fi folosit imediat.

Serverul calculează semnături pentru datele relevante fiecărei secțiuni:

- Fișiere: exact căile vizibile de prelucrare și print, fără fallback la vechea `path_nas`.
- Detalii tehnice: titlul, descrierea, liniile comenzii, grafică/proiectare/DTP, articolele și procesele variantelor selectate.
- Materiale: tirajele articolelor, materialele/ambalarea variantelor selectate și necesarul/starea de aprovizionare.

La modificarea datelor relevante, atât Confirmat cât și Nu este necesar devin **Necesită reverificare**. Confirmarea veche rămâne vizibilă și poate fi refăcută. Modificarea doar a prețurilor uzuale (`pret_unitar`, `pret_magazie`, `total_cost`, `moneda`, `pret_format`, `pret_total`) nu invalidează confirmările consumurilor. Schimbarea versiunii selectate, cantității, formatului sau disponibilității declarate a materialelor cere reverificare.

Semnăturile detectează modificările datelor din aplicație. Schimbarea conținutului fișierelor de pe server, la aceeași cale, necesită verificare de către echipă; aplicația nu inspectează automat fișierele din Explorer.

Autorul și data sunt stabilite pe server. API-ul verifică drepturile tuturor rolurilor utilizatorului, accesul la comandă, revizia și semnătura sursei. Salvarea stării curente, istoricului și protecției de concurență se face într-un lot atomic PocketBase. Două confirmări simultane pentru aceeași secțiune nu se suprascriu: una reușește, cealaltă cere reverificare. Istoricul afișează ultimele 30 de acțiuni ale comenzii; evenimentele mai vechi sunt păstrate în baza de date.

## Actualizare și erori

Citirile și abonamentele sunt active doar cât fila Producție este deschisă. Panoul se actualizează la modificarea comenzii, estimărilor sau problemelor, la revenirea în fereastră și periodic la 60 de secunde când pagina este vizibilă. Confirmările sunt recitite și la 30 de secunde, pentru a prelua acțiunile colegilor din alte sesiuni; la modificarea surselor se recalculează semnăturile. Butonul de reverificare actualizează atât rezumatul, cât și confirmările.

O citire eșuată rămâne **neverificată**, cu mesaj explicit. Informațiile din celelalte surse rămân disponibile. Nu se afișează automat „gata de producție” pe baza unor câmpuri completate sau a absenței problemelor.

## Activare și testare locală

Nu sunt necesare colecții, câmpuri, variabile de mediu sau setări Vercel suplimentare. Se folosesc aceleași drepturi PocketBase de citire ca pentru utilizatorul conectat. O colecție inaccesibilă apare ca sursă neverificată.

Confirmările folosesc `/api/production-readiness/[id]` și configurarea serverului deja existentă pentru Probleme și blocaje: `WORKFLOW_ISSUES_ENABLED`, URL-ul și accesul server la PocketBase, plus Batch API activ. Starea, evenimentele și gardurile de revizie sunt păstrate în colecția privată existentă `workflow_issue_commits`, cu amprente `production-readiness:state/event/guard`. Sunt separate prin ID-uri determinate și tipuri de amprentă de datele problemelor, grupurilor de destinatari și mentenanței. Curățarea existentă a loturilor de mentenanță nu le șterge. Clientul nu are drept de scriere directă în această colecție.

1. Deschide o comandă existentă, fila Producție, și verifică rezumatul.
2. Schimbă detaliile/căile/fluxul, fără salvare; panoul trebuie să arate datele curente și avertizarea de editări nesalvate.
3. Verifică o comandă cu materiale comandate, materiale marcate în stoc și articole fără variantă selectată.
4. Semnalează și rezolvă o problemă asociată; panoul trebuie să se actualizeze automat.
5. Verifică legăturile spre fișiere, detalii, consumuri, aprovizionare și probleme, inclusiv protecția editărilor nesalvate.
6. Salvează comanda, apoi confirmă o secțiune și marchează alta „Nu este necesar”. Revino pe comandă sau deschide-o din alt cont; autorul, data și stările trebuie să rămână vizibile.
7. Schimbă și salvează o cale sau un consum. Confirmarea afectată trebuie să ceară reverificare, păstrând autorul și data confirmării anterioare.
8. Retrage o confirmare și verifică istoricul. Un cont cu acces doar pentru vizualizare nu trebuie să aibă butoane de confirmare/retragere.

Validare automată: `node --test scripts/production-readiness.test.mjs` și `node --test scripts/production-confirmations.test.mjs`; citiri și scrieri de confirmare pe PocketBase 0.40.6 izolat, fără acces la baza găzduită. Testele acoperă drepturile multirole, autorul stabilit pe server, invalidarea semnăturilor, excluderea prețurilor, retragerea, cursele de revizie, istoricul atomic, autentificarea HTTP, originea și dimensiunea cererilor. Testele Chrome verifică confirmările, erorile/reîncercarea, protecția editărilor nesalvate, accesul de vizualizare, afișarea pe telefon și regresia fișei complete. Fără diagnostice ESLint noi; verificarea TypeScript păstrează erorile preexistente din celelalte zone.

## Continuare și revenire

Sunt implementate centralizarea informațiilor, confirmările explicite, comunicarea modificărilor și integrarea în calendar și modul operator descrisă mai jos. Urmează extinderea pregătirii la taskurile fără comandă. Confirmările și notificările nu blochează planificarea sau lucrul operatorilor.

Punct de revenire pentru confirmări: `Rollback/2026-11-12-production-confirmations`, cu manifest SHA256 și `restore.ps1`. Verificare fără modificări: `powershell -NoProfile -ExecutionPolicy Bypass -File Rollback/2026-11-12-production-confirmations/restore.ps1 -CheckOnly`. Revenirea privește codul; confirmările deja salvate și istoricul lor rămân păstrate în baza de date.

## Comunicarea modificărilor — 13 noiembrie 2026

După ce o comandă are o **planificare activă în calendarul principal sau pe un utilaj**, salvările relevante făcute prin clientul PocketBase al aplicației capturează datele dinaintea modificării și anunță colegii după răspunsul reușit al salvării. Marcajul vechi `in_productie` nu mai este o condiție pentru acest flux. Sunt urmărite câmpurile comune pentru fișiere, titlu, detalii, linii/cantități, flux și necesar, plus articolele și variantele de estimare selectate. Modificările din fișă, FileManager și editorii rapizi folosesc același mecanism. Prima planificare și modificările anterioare planificării nu trimit retrospectiv alerte.

Schimbările exclusiv de preț, operațiile Start/Pauză/Gata, progresul operatorului și câmpurile de planificare ale utilajelor nu generează aceste notificări. Alertele de program/probleme existente sunt păstrate. Ștergerea întregii comenzi nu creează o revizie cu legătură către o comandă dispărută. Modificările directe din administrarea PocketBase, importurile și alte programe care nu folosesc acest client al aplicației nu sunt interceptate; nu s-au instalat hookuri PocketBase sau un proxy pentru toate scrierile bazei de date.

### Destinatari

Destinatarii sunt calculați pe server din datele comenzii:

- operatorii utilajelor asociate sau planificate, atât prin `users.assigned_machines`, cât și prin `global_tags.linked_operators → user_associated`;
- persoanele din `tags_persoane` și utilizatorul agentului de vânzări;
- autorii confirmărilor de pregătire și persoanele implicate în problemele active ale comenzii.

Destinatarii sunt deduplicați; autorul modificării nu primește notificare către el însuși. Numele și identitatea autorului sunt stabilite pe server. Operatorii efectiv asociați pot anunța modificările lor de fișiere fără a primi artificial drept de editare asupra întregii fișe. Accesul de vizualizare permite consultarea modificărilor, nu raportarea lor în numele altcuiva.

### Primire și raport

Destinatarii primesc o notificare în clopoțel și o bară persistentă „modificări de producție de verificat”. „Deschide” afișează autorul, data și un extras înainte/după pentru secțiunile afectate. **Confirm primirea modificărilor** înregistrează identitatea destinatarului și data pe server. Închiderea ferestrei păstrează notificarea în așteptare; aplicația rămâne utilizabilă.

Simpla citire sau ștergere a intrării din clopoțel nu este confirmare formală. Coada formală este păstrată separat, pe server. Confirmarea primirii nu modifică starea Confirmat/Necesită reverificare din pregătirea tehnică și nu rezolvă probleme asociate comenzii.

În **Fișa comenzii → Producție → Modificări comunicate**, sunt afișate ultimele zece revizii. „Vezi primirea” arată numele destinatarilor și momentul confirmării fiecăruia; fereastra se actualizează la 15 secunde cât este vizibilă, la revenirea în fereastră și prin „Actualizează primirea”. Zero destinatari este afișat explicit în raport, cu recomandarea verificării asocierilor de utilaje, agent și persoane. Detaliile vechi sunt păstrate pe server; comparația este un extras limitat ca dimensiune, nu o copie integrală a documentelor sau consumurilor.

### Fiabilitate și stocare

API-ul este `/api/production-revisions/*`, cu autentificarea și configurarea serverului existente pentru Probleme și blocaje. Datele folosesc colecția privată existentă `workflow_issue_commits`, cu amprente `production-revision:*`. Înregistrările pentru captură, revizie, comparații, destinatari, garduri de livrare și confirmări sunt separate prin identificatori determinați. Loturile de notificare au maximum 40 de destinatari, pentru a respecta limita Batch API existentă; fiecare lot salvează notificările și cozile formale în aceeași tranzacție. Gardurile previn livrarea duplicată și suprascrierea unei confirmări deja făcute.

Capturile suprapuse ale aceleiași stări salvate sunt reunite. Dacă un lot de livrare eșuează, reluarea trimite numai loturile nefinalizate. Dacă citirea stării anterioare nu a fost posibilă, recuperarea marchează explicit comparația anterioară ca indisponibilă și cere verificarea datelor salvate.

O eroare de notificare nu anulează o salvare reușită a comenzii. Identificatorii trimiterilor rămân într-o coadă locală per utilizator și per operațiune, cu reîncercare la revenirea în fereastră, periodic la 30 de secunde sau prin butonul „Reîncearcă trimiterea”. Intrările separate evită suprascrierea cozilor între ferestrele detașate. Nu se stochează parole, tokenuri sau conținutul descrierilor în această coadă. Dacă stocarea browserului este blocată, coada rămâne în memorie și avertizează că trimiterea trebuie terminată înainte de închiderea ferestrei.

Capturarea, salvarea în PocketBase și livrarea sunt pași separați. O scriere care nu primește răspuns reușit din PocketBase nu este tratată de client drept salvare confirmată. Mecanismul nu reprezintă un jurnal atomic pentru toate scrierile făcute de orice client asupra bazei de date.

### Verificare locală

1. Folosește o comandă planificată într-o zi din calendar sau pe un utilaj, cu operator și/sau colegi asociați. Butonul vechi Plan/Prod. poate rămâne oprit.
2. Modifică și salvează calea de fișiere, detaliile sau cantitatea unui articol. În Producție deschide Modificări comunicate și verifică autorul, comparația și destinatarii.
3. Din contul destinatarului, deschide notificarea persistentă și confirmă primirea. În contul autorului, redeschide raportul pentru a vedea data confirmării.
4. Verifică faptul că simpla citire a notificării din clopoțel nu elimină cererea formală de confirmare.
5. Modifică doar prețul sau progresul unei operații; nu trebuie creată o notificare de revizie a producției.

Teste: `node --test scripts/production-revisions.test.mjs scripts/production-revision-tracking.test.mjs`. Sunt folosite PocketBase 0.40.6 izolat și conturi fictive, inclusiv SDK-ul real pentru o salvare de comandă. Sunt acoperite destinatarii reali/deduplicarea, concurența, erorile de livrare, citirea/ștergerea din clopoțel, confirmarea formală, drepturile, reluarea și separarea cozilor între ferestre. Testele Chrome verifică interfața, comparația, raportul, reîncercarea, legătura directă și afișarea pe telefon, plus regresia fișei complete. Nu s-a accesat baza de producție și nu s-a făcut deploy.

Punct de revenire pentru comunicarea modificărilor: `Rollback/2026-11-13-production-revisions`. Revenirea retrage codul nou și păstrează reviziile, notificările și confirmările deja salvate în PocketBase.

## Calendarul ca punct de referință — 13 noiembrie 2026

Planificarea este activă când există cel puțin o intrare `calendar_entries` asociată comenzii, cu zi calendaristică validă și `done!=true`, sau o operație de utilaj cu început/sfârșit valid și status diferit de `finished`. Lucrările neterminate cu dată depășită rămân active. Comenzile `livrat` / `anulata`, intrările doar în sertar (`0000-00-00`), intrările terminate și operațiile fără dată nu activează notificările. O comandă din sertar care are totuși o operație activă pe utilaj este planificată prin acel utilaj.

Calendarul principal și ferestrele/calendarul utilajelor afișează un singur scut mic pe cartonașele asociate comenzilor:

- **Gri:** pregătirea nu este confirmată integral. La o citire eșuată, indicatorul rămâne neutru, cu explicația „neverificată / indisponibilă”.
- **Verde:** cele trei confirmări curente sunt Confirmat/Nu este necesar și nu există primiri restante sau modificări afectate care cer verificare.
- **Portocaliu:** există confirmări tehnice depășite, secțiuni schimbate care nu sunt confirmate sau cel puțin o primire de modificare în așteptare. Confirmarea primirii și verificarea tehnică sunt în continuare independente.

Fundalul cartonașului, progresul și semnalizarea roșie existentă a problemelor sunt păstrate. Indicatorul nu adaugă rânduri în card. Tooltipul explică starea; apăsarea lui deschide „Pregătire și modificări”, cu căile fișierelor/Explorer, detaliile, confirmările existente și istoricul modificărilor. Din istoric se poate deschide raportul de primire. Fereastra de utilaj rămâne deschisă cât timp se lucrează în dialogul de pregătire.

Stările sunt cerute în loturi de maximum 50 de comenzi vizibile prin `/api/production-revisions/calendar-status`. Repetarea aceleiași comenzi în mai multe zile/ferestre nu produce câte un apel pe cartonaș. Se folosesc citiri comune pentru articole, variante, confirmări și primiri. Actualizarea se face la schimbarea surselor, confirmărilor și notificărilor, la revenirea în fereastră și periodic cât calendarul este vizibil. Nu se descarcă datele de pregătire ale întregii baze pentru un singur card.

Această etapă acoperă comenzile asociate cartonașelor. Taskurile fără comandă și textele libere păstrează comportamentul existent; nu li se inventează confirmări sau notificări de comandă. Mutările de dată/ordine și progresul utilajelor rămân în mecanismele lor existente; schimbările de informații ale comenzilor planificate folosesc notificările de revizie.

Verificare locală:

1. Pune o comandă într-o zi din calendar sau pe un utilaj, fără a activa Plan/Prod.
2. Modifică și salvează o cale, un detaliu sau un consum. Verifică notificările și scutul portocaliu.
3. Apasă scutul și folosește Confirmă/Nu este necesar. Deschide Modificări comunicate pentru confirmarea primirii. După verificări și toate primirile, indicatorul poate deveni verde.
4. Verifică o comandă aflată doar în sertar și o comandă cu toate planificările terminate: editările lor nu trebuie să activeze notificările pentru planificări încheiate.

Nu sunt necesare colecții, câmpuri sau variabile de mediu noi. Testele native verifică activarea fără marcajul vechi, sertarul, planificările terminate, citirea în loturi și drepturile de calendar. Testele Chrome verifică cele trei densități, culorile/stările, confirmările din dialog, dimensiunile și fundalurile cardurilor, ferestrele utilajelor, erorile și telefonul. Punct de revenire: `Rollback/2026-11-13-calendar-production`.

## Integrarea pe cardurile operatorului — 13 noiembrie 2026

Lucrările cu comandă din **Mod operator** au același scut discret ca în calendar, lângă identificarea comenzii. Indicatorul este disponibil și pentru lucrările completate asociate unei comenzi. Cardurile completate își păstrează afișarea restrânsă; fișierele, progresul și acțiunile existente rămân accesibile ca înainte.

Pentru operatorul conectat, API-ul identifică prima revizie care așteaptă primirea sa. Apăsarea scutului deschide direct comparația și **Confirm primirea modificărilor**. După confirmare, acea revizie nu mai este oferită drept restantă aceluiași operator. Dacă există alte revizii adresate lui, indicatorul permite verificarea următoarei. Dacă nu există o primire personală restantă, scutul deschide rezumatul informațiilor salvate și istoricul.

Scutul reprezintă aceeași stare comună ca în calendar: poate rămâne portocaliu dacă alți destinatari încă nu au confirmat sau dacă pregătirea tehnică necesită reverificare. Confirmarea primirii nu schimbă progresul, statusul operației, confirmările tehnice sau culoarea cardului.

### Accesul operatorilor

Un operator fără drepturi de editare în calendar sau fișa comenzii poate consulta pregătirea și istoricul comenzilor asociate utilajelor sale. Asocierea este verificată pe server prin `assigned_machines` sau prin `linked_operators → user_associated`, folosind utilajele comenzii și planificările acesteia. Numele de utilaje suprapuse sunt rezolvate prin prefixul cel mai lung, la fel ca în planificare.

Accesul astfel acordat este **doar pentru citire**: nu activează Confirmă/Nu este necesar/Retrage pentru pregătirea tehnică. Confirmarea primirii este permisă numai destinatarului înregistrat al reviziei. Utilizatorii cu drepturi de editare existente le păstrează. Într-o cerere cu mai multe comenzi, operatorul fără acces general primește numai stările propriilor lucrări, fără metadatele comenzilor neasociate.

Indicatorii reutilizează aceeași citire în loturi și aceleași stări persistente ca în calendar. Nu sunt necesare colecții, câmpuri, roluri suplimentare sau variabile Vercel noi. Taskurile fără comandă sunt acoperite de extinderea de mai jos.

### Testare

1. Dintr-un cont de coordonare, modifică datele unei comenzi planificate pe utilajul operatorului.
2. Din contul operatorului, apasă scutul portocaliu al lucrării: trebuie să apară direct comparația și confirmarea primirii.
3. Confirmă primirea și verifică raportul colegului care a făcut schimbarea. Progresul, Start/Gata/Problemă și fișierele trebuie să rămână neschimbate.
4. Dacă operatorul nu are drepturi de editare, rezumatul pregătirii nu trebuie să afișeze controale pentru modificarea confirmărilor tehnice.

Validare: `scripts/operator-production-access.test.mjs`, `scripts/production-revisions.test.mjs` și `scripts/production-confirmations.test.mjs`, cu PocketBase 0.40.6 izolat. Sunt acoperite asocierea directă/prin tag, filtrarea comenzilor neasociate, alegerea reviziei personale restante, citirea fără drepturi de editare și respingerea modificării confirmărilor tehnice. Testele Chrome folosesc pagina reală de operator cu servicii fictive și verifică primirea directă, sincronizarea indicatorului, cardurile completate, fișierele/progresul/acțiunile și telefonul. Au trecut și regresiile funcțiilor existente din operator și calendar.

Punct de revenire: `Rollback/2026-11-13-operator-production`. Revenirea privește codul; informațiile deja salvate în PocketBase rămân păstrate.

## Taskuri fără comandă — 13 noiembrie 2026

Taskurile de pe utilaje au același scut discret în fereastra flotantă, calendarul dedicat și modul operator. Sunt disponibile confirmările pentru fișiere, detalii tehnice și materiale, istoricul și confirmarea primirii modificărilor. Indicatorii folosesc citiri comune în loturi; fereastra utilajului rămâne deschisă când este afișată pregătirea.

La un task fără comandă, materialele se verifică manual pe baza descrierii și a detaliilor pentru operator. Nu se inventează consumuri sau estimări. Schimbarea acestor detalii invalidează confirmările tehnice și de materiale; schimbarea căilor invalidează verificarea fișierelor. Mutarea pe alt utilaj cere reverificarea pregătirii. Progresul, Start/Pauză/Gata, semnalul de problemă, data și ordinea rămân independente de reviziile specificațiilor.

Editările relevante salvate prin SDK notifică operatorii utilajului și colegii care au confirmat pregătirea, plus persoanele implicate în problemele asociate taskului. Primirea rămâne distinctă de citirea clopoțelului și de confirmarea tehnică. Operatorii asociați au acces de citire și pot confirma propriile primiri; nu primesc automat drepturi de editare a pregătirii.

### Legarea ulterioară la o comandă

Identitatea tehnică `machine-task:<id>` rămâne stabilă. După legare, serverul găsește operația transferată din `planificare_resurse`, verificând atât `source_task_id`, cât și sufixul cheii operației. Astfel, istoricul și primirile restante rămân disponibile după ștergerea înregistrării inițiale din calendar. Copiile de operații nu moștenesc acest istoric.

Pe operația legată sunt păstrate indicatorul comenzii și un indicator separat pentru **Task inițial**, identificat prin tooltip. Confirmările taskului nu confirmă automat întreaga comandă. Specificațiile păstrate își mențin semnăturile; schimbările reale cer reverificare. Dacă operația transferată este ștearsă ulterior, referința devine indisponibilă; jurnalul privat rămâne salvat, fără a fabrica o confirmare de primire.

Nu sunt necesare colecții, câmpuri PocketBase sau variabile de mediu noi. Schimbările din afara SDK-ului aplicației nu generează automat revizii; această limită rămâne valabilă. O clonă nouă începe cu pregătirea proprie neconfirmată.

### Testare locală

1. Creează un task fără comandă și apasă scutul din fereastra utilajului sau din calendarul dedicat. Confirmă fișierele, detaliile și materialele conform verificărilor reale.
2. Modifică și salvează o cale sau un detaliu. Din contul operatorului, verifică scutul portocaliu, comparația și **Confirm primirea modificărilor**. Citirea notificării obișnuite nu înlocuiește primirea.
3. Schimbă progresul, starea, data sau ordinea: acestea nu trebuie să genereze revizii ale specificațiilor.
4. Leagă taskul de o comandă. Verifică istoricul taskului inițial, primirile încă restante și confirmările separate ale comenzii. Editează apoi detaliile operației și verifică păstrarea fluxului de revizii.

Validare: 17 teste native, inclusiv PocketBase 0.40.6 izolat, permisiuni, semnături, rutare, primiri și conversie cu ștergerea sursei. SDK-ul real și rutele HTTP verifică salvarea taskurilor și operațiilor convertite și golirea cozii de notificări. Testele Chrome acoperă taskurile în calendar/operator, confirmările tehnice, primirea directă, fereastra flotantă, telefonul și regresiile comenzilor existente. TypeScript păstrează cele 27 de erori preexistente din alte module; nu sunt erori noi în fișierele modificate. ESLint nu raportează mesaje suplimentare față de checkpoint.

Punct de revenire: `Rollback/2026-11-13-standalone-production`. Restaurarea privește codul; confirmările, jurnalele și notificările deja salvate rămân în PocketBase.
