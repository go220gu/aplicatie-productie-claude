# Relevee — formular simplificat și fotografii cotate

## Utilizare

1. În **Calendar** și **Comenzi**, în dreapta barei de sus apar împreună **Comandă Nouă** (formularul obișnuit) și **Releveu nou**. Salvarea închide formularul și păstrează pagina de pornire.
2. În formularul de releveu selectează clientul din baza existentă, denumirea, agentul, prioritatea și deadline-ul: dată fixă, TBD sau interval. Utilajele/departamentele și persoanele folosesc selectoarele existente de etichete. Completează detaliile și adaugă opțional referințe vizuale (imagini sau PDF). O imagine este comprimată în browser; un PDF poate avea maximum 3 MB.
3. Opțional caută **Comanda mamă**. Din releveu există legătură în sus spre comandă; în fișa comenzii sunt afișate releveele asociate pe care utilizatorul are dreptul să le consulte. O comandă poate avea mai multe relevee.
4. Salvează. Lucrarea apare în lista de comenzi și poate fi trasă în calendar. Are eticheta **RELEVEU** și culoare cyan; o problemă activă rămâne evidențiată cu roșu. Programarea nu îi schimbă statusul în „În producție”. Deschiderea cartonașului duce la interfața nouă; nu sunt afișate barele de producție. Nu sunt necesare articole, logistică, estimări sau un status ales de utilizator.
5. Pe telefon: **Mod hală → Releveele mele**. Selectează lucrarea pentru detalii și referințe.
6. **Mod photo** apelează camera telefonului. Există și **Încarcă fotografie din galerie**. După captură și salvare apare fotografia pe un ecran dedicat întregului spațiu al aplicației. Camera, barele sistemului și tastatura sunt gestionate de browser/telefon.
7. **+D** începe o cotă. Pentru touch, crucea semitransparentă se află la 96 px deasupra degetului: ține apăsat, poziționează, ridică; repetă pentru al doilea punct. Completează sus denumirea, confirmă, apoi valoarea în **mm**, confirmă și completează opțional **Observații** (pe mai multe rânduri). Confirmarea finală salvează cota; dacă observațiile sunt goale nu se stochează text. Se salvează automat și se revine la **+D / +P / Done**.
8. Pe fotografie apar săgeata punctată și litera A, B, C… Valorile nu sunt calculate din perspectivă. Atinge litera pentru a modifica denumirea/valoarea sau a șterge cota. **Undo** anulează un punct în curs sau ultima modificare salvată în sesiunea de editare a fotografiei.
9. **+P** adaugă altă fotografie. **Done** revine la detaliile releveului, cu miniaturi cotate. Miniaturile pot fi redeschise; **X** șterge o fotografie și cotele ei după confirmare.
10. **Export PDF** încarcă datele salvate și creează raportul în browser: detalii și miniaturi pe copertă, apoi fiecare fotografie cu literele cotelor și tabelul **Literă / Denumire / Valoare (mm) / Observații**. Dacă detaliile, miniaturile sau legenda sunt prea lungi, se adaugă pagini de continuare. O fotografie lipsă oprește exportul, fără omiterea ei în tăcere.

Fotografiile și cotele confirmate se salvează automat. O cotă incompletă rămâne locală până la confirmarea valorii. Nu există sincronizare offline. La eroare de salvare valorile rămân în editor pentru reîncercare; la modificări concurente serverul verifică revizia și respinge suprascrierea. Reîncercarea creării lucrării sau încărcării aceleiași fotografii nu produce duplicate.

## Poziționare precisă pe telefon

Cursorul de cotare este la **96 px deasupra degetului**. În timpul apăsării și glisării apare o lupă flotantă **4×**, pe partea opusă cursorului, care arată zona fotografiei vizată. Eliberarea degetului fixează punctul; anularea gestului nu îl fixează.

Pentru cote existente, apasă litera și **Reglează punctele** sau alege direct cota din lista de deasupra fotografiei. Selectează **Punct A** ori **Punct B**, apoi atinge și glisează pe fotografie pentru a repoziționa numai acel capăt. Selecția explicită permite ajustarea cotelor foarte apropiate. **Undo** revine la poziția anterioară; **Salvează** confirmă pozițiile fără a modifica valoarea măsurată. Modificările salvate apar și în PDF; **Anulează cota** abandonează ajustările locale.

