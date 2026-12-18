# Rezervări manuale de stoc — 16 noiembrie 2026

## Utilizare

În tabelul comun de aprovizionare, atât din lista Aprovizionare, cât și din fișa comenzii, fiecare rând are **Rezervă din stoc**.

1. Salvează materialul, formatul/unitatea și cantitatea necesară prin comenzile existente ale listei.
2. Deschide rezervarea, caută și selectează explicit materialul din magazie.
3. Alege sursa: vrac sau un format care are stoc propriu pe material. Șabloanele de formate nu sunt tratate drept stoc.
4. Verifică fizicul, rezervatul și disponibilul sursei. Introdu cantitatea de rezervat în unitatea **sursei**, apoi apasă Rezervă cantitatea.
5. Cantitatea poate fi parțială. Tabelul arată echivalentul rezervat și necesarul neacoperit. Pentru reducerea sau anularea rezervării, selectează Eliberează și introdu cantitatea din sursă.

Exemplu: la un necesar de 10 coli, dacă sursa are 6 disponibile, se pot rezerva 6, cu 4 neacoperite. Rezervarea a încă 5 din aceeași sursă este refuzată. Stocul fizic rămâne 6, rezervatul este 6, iar disponibilul sursei este 0.

În magazie, antetul materialului arată **Fizic / Rezervat / Disponibil**, exprimate în unitatea de bază. Butonul Rezervări deschide detalierea pe surse, comenzile care au alocări active, eliberarea parțială sau completă și istoricul. Dreptul de vizualizare nu afișează comenzi de eliberare.

## Unități și formate

O cerință în același format fizic ca sursa folosește corespondența 1:1. Numele sunt normalizate după regulile existente, inclusiv `2050×3050`, `2050 x 3050` și sufixul mm.

Un necesar exprimat în unitatea de bază, de exemplu mp, poate fi rezervat din vrac sau din formate prin factorul salvat. Pentru o coală de 2050×3050 cu factor 6,2525, rezervarea unei coli acoperă cantitativ 6,2525 mp. Formularul arată echivalentul înainte de salvare și orice surplus peste necesar. Este o echivalare cantitativă, nu o garanție geometrică de încadrare.

Două formate fizice diferite nu sunt convertite automat între ele. Alegerea unui format din alt material sau a unui șablon fără stoc propriu este refuzată. Nu sunt folosite prețurile pentru calculul rezervării.

Prima versiune permite **un material și o sursă activă pentru fiecare rând**. O rezervare poate fi suplimentată pe aceeași sursă. Pentru alte surse simultane se folosesc rânduri separate, iar schimbarea asocierii unui rând cere eliberarea alocării existente.

## Persistență și concurență

Nu sunt necesare colecții, câmpuri sau variabile de mediu noi. API-ul Next.js `/api/stock-reservations` folosește accesul server PocketBase și Batch Web API deja configurate. Evidența privată este în `workflow_issue_commits`, cu namespace propriu `stock-reservation:*`.

Stările de alocare sunt separate de JSON-ul editabil `necesar_aprovizionare`. O salvare de draft nu poate șterge rezervările. Un lot atomic scrie garda materialului, garda alocării, revizia materialului, starea alocării și evenimentul de istoric. Garda materialului serializează rezervările concurente pe stocul aceluiași material. Garda alocării împiedică asocierea simultană a aceluiași rând la două materiale diferite. Retrimiterea aceleiași operațiuni este idempotentă și nu dublează cantitatea.

Sunt verificate pe server rândul salvat, identitatea materialului, sursa reală, unitatea, factorul și disponibilul curent. O schimbare de unitate sau factor între previzualizare și salvare cere reîncărcare. Autorul și data provin de pe server; operațiunile de eliberare păstrează istoricul, fără ștergerea rezervării inițiale. Istoricul este paginat, câte 30 de evenimente.

