# Tutoriale interactive

Primele șapte ghiduri sunt **Calendar**, **Lista de comenzi**, **Fișa comenzii**,
**Aprovizionare**, **Materiale comandate**, **Magazie** și **Mod Operator**.
Butonul **?** se află lângă titlul paginii; în fișa comenzii este în bara de
acțiuni de sus, lângă Înapoi. În antetul compact al calendarului de pe telefon
este lângă interval și Controale.

În **Hală**, butonul **?** deschide un ghid separat pentru ecranul principal,
Proiectele mele, detaliile comenzii și pontaj. În **Relevee** există ghiduri
pentru listă, fișa de releveu, formular, cotarea fotografiei și arhivă.
În formular și la cotare, ghidul pornește numai la cerere. Pentru ghidul
fotografiei, încheie mai întâi operația de cotare în curs și revino din detalii.
Fiecare dintre cele nouă ghiduri își păstrează progresul separat.
Definițiile sunt în `lib/fieldTours.ts`, iar butonul comun în
`components/FieldTutorial.tsx`. Selectorii combină `data-guide` și `data-tour`
pentru a identifica un control din ecranul potrivit.

Ghidul Comenzi explică taburile, căutarea, sortarea, filtrele active, crearea,
coloanele, acțiunile rândului, fluxul, exportul, arhiva și paginarea. În lista
deschisă sub calendar include și programarea prin tragere, dacă este permisă.
Această listă nu afișează automat o a doua invitație: ghidul ei se pornește din ?.
Parcurgerea este comună pentru cele două variante ale listei, dar independentă
de ghidul Calendar. Filtrele ascunse nu sunt deschise automat: pașii lor sunt omiși.

Ghidul fișei acoperă antetul, statusul și termenul, secțiunile, presetul de etichete,
conținutul tabului deschis, salvarea și fișa PDF. Pentru explicațiile altui tab,
închide ghidul, alege tabul și reia-l din ?. Ghidul nu schimbă taburi, nu aplică
presete și nu afectează ciornele. Explicațiile se adaptează comenzilor noi,
formularelor simplificate și conturilor cu acces doar de consultare.
Parcurgerea se memorează pentru ghid, nu separat pentru fiecare comandă sau tab.

În Aprovizionare, **?** este lângă titlul paginii. Ghidul explică filtrele,
modificările nevăzute, materialele comune, antetele și fluxul comenzilor.
Dacă există o comandă extinsă, include și imaginile, prețurile, rândurile,
importul, statusurile materialelor, observațiile și salvarea. Nu extinde
automat comenzi, nu marchează modificări ca văzute și nu confirmă recepții.
Pentru pașii centralizatorului, deschide întâi comanda și reia ghidul din ?.
Materiale comandate este prezentat doar dacă funcțiile necesare sunt active.

În **Materiale comandate**, ghidul este disponibil din **?**, lângă titlu, în
pagina dedicată și în fereastra deschisă din Aprovizionare. Invitația inițială
apare doar în pagina dedicată; în fereastra suprapusă se pornește manual.
Parcurgerea este comună celor două variante, separată de ghidul Aprovizionare.
Explică filtrele memorate în browser, ignorarea, recepția integrală și parțială,
selecția pentru facturi, facturile existente și secțiunea Recepționate pe zile.
Returul este explicat când există un buton vizibil și drept de recepție.
Ghidul nu deschide grupurile închise, nu bifează materiale, nu pornește camera,
nu recepționează, nu returnează și nu încarcă sau șterge facturi.

În **Magazie**, **?** se află lângă titlul paginii. Ghidul explică arborele
categoriilor (strâns pe mobil), căutarea, inventarul, crearea și importul Excel,
selecțiile multiple și informațiile materialelor vizibile. Pentru dreptul de
consultare omite acțiunile de modificare. Dacă există o fișă în editare, pașii
materialului se referă la acea fișă. Nu deschide categorii, meniuri sau taburi.
Pentru alte detalii, deschide materialul și tabul dorit, apoi reia ghidul.
Explicațiile disting stocurile rapide salvate la Enter/ieșirea din câmp de
datele fișei salvate prin Actualizează. Exportul, importul și operațiile de stoc
sunt doar explicate; tutorialul nu le execută.