Referințele vizuale se pot adăuga și prin **Ctrl+V**, după click în zona punctată a formularului. Fișierele noi se adaugă la selecția existentă și pot fi eliminate individual înainte de salvare. Câmpurile de utilaje și persoane păstrează intrările aliniate, cu etichetele selectate dedesubt.

Pentru ștergerea întregului releveu folosește coșul de pe cartonașul din calendar sau acțiunea de ștergere din dreapta listei de comenzi. Confirmarea elimină lucrarea, fotografiile cu cote, referințele și programările asociate; comanda mamă rămâne neatinsă. Serverul cere drept de creare/editare și acces la releveu. Curățarea rulează în loturi mici și poate fi reluată după întrerupere. Metadatele păstrează un marcaj de ștergere, pentru a împiedica salvările concurente și a permite reluarea fără duplicate.

## Titluri, cote scurte și raport navigabil

Pe desktop, pagina releveului folosește lățimea disponibilă: detaliile, adresa și referințele sunt într-o coloană laterală, iar galeria și acțiunile foto/PDF în coloana principală. Numărul coloanelor de fotografii se adaptează spațiului. Pe telefon și tabletă, secțiunile rămân așezate vertical.

În lista de comenzi, tabul **Toate** respectă aceleași filtre ca orice alt tab, inclusiv pentru statusul **Relevee**. Dacă sunt bifate statusuri, apar doar cele selectate; fără nicio bifă nu se aplică restricția pe status. Numărătoarea tabului și filtrarea locală folosesc aceleași reguli, fără includerea forțată a releveelor.

În modul foto, câmpul **Titlu fotografie · opțional** acceptă maximum 150 de caractere. Bifa salvează titlul fără a schimba cotele; **Done** salvează și un titlu încă neconfirmat înainte de închidere. Pentru **+P**, confirmă mai întâi titlul prin bifă, astfel încât camera să fie apelată direct prin gestul utilizatorului. Titlul apare pe miniatură și în raport. Stocarea folosește JSON-ul existent `site_survey_items.data.title`, fără modificări de schemă.

Cotele cu puncte apropiate folosesc o linie de cotare decalată, linii ajutătoare și săgeți exterioare. Punctele măsurate nu se mută; litera este separată de segment. Săgețile sunt pline, iar stratul alb de contrast al cotelor normale începe în interiorul săgeților. Aceeași geometrie este folosită în interfață și PDF.

Pentru aranjare manuală, selectează litera unei cote (sau creionul din legendă), apoi **Poziționează cota**. Alege **Linie + literă** pentru deplasarea paralelă a liniei, cu linii ajutătoare către cele două puncte originale, sau **Doar litera** pentru mutarea independentă a etichetei. Glisează oriunde pe fotografie folosind crucea și lupa de precizie. **Automat** restabilește poziționarea implicită, **Undo** revine la ajustarea anterioară, iar **Salvează poziția** confirmă aranjamentul. Anularea nu modifică fotografia salvată.

Pozițiile sunt normalizate în `dimensions[].placement` din JSON-ul existent; nu sunt necesare câmpuri sau colecții noi. Denumirea, valoarea în mm și punctele măsurate nu se schimbă. Poziționarea se păstrează la redeschidere și la editarea valorii/observațiilor și este folosită de miniaturi, lupele de detaliu și exportul PDF.

Butonul cu ochiul **Ascunde cotele / Arată cotele** afișează fotografia curată, fără să șteargă măsurători sau să afecteze exportul. La adăugare sau reglare, marcajele sunt afișate pentru a putea lucra.

PDF-ul evidențiază cota aleasă printr-un contur portocaliu în jurul literei pe fotografie și al rândului din tabel, folosind acțiuni standard `SetOCGState`. Când fotografia și rândul sunt pe aceeași pagină, apăsarea unei litere schimbă numai evidențierea: nu mișcă pagina și nu modifică zoom-ul. Dacă tabelul continuă pe altă pagină, legăturile fac saltul necesar și păstrează zoom-ul și poziția orizontală (`XYZ` cu X și zoom `null`). Numai miniaturile de pe copertă încadrează fotografia integral (`FitR`). Selectarea altei cote din aceeași fotografie ascunde conturul precedent. Cititoarele fără suport pentru straturi nu afișează evidențierea; navigarea între pagini rămâne disponibilă. Nu se încorporează JavaScript, servicii externe sau pagini suplimentare pentru fiecare cotă. Generarea rămâne în browser.