Accesul de aprovizionare/fișă comandă este verificat împreună cu regulile PocketBase ale comenzii. Editarea permite rezervarea și eliberarea pentru comenzile accesibile. Editarea magaziei permite eliberarea din evidența materialului, inclusiv pentru alocări rămase după ștergerea unei comenzi. Vizualizarea necesarului permite consultarea disponibilului, fără enumerarea alocărilor și istoricului altor comenzi. Datele private nu sunt citite direct de browser.

În magazie, materialele afișate se citesc în loturi de maximum 50 de ID-uri; nu există cerere separată pentru fiecare card. Tabelele de aprovizionare deschise își citesc rezervările pe comandă. Sunt folosite actualizări la salvare, revenirea în fereastră, modificarea stocurilor și polling la 15 secunde. Ferestrele aceluiași browser primesc și un semnal local. Aceste citiri nu înlocuiesc drafturile de materiale.

## Modificări ulterioare ale sursei

- Schimbarea necesarului păstrează rezervarea și recalculează partea neacoperită.
- Schimbarea materialului sau formatului din rând marchează rezervarea drept De verificat; alocarea veche trebuie eliberată înainte de o asociere nouă.
- Schimbarea unității sau conversiei sursei marchează alocările vechi pentru revizuire și oprește rezervările noi pe acel material până la eliberarea lor.
- Dacă stocul fizic este redus ulterior sub rezervat, disponibilul sursei poate deveni negativ. Deficitul este afișat, fără a elibera sau consuma automat alocările.
- Un format șters care încă are rezervări rămâne vizibil în detaliere ca sursă ștearsă cu deficit. Eliberarea nu cere ca sursa fizică să mai existe. O alocare cu material șters poate fi eliberată din dialogul comenzii, folosind identificarea păstrată.
- Comenzile livrate/anulate nu acceptă rezervări noi; eliberarea rămâne manuală. Ștergerea unui rând sau a unei comenzi nu șterge jurnalul privat.

Protecția de concurență acoperă rezervările salvate prin acest API. Modificările independente ale stocului fizic, inclusiv scrierile directe în PocketBase, pot crea ulterior un deficit, care este semnalat. Nu există hooks PocketBase care să intercepteze toate scrierile externe.

## Limitele etapei

Rezervarea nu scade stocul fizic și nu reprezintă consum. Recepțiile rămân în evidența lor separată și nu sunt transformate automat în stoc sau rezervări. Nu sunt schimbate automat LED-ul de aprovizionare, statusul comenzii sau indicatorii din calendar. Legarea recepțiilor de magazie și disponibilitatea în calendar sunt etapele următoare.

Recepțiile pot fi acum transferate explicit în magazie: vezi [RECEIPTS_TO_STOCK.md](RECEIPTS_TO_STOCK.md). Transferul actualizează fizicul și disponibilul, fără a rezerva automat cantitatea.

## Validare și revenire

26 de teste native au trecut pentru rezervări, recepții, drafturi de aprovizionare și salvarea materialelor. PocketBase 0.40.6 este pornit izolat pentru testele de integrare: permisiuni, surse reale, conversii, concurență între comenzi și materiale, retrimitere, eliberare, istorice, surse/comenzi șterse și rollback atomic.

Chrome cu servicii fictive verifică tabelul real de aprovizionare și pagina reală de magazie: rezervare parțială, stoc insuficient, reluare după răspuns pierdut fără dublare, cantități comune, eliberare, citire fără controale de scriere, conversie și telefon. Au trecut și regresiile editării magaziei și salvării aprovizionării. TypeScript păstrează cele 27 de erori preexistente din alte module; nu sunt erori noi în această etapă. ESLint nu adaugă mesaje față de checkpoint.

Punct de revenire: `Rollback/2026-11-16-stock-reservations`. `restore.ps1 -CheckOnly` verifică restaurarea fără modificări. Revenirea privește codul; alocările și istoricele deja salvate în PocketBase rămân păstrate. Nu s-au făcut operațiuni asupra bazei găzduite sau deploy.
