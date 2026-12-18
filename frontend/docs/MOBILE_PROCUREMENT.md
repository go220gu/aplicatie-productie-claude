# Recepții, facturi și stoc de pe mobil

## Configurare PocketBase înainte de publicare

Codul nu modifică automat schema bazei de date. Configurarea se face o singură dată, în PocketBase, după un backup.

1. În colecția existentă `stoc_miscari`, adaugă un câmp **Text**, numit exact `lucrare`, opțional, cu maximum **300** de caractere. Dacă există deja, verifică setările lui. Acesta păstrează descrierea lucrării introdusă la o ieșire de stoc fără comandă asociată.
2. În **Settings → Import collections**, încarcă fișierul `pocketbase/procurement-invoices/collection.json` din proiect și selectează **Merge with the existing collections**. Previzualizarea trebuie să arate adăugarea unei singure colecții, `procurement_invoices`, fără ștergeri. Anulează dacă sunt propuse ștergeri.
3. Păstrează regulile API ale noii colecții blocate (`null`) și câmpul `image` protejat. Accesul la facturi este verificat de server, folosind utilizatorul autentificat și comenzile la care are acces.
4. **Batch Web API** trebuie să rămână activ. Colecțiile existente de recepții și verificări trebuie să fie configurate conform documentației lor; această etapă nu le înlocuiește.
5. În configurarea funcțiilor firmei, activează recepțiile din aprovizionare și transferul recepțiilor în stoc. Recepția și returul cer drepturi de editare atât în aprovizionare, cât și în magazie; atașarea facturilor cere editarea aprovizionării. Consultarea stocului prin QR cere acces la magazie.

Nu sunt necesare variabile Vercel noi. Se folosesc conexiunea PocketBase și acreditările de server existente. Publică apoi codul actualizat.

### Repararea unei colecții importate incomplet

Dacă vezi doar `id` și `created`, importul nu a adăugat câmpurile necesare. Folosește `pocketbase/procurement-invoices/repair-collection.json`, cu **Merge with the existing collections**. Fișierul conține identificatori stabili pentru câmpuri. Previzualizarea trebuie să arate completarea colecției `procurement_invoices`, fără ștergerea acesteia sau a altor colecții. Anulează dacă sunt propuse ștergeri. Nu șterge și nu recrea colecția.

Poți adăuga și manual câmpurile lipsă, din editarea colecției:

| Nume exact | Tip | Configurare |
| --- | --- | --- |
| `actor` | Text | Required, maximum 15 caractere; ID-ul utilizatorului, nu Relation |
| `links` | JSON | Required, maximum 65536 bytes |
| `image` | File | Required, maximum 1 fișier, 2500000 bytes, MIME: image/jpeg, image/png, image/webp; **Protected activat** |
| `created` | Autodate | On create activat, On update dezactivat; păstrează câmpul existent |

`id` rămâne câmpul de sistem. Toate cele cinci reguli API (List/View/Create/Update/Delete) rămân blocate, nu publice. După salvare, apasă reîncărcarea în „Materiale comandate” și încearcă atașarea unei fotografii.

## Utilizare