În **Comenzi → + / Configurare Tab → Statusuri**, selectează numai **Relevee** pentru un tab dedicat. Nu este necesar un status nou în PocketBase; regula salvată folosește statusul tehnic existent `releveu`. Logistica ocupă un rând complet, iar dedesubt Etichetele folosesc întreaga lățime, cu căutare și numărul selecțiilor. Căutarea etichetelor nu elimină bifele deja alese.

## Legenda din aplicație

Deschide orice miniatură și apasă **Legendă**, lângă butonul cu ochiul. Sub fotografie apare tabelul **Cotă / Denumire / mm / Observații**, fără export sau descărcare. Apăsarea unei litere din tabel o evidențiază și pe fotografie; apăsarea unei litere de pe fotografie, cu legenda deschisă, evidențiază rândul. Butonul creion din dreptul cotei deschide editarea denumirii, valorii și observațiilor. Legenda se ascunde temporar în timpul editării și se poate închide separat.

Observațiile cotei sunt opționale, pe maximum 1000 de caractere, și se păstrează în JSON-ul cotei (`data.dimensions[].notes`). Cotele existente fără observații rămân compatibile. Mutarea punctelor, schimbarea titlului și Undo păstrează observațiile. Nu sunt necesare colecții sau câmpuri PocketBase noi. Numai actualizările fotografiei acceptă JSON de maximum 512 KB pentru fotografii cu multe cote și observații; celelalte rute își păstrează limitele anterioare.

## Navigarea și zoom-ul în Photo mode

În starea neutră (**+D / +P / Done**), glisează spre stânga pentru fotografia următoare sau spre dreapta pentru cea anterioară. Navigarea se oprește la prima/ultima fotografie. Există și săgeți explicite și un contor al fotografiilor. Un titlu modificat este salvat înainte de schimbare; dacă salvarea eșuează, fotografia rămâne deschisă cu textul păstrat.

Depărtează/apropie două degete pentru zoom între **100% și 600%**. La zoom mărit, glisarea cu un deget deplasează imaginea și nu schimbă fotografia. Butoanele **− / procent / +** permit reglajul; apăsarea procentului resetează la 100%. Săgețile pot schimba fotografia și când este mărită; fiecare fotografie se deschide la zoom normal.

În timpul definirii sau editării unei cote, gesturile de navigare și zoom sunt dezactivate. Dacă ai mărit înainte de **+D**, coordonatele cursorului sunt calculate prin transformarea SVG actuală, deci punctele se salvează în continuare corect pe fotografia originală. Zoom-ul și deplasarea sunt doar pentru vizualizare, nu modifică imaginea, cotele sau PDF-ul. Gesturile anulate și terminarea unui pinch nu declanșează navigare accidentală.

## Bara mobilă

Trage bara de mâner lângă o margine a ecranului (stânga, dreapta, sus sau jos) pentru ancorare; trage-o spre centru pentru desprindere. Butonul din dreapta minimizează/extinde bara. Poziția, marginea și starea minimizată se păstrează pe dispozitiv. Redimensionarea temporară produsă de tastatură păstrează ancora preferată. Tastatura virtuală și celelalte panouri își păstrează comportamentul existent.

## Acces

- Administratorii pot consulta toate releveele.
- Un utilizator vede lucrările create de el, cele atribuite prin eticheta sa de persoană și cele ale utilajelor/departamentelor din care face parte. Sunt recunoscute atât asocierile directe din utilizator, cât și operatorii legați prin etichete.
- Crearea/editarea formularului este permisă de dreptul de editare calendar/comenzi, dreptul de administrare sau selecția explicită existentă din **Administrare → Utilizatori → Relevee**.
- Fotografierea și cotarea unui releveu atribuit nu cer drept de editare a formularului comercial.
- Autorizația pentru fiecare releveu și fișier este verificată pe server. Lista este prefiltrată după atribuire și verificată din nou înainte de răspuns. Datele necesare listei se citesc în loturi, fără interogări individuale pentru fiecare client/agent/comandă.

## Compatibilitate și stocare

Se reutilizează colecțiile existente:

- `comenzi`: o lucrare distinctă cu status tehnic `releveu`, titlu `[Releveu] …` și identificator rezervat `rv2` urmat de 12 caractere hexazecimale. Nu se creează articole sau operațiuni de producție.
- `site_surveys`: identificatorul lucrării, owner, titlu, client, dată și legătura către aceeași lucrare de releveu.
- `site_survey_items`: câte o înregistrare pentru fiecare fotografie, cu fișierul **Protected** și JSON `data.version = 2`, cote normalizate pe imagine, revizie și semnătură pentru retry.
- `comenzi_simulari`: referințele vizuale ale lucrării.
- `workflow_issue_commits`: metadatele formularului (inclusiv comanda mamă și intervalul), revizia și garanțiile salvărilor concurente. Nu confunda legătura către lucrarea releveului cu legătura separată către comanda mamă.

**Nu sunt necesare colecții noi** dacă schema manuală precedentă este deja instalată. Trebuie să existe câmpul `site_surveys.order`, JSON `site_survey_items.data`, fișierul `photo` protejat și schema completă `workflow_issue_commits`. Regulile celor două colecții `site_*` rămân **Locked**; Batch Web API rămâne activat.

Dacă serverul indică o schemă incompletă, folosește `pocketbase/surveys/upgrade-manual.json` cu **Merge with the existing collections**, fără ștergeri. Pentru instalare de la zero există `pocketbase/surveys/collections.json` și schema comună a verificărilor. Nu reimporta dacă schema este deja funcțională.

Nu se adaugă variabile Vercel, API-uri AI, cron-uri sau polling global. Se folosește configurația serverului PocketBase deja existentă. PDF-ul și comprimarea fotografiilor rulează în browser.

## Arhiva veche

Editorul de schițe, uneltele vectoriale și vechile fluxuri de fotografiere nu mai sunt montate de paginile aplicației. **Arhiva releveelor vechi** din lista nouă permite consultarea/exportul PDF al datelor istorice. Datele și fotografiile nu sunt șterse și nu sunt convertite automat în lucrări noi.

Vechile rute de editare `/api/surveys` răspund **410**, cu excepția administrării accesului. Citirea arhivei și a imaginilor istorice rămâne disponibilă utilizatorilor autorizați. Aceste rute nu pot ocoli drepturile fotografiilor noi. Codul pentru interpretarea geometriei vechi este păstrat pentru raportul arhivei; nu este folosit la cotarea nouă. Reîncarcă taburile vechi după publicare.

## Verificare locală

`npm run test:survey-jobs`

În modul photo, la zoom 100%, glisarea orizontală cu un deget schimbă fotografia. Apropierea/depărtarea a două degete controlează continuu zoom-ul (100–600%); la zoom mărit, glisarea deplasează imaginea. Când se plasează sau se ajustează o cotă, aceste gesturi nu preiau controlul cursorului de precizie. Touchpad-ul virtual este suspendat cât timp modul photo este deschis și revine la închidere dacă era activ înainte; preferința sa salvată nu se schimbă.

Regresia pentru gesturi acoperă explicit transferul capturii touch de la imagine/etichetă la SVG: evenimentul `lostpointercapture` propagat de copil nu anulează gestul care continuă pe SVG. Pierderea efectivă a capturii SVG și `pointercancel` anulează în continuare corect gestul.

Testele folosesc PocketBase 0.40.6 izolat, imagini sintetice și fonturile locale, fără acces la baza găzduită sau AI. Acoperă atribuirea, accesul interzis, fișiere protejate, retry idempotent, salvări concurente, arhiva, PDF, succesiunea reală a handlerelor touch/denumire/valoare/autosalvare/Undo și exceptarea releveelor de la trecerea în producție.

Probă practică: creează din calendar un releveu atribuit contului tău/departamentului tău, programează-l, deschide-l din Mod hală pe telefon, fă o fotografie, cotează, corectează o valoare, folosește Undo, adaugă încă o fotografie și exportă PDF. Interacțiunea fizică a camerei și a tastaturii telefonului trebuie verificată pe dispozitiv.

## Suprafețe pe fotografie

În starea neutră, bara are cinci simboluri: **riglă** (cotă), **cameră** (fotografie), **plan** (suprafață), **bulă cu !** (callout) și **bifă** (terminat). Suprafața necesită minimum două cote: apasă cele două litere, apoi Continuă. Cotele selectate rămân evidențiate. Completează denumirea și alege separat dacă suprafața apare în legendă și dacă desenezi un contur.

