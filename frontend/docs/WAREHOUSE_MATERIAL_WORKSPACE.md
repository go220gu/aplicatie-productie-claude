# Fișa materialului — punctul 10, etapa 1

## Organizare

Materialele folosesc aceeași fișă din magazie, cu patru secțiuni:

- **Date material**: identificare, unitate de bază, categorie și preț de bază. Unitatea de bază poate fi corectată din selector și se salvează prin Actualizează.
- **Formate și prețuri**: formatele materialului și cele asociate din catalog, prețurile, adăugarea unui format și legătura către asocierile cu catalogul.
- **Stoc**: totalul calculat, vracul, cantitățile pe formate, alertele de stoc și accesul la recepție.
- **Istoric**: intrările și ieșirile încărcate din `stoc_miscari`, păstrând limita de afișare existentă.

În lista obișnuită, expandarea unui material deschide Formate și prețuri. Editarea deschide Date material. QR PDF și ștergerea sunt grupate în Acțiuni. Imaginea materialului și lipirea acesteia sunt păstrate.

Câmpurile rămân montate între secțiuni. Există un singur editor pentru fiecare preț/stoc de format; sunt afișate coloanele potrivite secțiunii, fără copii paralele ale câmpurilor. Categoria, prețul de bază și stocul vrac se salvează cu butonul comun Actualizează. Prețurile și stocurile formatelor își păstrează salvarea la ieșirea din câmp și reîncercarea după eroare.

## Legături directe

`/magazie?material=ID&section=formats` deschide fișa materialului direct în Formate și prețuri. Sunt acceptate și `data`, `stock` și `history`; o valoare necunoscută revine la Date material. Permisiunile magaziei sunt respectate, inclusiv la accesul direct.

Din fișă, Asocieri cu catalogul de formate deschide `/setari/materiale?material=ID` cu materialul deja ales. Pagina de configurare are o legătură de întoarcere la fișa aceluiași material. Modificările nesalvate ale asocierilor beneficiază de protecția comună la navigare.

Citirea parametrilor URL este izolată într-o componentă cu Suspense, pentru a permite prerandarea buildului de producție.

## Limitele etapei

Se unifică organizarea editorului existent și accesul la materialul ales. Configurarea asocierilor cu catalogul rămâne pe ruta existentă: nu se migrează și nu se rescriu relațiile `formate_suportate`. Dialogul comun de creare a materialelor din estimări/AI și formularul de creare din magazie rămân funcționale. Unificarea lor completă poate fi abordată după validarea acestei etape.

Nu se schimbă calculele de stoc, conversiile, prețurile, notificările, procedurile de creare/ștergere sau schema PocketBase. Ruta `/magazie/adauga?id=ID`, folosită și de QR, rămâne neschimbată. Istoricul afișează mișcările înregistrate de fluxurile existente; această etapă nu introduce înregistrări suplimentare de istoric.

## Verificări

- Browser cu paginile și componentele reale, folosind exclusiv servicii și date simulate: navigarea secțiunilor, persistența editorilor, salvare/eșec/reîncercare, prețuri și cantități pe formate, creare format, istoric, legături în ambele sensuri, protecția asocierilor nesalvate, acces doar pentru vizualizare, telefon și etichetele noi în engleză.
- Comparație structurală: 22 de funcții existente de încărcare, salvare, preț, stoc, QR, imagine și asociere neschimbate; fără erori ESLint suplimentare.
- TypeScript raportează cele 27 de erori cunoscute din alte fișiere, fără erori în fișierele acestei etape.

Checkpoint: `Rollback/2026-11-09-warehouse-material-sections`.

## Corectarea unității de bază

Selectorul folosește aceleași unități ca formularul comun de creare a materialelor. O unitate veche din afara listei este păstrată dacă utilizatorul nu o schimbă. Câmpul intră în starea de modificări nesalvate și se salvează cu `unitate_masura`, împreună cu datele materialului. Erorile păstrează selecția pentru reîncercare, iar editările făcute în timpul unei salvări rămân nesalvate până la următoarea actualizare.

Este o corectare a unității, fără conversie automată a prețului, stocurilor numerice sau factorilor de conversie ai formatelor existente. Estimările deja salvate nu se rescriu. Acest comportament este explicat și lângă selector când se schimbă unitatea.

Testul în browser verifică salvarea, reîncercarea, revenirea în fișă, protecția la navigare, editările în timpul cererii, păstrarea valorilor formatelor și accesul doar pentru vizualizare. Checkpoint separat: `Rollback/2026-11-09-warehouse-base-unit`.
