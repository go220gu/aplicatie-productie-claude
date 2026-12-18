# Recepții parțiale — etapa 1

În Aprovizionare și în tabul Aprovizionare al comenzii, fiecare rând salvat are butonul **Recepții**. Acesta deschide totalurile pentru necesar, comandat, primit și de primit, formularul pentru o tranșă nouă și istoricul. Cantitățile se exprimă în formatul rândului, cu maximum șase zecimale.

1. Salvează mai întâi materialul, formatul și necesarul prin comenzile existente ale listei.
2. Deschide Recepții și verifică **Total comandat**. Pentru marcajele vechi Comandat este propus necesarul; utilizatorul verifică totalul real.
3. Completează **Primit acum**, de exemplu 6 din 10, și apasă **Înregistrează**. Cantitatea se adaugă la totalul primit, fără a închide restul.
4. Pentru o recepție introdusă greșit, bifează Rectificare, completează cantitatea de scăzut și motivul. Înregistrarea inițială rămâne în istoric.

Recepțiile se salvează imediat, independent de butonul de salvare a listei de materiale. Dialogul protejează valorile neînregistrate la închidere și navigare. Totalul primit nu poate deveni negativ sau mai mare decât comandatul; o livrare suplimentară cere actualizarea totalului comandat.

În tabelul comun, un rând cu jurnal are starea calculată din cantități: Primit parțial sau În stoc dacă necesarul este acoperit. Sunt afișate comandat, primit, rest de primit și lipsa din necesar. Butonul vechi de alternare a statusului nu înlocuiește aceste cantități. Rândurile fără jurnal își păstrează marcajele vechi; marcajul În stoc nu inventează o recepție sau un autor.

## Persistență și acces

Nu sunt necesare colecții sau câmpuri noi. API-ul Next.js `/api/procurement-receipts/[id]` folosește configurația server PocketBase existentă, Batch Web API și colecția privată `workflow_issue_commits`, deja instalată pentru Probleme și blocaje. Nu sunt necesare variabile Vercel suplimentare.

Stările și evenimentele sunt separate de JSON-ul editabil `necesar_aprovizionare`. O salvare de draft nu poate șterge recepțiile. Fiecare operațiune scrie atomic starea, evenimentul și o gardă unică de revizie. Retrimiterea aceleiași operațiuni este idempotentă; un conflict între colegi cere reîncărcare. Autorul și data provin de pe server. Istoricul este paginat, câte 30 de evenimente, fără ștergerea înregistrărilor vechi.

Sunt verificate autentificarea, regulile de acces la comandă și permisiunile de aprovizionare/fișă comandă, inclusiv roluri multiple. Accesul de vizualizare permite consultarea istoricului; scrierea cere editare. Înregistrările private nu sunt accesibile direct browserului.

Jurnalul este legat de ID-ul stabil al rândului și de identitatea materialului/formatului. Schimbarea necesarului păstrează cantitățile deja recepționate. Înlocuirea denumirii sau formatului cu alt material marchează datele drept De verificat și cere un rând nou pentru materialul nou. Importul existent care reunește același material și format păstrează ID-ul rândului. Ștergerea unui rând nu șterge jurnalul privat, dar istoricul acelui rând nu mai este afișat în lista curentă.

Tabelele deschise se actualizează după salvare, la revenirea în fereastră și periodic la 15 secunde. Ferestrele aceluiași browser se informează și printr-un semnal local; actualizările nu înlocuiesc draftul materialelor.

## Limitele acestei etape

Acestea sunt recepții pentru necesarul unei comenzi. Nu se modifică automat stocul fizic al magaziei, nu sunt create rezervări și nu se schimbă LED-ul global de aprovizionare sau confirmările tehnice ale comenzii. Indicatorii noi ai recepțiilor sunt în tabelul comun de aprovizionare; celelalte afișări bazate pe marcajele vechi rămân pe sistemul existent. Rezervările și integrarea disponibilității în calendar sunt etapele următoare.

Extinderea pentru rezervări manuale a fost adăugată ulterior: vezi [STOCK_RESERVATIONS.md](STOCK_RESERVATIONS.md). Limitele de mai sus descriu etapa inițială a recepțiilor; recepțiile și rezervările rămân evidențe separate.

Transferul opțional al recepțiilor în magazie, inclusiv pentru tranșe deja înregistrate, este descris în [RECEIPTS_TO_STOCK.md](RECEIPTS_TO_STOCK.md). Recepția simplă și transferul au contoare separate; bifa de transfer adaugă mișcarea de stoc în aceeași tranzacție.

## Ctrl + hover: descrierile articolelor

Tooltipurile din lista de comenzi, calendarul principal și căutarea editorului de calendar afișează și câmpul `elemente_oferta[].descriere`, sub denumirea articolului. Acesta este câmpul Descriere suplimentară din formularul de comandă. Sunt păstrate rândurile noi și articolele fără descriere. Zona de articole are mai mult spațiu vertical; limitele existente de previzualizare nu sunt transformate într-o fișă completă.