Aria unei suprafețe de bază este **L × l**, din două cote considerate laturi ale unui dreptunghi în același plan. Milimetrii se convertesc în metri pătrați (`L × l / 1.000.000`). Conturul nu determină aria: fotografia are perspectivă și nu este folosită ca instrument de măsură. Pentru suprafețe compuse, descompune în dreptunghiuri și folosește calculul de mai jos.

Dacă alegi desenarea, cotele se ascund temporar. Plasează pe rând vârfurile cu același cursor de precizie și lupă ca la cote. După minimum trei puncte, apropierea la 22 px de primul vârf face snap și închide forma; există și **Închide conturul**. Undo elimină ultimul vârf. Contururile cu intersecții sau puncte repetate sunt respinse. Previzualizarea folosește o culoare aleasă dintr-o paletă, cu transparență; **Confirmă suprafața** salvează și readuce cotele, cu suprafețele ascunse. Fără desenare, salvarea revine direct la starea neutră.

Butonul cu **straturi** de sus arată/ascunde contururile. Butonul cu **calculator** deschide panoul compact **Suprafețe și calcule**, unde sunt păstrate și suprafețele care nu apar în legendă. Aici poți schimba vizibilitatea în legendă, șterge o suprafață sau calcula una nouă prin adunarea/scăderea a două suprafețe existente. Rezultatul este previzualizat; unul negativ cere corectarea surselor/ordinii.

Pentru un contur salvat, folosește creionul **Reglează conturul S…** din panoul de suprafețe sau din legendă. Poți alege suprafața și din selectorul existent de reglare a punctelor. Alege punctul numerotat din listă ori cu săgețile, apoi glisează pe fotografie cu același cursor de precizie și lupă. Nu trebuie să nimerești cu degetul un vârf foarte apropiat de altul. Undo anulează mutările locale; **Salvează conturul** păstrează noua geometrie și participă la Undo global. **Anulează** păstrează conturul original. Aria și formulele nu se schimbă la mutarea unui reper vizual; validarea împiedică salvarea unui contur autointersectat.

Exemplu: definește S1 „Perete” și S2 „Fereastră”, ambele fără contur și fără legendă, apoi calculează S3 = S1 − S2. Pentru S3 poți bifa legenda și desena opțional conturul. Suprafața primește un identificator stabil (S1, S2, …); ștergerea altor suprafețe nu renumerotează cele păstrate. Când modifici o cotă, toate suprafețele dependente se recalculează, inclusiv formulele compuse. Ștergerea unei surse folosite este blocată cu explicație; elimină întâi rezultatele dependente. Undo păstrează împreună cotele și suprafețele.

În legenda digitală, suprafețele bifate apar după cote, în **m²**. Apăsarea pe S1/S2 etc. evidențiază reperul și arată contururile dacă erau ascunse. O suprafață fără desen are doar rândul din legendă. Cele ascunse din legendă rămân disponibile în panoul de calcul.

PDF-ul include aceleași rânduri de legendă și două controale **Arată / ascunde cote**, **Arată / ascunde suprafețe**. Cotele pornesc vizibile, contururile ascunse. Apăsarea unui reper din tabel arată stratul corespunzător și evidențiază reperul/rândul, fără schimbarea zoom-ului și a centrării pe aceeași pagină; continuările de tabel păstrează navigarea între pagini. Se folosesc straturi PDF standard (OCG), fără JavaScript; interactivitatea depinde de suportul cititorului PDF. Tabelul rămâne lizibil independent de suportul butoanelor.

Pe paginile de continuare se repetă antetul și controalele de vizibilitate. Legăturile păstrează separat ținta fotografiei și prima apariție a rândului în tabel; o suprafață fără desen revine tot la fotografia sa. Chiar și o singură observație lungă, care împarte același rând între pagini, repetă litera și legătura pe fiecare fragment. Stratul/evidențierea se activează înainte de navigare. Lângă literele din continuări există și o săgeată separată spre fotografie: folosește o singură acțiune GoTo, cu încadrarea completă a paginii, pentru cititoarele care nu execută complet secvențele de acțiuni. În aceste cititoare poți selecta litera, apoi apăsa săgeata pentru a vedea fotografia. Corecțiile se aplică PDF-urilor exportate din nou, nu fișierelor deja descărcate.