În **Mod Operator**, **?** se află lângă selectorul utilajului, inclusiv când
utilajul este fixat pe cont. Ghidul explică ziua, programul săptămânal, PDF-ul,
chatul, ordinea lucrărilor și, pentru elementele vizibile, căile de fișiere,
instrucțiunile, dependențele, progresul și acțiunile operatorului.
Fără un utilaj selectat prezintă doar controalele disponibile din antet.
Explicațiile barei se adaptează activării reperelor de progres și precizează
că 100% pe bară nu înlocuiește Gata. Secțiunea completatelor și meniurile rămân
în starea lăsată de utilizator; redeschiderea este explicată doar dacă butonul
există și este vizibil. Ghidul nu trimite mesaje, nu accesează Explorer și nu
pornește, oprește, finalizează, amână sau raportează lucrări.

La prima accesare apare o invitație neblocantă: Începe / Mai târziu.
Închide invitația sau ghidul pentru a nu mai afișa invitația la următoarea
accesare. Ghidul poate fi reluat oricând din ?. Ultimul pas îl marchează parcurs.
Navigare: Înapoi / Următorul, săgețile tastaturii și Escape pentru închidere.

## Administrare și acces

**Administrare → Funcții și automatizări → Comenzi și echipă → Tutoriale
interactive** controlează disponibilitatea globală. Oprirea nu șterge
parcurgerile salvate. Butoanele ascunse sau inexistente sunt omise din ghid;
conturile cu acces de consultare primesc explicații adaptate.
Scurtătura de căutare din explicații folosește personalizarea utilizatorului.

Ghidul nu apasă butoane din aplicație, nu deschide formulare și nu modifică
programările, comenzile, stocurile sau setările calendarului. Poate derula
temporar pentru a aduce un element în vedere; pozițiile de derulare se
restabilesc la închidere. Focusul rămâne în ghid cât este deschis. O fereastră
modală importantă are prioritate: ghidul nu pornește peste ea și se închide dacă
o asemenea fereastră apare ulterior. Pentru Materiale comandate, formularul de releveu și cotarea fotografiei se permite
explicit doar dialogul părinte care conține butonul său de ajutor. Un al doilea
dialog, inclusiv cel de recepție sau factură, păstrează prioritatea și închide
ghidul. Celelalte ghiduri nu primesc această excepție.

## Stocare și consum

Nu sunt necesare colecții, câmpuri sau variabile de mediu noi. Este utilizată
colecția existentă `workflow_issue_commits`, cu `kind=cursor`,
`issue_key=tour:<userId>` și fingerprint `tutorial:<id>:v<versiune>:<acțiune>`.
Serverul derivă utilizatorul din sesiunea autentificată, fără a accepta un
utilizator țintă din cerere. Colecția rămâne inaccesibilă direct din browser.

Marcajele de închidere și finalizare sunt independente și imuabile; cererile
repetate sau simultane nu dublează date și nu retrogradează o finalizare.
Se păstrează o copie locală per cont și versiune pentru indisponibilitatea
temporară a serverului. Dacă salvarea eșuează, apare opțiunea de reîncercare;
la următoarea încărcare se încearcă sincronizarea progresului local mai nou.

Citirea se face o dată per cont/ghid în sesiunea paginii și este deduplicată.
Scrierile au loc doar la închidere/finalizare. Nu există polling, cron sau
abonamente Realtime suplimentare. Preferința salvată pe server este preluată
și de celelalte calculatoare la încărcarea paginii.

## Extindere

`lib/guidedTours.ts` definește pașii și versiunile. `GuidedTour` este motorul
vizual comun, iar `TutorialLauncher` gestionează invitația, reluarea și
preferința. Ancorele folosesc atribute DOM stabile, nu coordonate fixe.
Redimensionarea, derularea și zoom-ul CSS recalculează evidențierea.

Pentru o pagină nouă: înregistrează identificatorul și versiunea, definește
pașii, adaugă ancore stabile și montează un singur launcher pe pagina activă.
Crește versiunea doar când este justificată o nouă invitație pentru utilizatorii
care au parcurs deja ghidul.

## Verificare

`npm run test:tutorials` verifică geometria, conturile, cache-ul, sincronizarea,
concurența, originea cererilor și dezactivarea globală, cu PocketBase izolat în
`Test_Output`. Executabilul local de test este o dependență separată, neversionată.