## Validare și revenire

- 18 teste native pentru recepții și regresia aprovizionării, inclusiv un PocketBase 0.40.6 izolat: cantități parțiale, autor, concurență, retrimitere, rectificări, paginare, protecția jurnalului la salvarea JSON, permisiuni și validarea HTTP.
- Chrome cu servicii fictive: tabelul comun, recepții parțiale, întrerupere după salvare fără dublare la reîncercare, rectificare, citire fără controale de editare și telefon.
- Regresia paginii de aprovizionare și a tabului comenzii: salvare/reîncercare, drafturi, navigare, filtre și setări independente.
- Paginile reale de comenzi/calendar și editorul de calendar: Ctrl + hover include descrierea și păstrează rândurile noi.
- TypeScript are aceleași 27 de erori preexistente din alte module. ESLint nu are mesaje suplimentare în fișierele modificate.

Punct de revenire: `Rollback/2026-11-13-partial-receipts`. Rulează `restore.ps1 -CheckOnly` pentru verificare. Restaurarea privește codul; jurnalele deja salvate rămân în PocketBase. Nu au fost efectuate operațiuni asupra bazei de date găzduite și nu s-a făcut deploy.
# Editare simultană a listei de aprovizionare

Pagina Aprovizionare și fila de aprovizionare din comandă salvează lista prin
`POST /api/aprovizionare/save`. Serverul verifică autentificarea, dreptul de editare,
accesul la comandă și lista originală primită la încărcare. Nu acceptă alte câmpuri
ale comenzii în această operație.

Dacă un coleg a salvat între timp, salvarea se oprește și deschide comparația:
modificările la rânduri sau câmpuri diferite sunt combinate în propunere; modificările
incompatibile la același câmp și ștergerea unui rând modificat de celălalt utilizator
necesită o alegere explicită. „Aplică lista combinată în formular” nu scrie în baza
de date. Verifică rezultatul și apasă „Salvează modificări”. Dacă lista se schimbă
din nou, verificarea se repetă. Închiderea comparației păstrează formularul local.
„Compară variantele” permite verificarea și înaintea salvării, după un eveniment realtime.

Cele două scrieri concurente sunt protejate de o tranzacție Batch Web API:
un identificator unic pentru revizie, actualizarea reviziei și actualizarea listei.
Se utilizează colecția existentă `workflow_issue_commits`, cu amprentele
`procurement-list:guard` și `procurement-list:head`. Nu este necesară o colecție nouă.
Batch Web API trebuie să rămână activ; dacă tranzacția eșuează, nu există o revenire
la salvarea directă neprotejată. Recepțiile, facturile și stocul au jurnalele proprii
și nu sunt rescrise de rezolvarea acestui conflict.

La publicarea versiunii noi, reîncarcă aplicația pe toate posturile după ce colegii
au copiat sau salvat modificările nesalvate. Un tab cu versiunea veche poate încă
folosi vechiul mecanism de scriere directă. Modificările directe din PocketBase sau
din integrări externe care nu folosesc această rută nu participă la blocarea pe revizie.
Mecanismul nu este un istoric complet de versiuni și nu recuperează date suprascrise anterior.

Verificări: `node --test scripts/aprovizionare.test.mjs scripts/aprovizionare-concurrency.test.mjs`.
Testul concurenței folosește un PocketBase local separat, fără acces la baza găzduită.

## Importarea necesarului din altă comandă

Din 8 decembrie 2026, butonul **Importă necesar**, lângă **+ Rând (Manual)**,
este disponibil atât în pagina Aprovizionare, cât și în fișa comenzii.
Utilizatorul caută după IBEE, client sau titlu, selectează comanda sursă și verifică
previzualizarea. Sunt disponibile și comenzile vechi/livrate, în limita regulilor
de citire ale contului PocketBase. Comanda curentă este exclusă din rezultate.

Importul adaugă materialele la formularul curent. Păstrează denumirea, formatul,
cantitatea, furnizorul, codul, observațiile și linkurile. Rândurile primesc
identificatori noi și starea **Necomandat**. Recepțiile, facturile, rezervările,
mișcările de stoc și marcajele de ignorare ale sursei nu sunt transferate.
Prețurile unitare se pot copia opțional numai când monedele celor două comenzi
coincid; nu se face conversie folosind un curs presupus.

Utilizatorul verifică rezultatul și apasă **Salvează modificări**. Selectarea și
importul nu fac scrieri în baza de date; salvarea folosește draftul și protecția
de concurență existente. Nu se înlocuiesc rândurile deja introduse și se verifică
limita de 2000 de rânduri înainte de aplicare. Nu sunt necesare colecții noi.

Verificări: `node --test scripts/procurement-import.test.mjs scripts/aprovizionare.test.mjs scripts/aprovizionare-concurrency.test.mjs`.