Datele se păstrează în `site_survey_items.data.surfaces`, alături de cote. **Nu sunt necesare colecții sau câmpuri noi.** Serverul validează contururile, referințele și dependențele și recalculează aria, indiferent de valorile trimise de client. Salvările vechi care nu trimit suprafețe le păstrează. Se mențin verificările de acces și protecția împotriva salvărilor concurente.

## Callout-uri informative

Apasă bula cu **!**, alege **1 segment** sau **2 segmente**, apoi plasează punctele cu același cursor transparent și lupă: **vârf săgeată → cot opțional → etichetă**. Completează mențiunea și confirmă. Un callout are eticheta **!**; mai multe au **!1, !2…**, cu numărul mic în desen. Etichetele se renumerotează la ștergere.

Apasă reperul pentru editarea textului sau **Reglează punctele** pentru selectarea separată a săgeții, cotului sau etichetei. Există Undo și ștergere. Mențiunile apar în legenda digitală și PDF; apăsarea unui rând le evidențiază și reactivează stratul dacă era ascuns. Butonul cu bulă din bara superioară arată/ascunde doar callout-urile. PDF-ul repetă și controlul **Arată / ascunde mențiuni** pe paginile de continuare.

Callout-urile sunt salvate în `site_survey_items.data.callouts`; metadatele și punctele sunt validate pe server. Actualizările vechi care omit `callouts` păstrează mențiunile existente. Accesul, revisionarea și protecția fotografiilor rămân aceleași. Nu este necesară o migrare PocketBase.

## Adresa și modul hală

Formularul are **Adresă completă** opțională, păstrată în metadatele existente ale releveului. **Previzualizare Google Maps** încarcă la cerere harta folosită și în transport; modificarea textului nu lansează geocodări la fiecare tastă. După o corecție apasă **Actualizează harta**. Adresa este vizibilă în releveul de pe mobil și inclusă în raportul PDF. Apăsarea adresei sau a **Indicații de orientare** deschide Google Maps cu destinația completată. Harta poate necesita configurația Google existentă; legătura spre indicații funcționează și fără preview.

Modul hală folosește un aspect luminos, carduri pe un rând pe telefon, două coloane de la 768 px și o zonă laterală cu lucrări recente pe desktop (de la 1280 px). Lista de proiecte folosește carduri pe două/trei coloane pe ecrane mai mari. Navigarea și acțiunile existente sunt păstrate.

## Simboluri pentru callout-uri

Lângă textul mențiunii există **Alege simbol callout**. Librăria are căutare și categorii: repere, direcții (inclusiv diagonale, coturi și întoarceri U), electric, geometrie, montaj, manipulare și mediu. Alegerea înlocuiește semnul exclamării în desen și în legendă. Pentru mai multe callout-uri se păstrează un număr mic, inclusiv atunci când o vedere de detaliu arată doar o parte dintre ele. Simbolurile au aceleași definiții vectoriale în SVG și PDF, fără dependență de emoji sau fonturi speciale. Callout-urile existente fără `symbol` rămân cu semnul **!**.

## Vederi de detaliu

Pe o fotografie principală, bara neutră are și **lupa**. Alege 1 sau 2 segmente, apoi plasează punctul de interes → cotul opțional → poziția lupei, folosind cursorul și lupa de precizie. Se deschide camera. Confirmă fotografia, apoi adaugă cote, suprafețe sau callout-uri cu editorul normal. Butonul cu bifă se numește în această etapă **Alege încadrarea detaliului**.

În ecranul de încadrare, alege cerc sau pătrat rotunjit, mută forma cu degetul și redimensioneaz-o cu mânerul ori sliderul. Se păstrează fotografia integrală, nu doar pixelii din crop. Confirmarea leagă fotografic detaliul de poza principală și revine la aceasta. Dacă anulezi o încadrare nouă, fotografia capturată rămâne disponibilă ca fotografie normală; nu este ștearsă implicit.

Apasă lupa D1 / D2 etc. pentru a deschide cropul peste punctul indicat. Legenda este calculată pentru geometria vizibilă în crop; suprafețele fără contur rămân menționate fiindcă nu au o poziție desenată. Controalele de sus afectează detaliul, în timp ce straturile fotografiei principale își păstrează starea. **X** sau bifa închid lupa. Instrumentele de jos oferă editarea fotografiei de detaliu, schimbarea cropului, înlocuirea fotografiei și ștergerea detaliului. Înlocuirea cere confirmare, iar fotografia veche se șterge doar în aceeași tranzacție care salvează noua legătură. Editarea adnotărilor se salvează normal; anularea schimbării cropului nu anulează adnotările deja salvate.