- Fișele de inventar afișează stocul fizic actual: vrac plus stocurile formatelor convertite în unitatea de bază. Data este tipărită lângă valoare, inclusiv pentru stoc zero.
- Scanarea QR deschide pagina existentă a materialului, cu adăugare, scoatere, alegerea formatului și ultimele cinci mișcări. Pentru scoatere, selectează o comandă prin căutare sau scrie o descriere a lucrării. Modificarea și înregistrarea în istoric se salvează împreună.
- În **Aprovizionare → Materiale comandate**, găsești materialele comandate și comanda de origine. **Recepționează** confirmă cantitatea rămasă; dacă materialul și formatul sunt identificate fără ambiguitate, transferul se face direct. **Recepție parțială** permite introducerea cantității efectiv sosite.
- În partea de sus poți combina filtrele **Roșu / Galben / Verde**, după fluxul de aprovizionare al comenzii, și bifa **Ignoră comenzile livrate**. Fără culori selectate, lista este goală. Filtrele se aplică și secțiunii „Recepționate”.
- Filtrele de flux și de comenzi livrate sunt trimise serverului: PocketBase selectează comenzile potrivite înainte de încărcarea materialelor și a recepțiilor. Facturile sunt căutate numai pentru comenzile din lotul filtrat. Lista apare progresiv, pe măsură ce sosesc loturile; schimbarea filtrului anulează încărcarea veche. Căutarea text și materialele ignorate sunt filtrate local în rezultatele acestor loturi.
- Butonul **Ignoră** ascunde un material din ambele secțiuni, fără să modifice comanda, recepția sau stocul. Din **Ignorate**, apasă **Readuce** pentru a anula ascunderea. Filtrele și materialele ignorate se memorează separat pentru fiecare utilizator în browserul curent; nu se sincronizează între dispozitive. Schimbarea filtrelor golește selecția pentru factură, pentru a evita atașarea la materiale ascunse.
- Dacă materialul sau formatul lipsește, fereastra cere asocierea ori crearea lui înaintea transferului. Materialele noi folosesc formularul comun din magazie. Formatele noi pornesc cu stoc zero; recepția adaugă cantitatea reală.
- Materialele primite apar în secțiunea **Recepționate**, care se poate restrânge. O recepție parțială poate apărea în ambele secțiuni: are atât cantitate primită, cât și cantitate încă de primit.
- „Recepționate” este ordonată descrescător după ultima recepție efectivă, nu după editarea comenzii. Un retur ori o schimbare a totalului comandat nu devine artificial o recepție nouă. Datele recepțiilor mai vechi se recuperează din jurnal; materialele vechi bifate manual „În stoc”, fără jurnal, apar la final cu dată indisponibilă.
- După deschiderea secțiunii **Recepționate**, materialele sunt grupate sub subheadere pliabile pentru fiecare zi, în fusul `Europe/Bucharest`. Data cea mai recentă este prima și se deschide implicit; zilele mai vechi pot fi deschise separat. Se păstrează selecția materialelor când restrângi o zi. Materialele fără dată verificabilă sunt grupate separat la final, fără a li se inventa o dată de recepție.
- Selectează unul sau mai multe rânduri și apasă **Fotografiază factura** pentru cameră sau **Alege fișier** pentru o imagine deja salvată pe calculator/telefon. Imaginea este comprimată înainte de încărcare. Simbolul verde deschide imaginea; apare și în tabelul obișnuit de aprovizionare. Factura poate fi atașată și după recepție.
- În previzualizarea imaginii, **Șterge factura** elimină imaginea de la toate materialele asociate, după confirmare. Butonul este disponibil numai cu drept de editare în aprovizionare și acces la toate comenzile facturii. Ștergerea nu modifică stocurile, recepțiile ori materialele. Nu sunt necesare câmpuri sau colecții suplimentare.
- Pentru materiale omise dintr-o factură deja încărcată: selectează rândurile suplimentare din **Materiale comandate**, inclusiv din **Recepționate**, apoi apasă **Factură existentă**. Caută după comandă, client sau material, verifică imaginea prin simbolul verde și apasă **Leagă factura**. Se reutilizează aceeași înregistrare și același fișier; toate asocierile anterioare rămân intacte. Reîncercările nu dublează legăturile, iar adăugările simultane sunt îmbinate prin Batch Web API și colecția existentă `workflow_issue_commits`.
- **Retur** cere cantitatea și motivul. Scade doar cantitatea transferată anterior prin recepție și o readuce în lista de comandate. Nu permite un retur peste cantitatea verificabilă sau peste stocul disponibil după rezervări. Factura rămâne asociată.

## Date și verificări

Starea efectivă „În stoc” provine din registrul recepțiilor, comun cu aprovizionarea. Operațiile nu rescriu integral lista materialelor din comandă, pentru a proteja editările simultane. Rândurile vechi marcate manual „În stoc” nu primesc artificial o recepție istorică: fără proveniență verificabilă, returul automat nu este disponibil.

Transferurile și retururile folosesc operații batch și identificatori stabili pentru reîncercări, ca o eroare de rețea să nu dubleze stocul. Facturile sunt imagini JPEG, PNG sau WebP, maximum 2,5 MB după comprimare, accesibile prin server și nu prin linkuri publice.

Validare efectuată cu PocketBase local izolat și în browser, inclusiv pe un ecran de 390 px: recepții integrale/parțiale, retur, protecția rezervărilor, permisiuni, facturi pe mai multe rânduri, QR și istoricul mișcărilor. Baza de date găzduită nu a fost modificată în timpul implementării.
