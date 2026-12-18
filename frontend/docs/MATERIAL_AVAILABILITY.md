# Situația materialelor în calendar și pregătirea producției

Indicatorul mic de colet, lângă scutul pregătirii, apare în calendarele care folosesc indicatorul comun de producție, inclusiv pe lucrările utilajelor și în modul operator. Nu modifică fundalul sau înălțimea cartonașelor. La apăsare deschide situația materialelor și păstrează deschis sertarul utilajului din care a fost lansat. Același panou, restrâns implicit, este disponibil în pregătirea producției din fișa comenzii și în fereastra comună de pregătire din calendar.

## Semnificație

- **Materiale asigurate**: toate pozițiile necesarului au rezervări valide care acoperă cantitatea cerută, iar sursa fizică acoperă rezervările active ale tuturor comenzilor.
- **Parțial asigurate**: cel puțin o poziție este acoperită integral sau parțial, dar există cantități neacoperite.
- **Necesar neacoperit**: nu există acoperire validă pentru pozițiile necesarului.
- **Materiale de verificat**: necesar incomplet/duplicat, rezervare cu identificare schimbată, sursă modificată/ștearsă, deficit fizic, recepție cu identificare schimbată sau rezervare rămasă după ștergerea rândului de necesar.
- **Fără necesar structurat**: nu este completat necesarul sau este un task independent. Nu înseamnă că materialele sunt asigurate.
- **Materiale neverificate**: date indisponibile, cerere eșuată ori structură neinterpretabilă. Nu păstrează un rezultat verde ca și cum ar fi actual după o verificare eșuată.

Calculul folosește `comenzi.necesar_aprovizionare` salvat și evidențele existente din `workflow_issue_commits`. Nu folosește modificările nesalvate din formulare. Consumurile din estimare care nu au fost transferate explicit în necesar nu sunt incluse. Un necesar parțial completat nu poate dovedi că întregul proiect are toate materialele necesare: indicatorul arată exclusiv acoperirea pozițiilor declarate.

O recepție, un transfer în magazie sau marcajul vechi „în stoc” nu rezervă automat pentru comandă. Pentru acoperire este necesară rezervarea explicită. Conversia folosește factorul și identitatea sursei rezervate; nu se ghicește după denumire și nu se recalculează o rezervare veche cu un factor nou.

Panoul arată, pentru fiecare poziție și în unitatea sa, **necesar, primit, rezervat, neacoperit**. Nu însumează mp, ml și bucăți într-un total comun. Rezervările invalide nu contribuie la cantitatea asigurată, chiar dacă stocul general ar părea suficient. Un deficit comun unei surse cere verificarea tuturor rezervărilor pe acea sursă; nu se atribuie arbitrar prioritate unei comenzi.

Taskurile fără consum structurat rămân la verificare manuală. Identitatea tehnică `machine-task:...` nu moștenește automat consumul întregii comenzi după legare; planificarea și pregătirea unei operații rămân distincte de necesarul general al comenzii.

## Actualizare și acces

`MaterialAvailabilityProvider` înregistrează lucrările vizibile, deduplică aparițiile aceleiași comenzi și cere rezumate în loturi de maximum 50. Rândurile complete sunt cerute doar pentru o lucrare la deschiderea panoului de detalii. Indicatorii au cereri comune, nu câte o cerere pentru fiecare cartonaș.

Recepțiile și rezervările emit evenimente locale și semnale `storage` pentru celelalte ferestre. Sunt urmărite și schimbările comenzilor, materialelor și formatelor. Verificarea se repetă la revenire/focus, schimbarea vizibilității și la 15 secunde cât pagina este vizibilă; pe alte calculatoare, modificările jurnalelor private sunt observate prin această verificare periodică. Răspunsurile întârziate sunt ignorate după schimbarea domeniului sau demontare.

`POST /api/material-availability` verifică autentificarea, originea, lista de identificatori și activarea globală. Citirea păstrează regulile PocketBase ale comenzilor. Accesul este permis utilizatorilor cu drept de citire/editare în calendar, fișa comenzii sau aprovizionare, respectiv operatorilor verificați ca fiind asociați lucrării. Un simplu rol de operator nu oferă acces la alte lucrări.

Datele fizice și rezervările celorlalte comenzi sunt citite pe server numai pentru sursele necesare verificării, după autorizarea comenzilor solicitate. Nu sunt expuse prețuri, alte comenzi, clienții lor, cantitățile rezervate de ei sau întregul inventar unui utilizator care are doar drept de calendar. Proiecția nu acordă drept de editare a aprovizionării ori magaziei.

## Configurare

Administrare → Funcții și automatizări → **Situația materialelor în calendar**. Opțiunea depinde de **Pregătirea pentru producție** și **Rezervări de materiale**. Dezactivarea oprește panourile, indicatorii și verificările automate; endpoint-ul este verificat și pe server. Nu modifică rezervările, recepțiile sau stocurile existente. Nu sunt necesare câmpuri, colecții sau variabile Vercel noi.

Funcția este informativă. Nu confirmă automat secțiunea Materiale, nu blochează planificarea, nu schimbă stările comenzilor și nu creează rezervări.

## Verificare locală

1. O comandă cu necesar și recepție, fără rezervare: neacoperit.
2. Rezervă parțial, apoi integral: parțial, apoi asigurat.
3. Deschide detaliile și eliberează o rezervare din altă fereastră: indicatorul și tabelul se actualizează.
4. Verifică un necesar în mp rezervat din coli și factorul exact (ex. 6,2525 mp/coală).
5. Modifică un format sau reduce stocul fizic sub totalul rezervărilor: de verificat.
6. Verifică o comandă fără necesar și un task independent: fără necesar structurat, fără confirmare implicită.
7. Oprește/reactivează funcția din administrare: datele și aspectul cartonașelor se păstrează.

Au trecut 16 teste automate selectate, inclusiv regresiile recepțiilor, rezervărilor, transferurilor și notificărilor. Testele folosesc PocketBase 0.40.6 local izolat și Chrome cu servicii fictive. Browserul verifică deduplicarea cererilor, cele trei densități ale cartonașelor, păstrarea culorilor și înălțimilor, actualizarea locală și din altă fereastră, erorile/reîncercarea, telefonul, sertarul utilajului și oprirea/reactivarea globală. Comparația ESLint nu introduce mesaje noi; TypeScript păstrează cele 27 de erori preexistente.

Punct de revenire: `Rollback/2026-11-17-material-availability`. Nu s-au efectuat operațiuni în baza găzduită și nu s-a făcut deploy.