Detaliile au un singur nivel: nu se introduc alte detalii în interiorul lor. O fotografie principală poate avea maximum 20 de detalii. Pentru a șterge separat fotografia principală, elimină mai întâi detaliile din ea; ștergerea întregului releveu curăță toate fotografiile.

În PDF, fotografia principală arată numai liniile și lupele detaliilor, fără cropuri suprapuse. Apasă lupa pentru pagina completă a detaliului, cu legenda și controalele sale. **Înapoi la fotografia principală** revine la sursă. Legăturile pentru cote/suprafețe/mențiuni rămân disponibile pe pagina detaliului.

Datele se păstrează în JSON-ul existent: `site_survey_items.data.details` pe fotografia principală, `detailParent` pe fotografia dependentă și `symbol` în callout-uri. **Nu se adaugă colecții sau câmpuri PocketBase.** Ruta `save-detail` validează apartenența la același releveu, forma cropului, lipsa ciclurilor și accesul utilizatorului. Legarea, înlocuirea și ștergerea folosesc Batch API și verificări de revizie pentru toate fotografiile afectate. Retrimiterea unei legături deja salvate nu creează duplicate. Dacă un coleg a modificat fotografia veche, înlocuirea/ștergerea este blocată până la reîncărcare.

## Galerie și încadrare salvată

După trasarea segmentelor unui detaliu, alege **Cameră** sau **Galerie**. Aceleași opțiuni sunt disponibile la înlocuirea fotografiei de detaliu.

Pe orice fotografie, inclusiv una principală, fă zoom cu gesturi sau +/− și deplasează imaginea. Butonul cu crop **Păstrează încadrarea**, lângă procentul de zoom, salvează vederea curentă. Aceasta este restaurată la redeschidere și folosită de miniaturi și PDF. Pentru a reveni la original, apasă procentul de zoom (reset la 100%), apoi **Păstrează încadrarea**. Operația păstrează fotografia integrală și toate adnotările; nu rescrie pixelii sau pozițiile cotelor. Datele sunt stocate în `site_survey_items.data.view` și validate pe server.

În fluxul de detaliu, **Alege încadrarea detaliului** salvează automat și zoom-ul curent înainte să deschidă editorul cropului. Editorul are și **Zoom / încadrează**, pentru pinch și deplasarea imaginii; cadrul arată zona care va fi păstrată. **Mută cadrul** revine la mutarea/redimensionarea formei. Confirmarea fixează cropul din lupă. PDF-ul afișează numai zona salvată și elementele vizibile/intersectate în legenda paginii, fără să elimine din date elementele din exterior.

## Inspecția temporară a detaliilor

Lupa deschisă peste fotografia principală poate fi mutată prin tragere și mărită sau micșorată cu două degete, rotița mouse-ului, butoanele +/− ori mânerul de redimensionare. Cadrul rămâne în limitele porțiunii vizibile a fotografiei. Controalele sunt accesibile și din tastatură. Legenda și butoanele de vizibilitate continuă să controleze detaliul deschis.

Poziția și dimensiunea sunt temporare: închiderea cu X (sau revenirea la fotografia principală) le resetează. Redeschiderea lupei folosește poziția și dimensiunea implicite. Nu se modifică fotografia, încadrarea salvată, cotele sau PDF-ul și nu se execută cereri de salvare pentru aceste gesturi.

## Încadrarea paginilor PDF

Raportul nou se deschide pe prima pagină A4 întreagă (OpenAction /Fit), cu afișare SinglePage. Toate legăturile care schimbă pagina — copertă, lupe, întoarcere, continuări de legendă și controalele lor — folosesc /Fit pentru întreaga pagină, nu FitR pentru fotografie sau o poziție XYZ. Selectarea unui reper ori schimbarea vizibilității pe aceeași pagină nu mută vederea. Zoom-ul manual rămâne posibil; la următoarea navigare pe altă pagină se revine la pagina întreagă. Reexportă PDF-ul pentru aplicarea modificărilor.
