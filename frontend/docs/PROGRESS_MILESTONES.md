# Repere de progres pe utilaj

## Configurare

În **Administrare → Echipă și utilaje → Repere de progres**, selectează utilajul, definește procentele și textele, apoi apasă **Salvează reperele**. Maximum 12 repere per utilaj, cu procente distincte între 0 și 100 și texte de maximum 64 de caractere. Pentru limita JSON a colecției existente se validează și dimensiunea totală a textelor; o definiție prea mare este respinsă fără salvare parțială.

Implicit există marcaje procentuale simple. Pentru utilajul numit DTP sunt propuse: 10% Comandă preluată, 25% Trimis martor, 50% Primit BT, 75% Aprovizionat, 100% Pregătit fișiere de producție. Și acestea sunt editabile. Eliminarea tuturor reperelor păstrează sliderul simplu.

Administrarea definițiilor folosește aceleași drepturi de administrare ca panoul de funcții opționale. Accesul doar de vizualizare nu permite salvarea.

## Folosire

- La deschiderea unei comenzi din calendar, sub identificarea comenzii apar secțiunile collapsable pentru operațiile sale. Ordinea urmează workflow-ul; două operații pe același utilaj rămân distincte. Secțiunile pornesc închise.
- În fereastra comenzii din calendar, ajustezi oricâte bare și închizi fereastra cu ×, **Închide**, Escape sau click pe fundal. Toate ajustările de progres se salvează împreună, într-o singură operație, înainte de închidere. Butonul separat **Salvează progresul** a fost eliminat din această zonă. Butonul principal **Salvează** al celulei include în continuare și ajustările de progres, împreună cu celelalte câmpuri.
- În timpul salvării, fereastra rămâne deschisă și previne cererile repetate. Dacă salvarea eșuează, păstrează valorile introduse și afișează eroarea; poți reîncerca închiderea. Doar în acest caz este oferită și opțiunea explicită **Închide fără salvarea progresului**. Închiderea fără ajustări nu trimite cereri de salvare. Celelalte câmpuri ale celulei se păstrează prin butonul principal **Salvează**, ca înainte.
- Headerul cu data, slotul și butonul × rămâne fix în partea de sus când se derulează fereastra. Conturul exterior al ferestrei are colțuri drepte.
- Popup-ul separat de ajustare a progresului păstrează salvarea explicită și închiderea după succes.
- Bara comună apare și în modul operator, editorul de operații, popup-ul de ajustare și tooltip-ul ceasului. Ceasurile folosesc în continuare procentul real al operației, nu o copie a progresului.
- Textul fiecărui reper apare în tooltip. La tragere, sliderul se fixează exclusiv pe reperele active și pe un singur mijloc între fiecare două repere consecutive. Mijlocul se rotunjește în jos: între 25% și 50% apare 37%. Capetele 0% și 100% rămân accesibile. Excluderea unui reper recalculează mijloacele între reperele rămase; dacă nu există repere active, sliderul rămâne liber. Săgețile tastaturii parcurg aceleași opriri discrete. Câmpul numeric permite ajustări precise de 1%.
- Butonul sliderului și marcajele folosesc aceeași geometrie, cu un buton de 14 px și câte 7 px la extremități. Valoarea nativă a sliderului este corectată imediat la fiecare mișcare, inclusiv când oprirea calculată coincide cu valoarea React anterioară. Bara așteaptă încărcarea definiției înainte de a permite editarea.
- Sub bară apare un badge colorat cu pasul curent. La procentul exact al unui reper apare denumirea acestuia; între repere apare „În curs: [ultimul reper principal depășit]”. De exemplu, între „Trimis martor” la 25% și „Primit BT” la 50%, oprirea de 37% afișează „În curs: Trimis martor”. Finalizarea este evidențiată verde, pasul exact indigo, iar pasul în curs chihlimbar. Excluderile sunt luate în calcul și pentru denumire.
- **×** deasupra reperului înseamnă **Nu se aplică acestei operații**. Marcajul gri se poate reactiva prin același buton. Această opțiune se salvează imediat și nu modifică procentul, statusul, programarea sau definiția globală a utilajului.
- DUMMY păstrează cele trei stări existente: neînceput, în progres, terminat.

Progresul continuă să folosească mecanismele existente de salvare, status și finalizare. Reperele sunt ajutor vizual; nu înlocuiesc regulile de start, finalizare, dependențe sau probleme.

## Definiții și permisiuni

La prima folosire a reperelor unei lucrări, definițiile operațiilor reale sunt memorate separat. Modificarea ulterioară a profilului unui utilaj nu schimbă automat semnificația progresului lucrărilor existente. Administratorii și utilizatorii cu drept delegat de ajustare pot folosi **↻** lângă bara operației pentru a prelua explicit definiția actuală, după confirmare. Procentul rămâne același; excluderile sunt păstrate pentru reperele care există în continuare cu același identificator.

În calendar, ajustarea respectă permisiunea existentă pentru progres și opțiunea globală „Controlul operațiilor din calendar”. Operatorii pot marca excluderi numai pentru operațiile propriilor utilaje. Un utilizator cu acces doar de vizualizare poate vedea reperele, dar nu le poate modifica. Modificările concurente sunt protejate prin versiuni și verificări atomice; un conflict cere reîncărcare, fără suprascriere silențioasă.

În panoul de funcții opționale, **Repere de progres pe utilaj** poate fi oprită global. Barele simple și datele de progres rămân disponibile; configurațiile și excluderile sunt păstrate pentru reactivare.

## Stocare și publicare

Nu sunt necesare colecții sau câmpuri PocketBase noi și nici variabile Vercel noi. Se reutilizează colecția privată `workflow_issue_commits`, deja configurată, și Batch Web API. Sunt necesare aceleași credențiale server ca pentru workflow și funcțiile opționale.

Înregistrările au fingerprint-uri distincte `progress-milestones:profile`, `progress-milestones:operation` și `progress-milestones:guard`. Cheile operațiilor sunt derivate din workflow, nod și utilaj; mai multe operații ale aceleiași comenzi au excluderi independente. Cheile de grup sunt hash-uri pentru compatibilitate cu limita existentă de 30 de caractere. Cursorul rămâne sub limita de 2048 de octeți. Snapshot-urile nu rescriu JSON-ul planificării, căile sau notele taskurilor.

## Verificare și revenire

Testele din `scripts/workflows.test.mjs` rulează pe PocketBase 0.40.6 izolat și acoperă definiții, dimensiunea JSON, autorizare, citiri concurente, snapshot-uri, excluderi, conflicte și taskuri fără comandă. Verificările Chrome folosesc componentele reale cu servicii simulate pentru administrare, operator și calendare.

Checkpoint: `Rollback/2026-11-24-progress-milestones`. Revenirea privește fișierele din manifest; nu șterge date sau configurații din PocketBase.
