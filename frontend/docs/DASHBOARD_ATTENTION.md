# Dashboard — punctul 11

## Necesită intervenție

O zonă compactă apare înaintea widgeturilor Colegii mei, Situație globală și Sarcinile mele. Indicatorii deschid direct pe dashboard lista filtrată, cu paginare de câte 10 poziții. Filtrele personale și vizualizările salvate din celelalte pagini nu se modifică.

- **Comenzi întârziate**: termenul comenzii este înaintea zilei curente; comenzile livrate, anulate și cotațiile sunt excluse, la fel ca deadline-urile TBD sau nevalide. Compararea se face pe zi, fără a considera termenul de azi întârziat. Se folosește `termen_limita`, nu o recalculare a tranșelor.
- **Lucrări cu probleme**: operații cu `problem_active=true` sau statusul vechi `problem`, inclusiv taskuri fără comandă. Se folosesc numele utilajelor definite și regulile existente de identificare a cheilor. Unitatea de numărare este operația, nu comanda: aceeași comandă poate avea mai multe operații cu probleme. O problemă nerezolvată rămâne vizibilă chiar dacă operația este terminată.
- **Comenzi de prețuit**: statusul `necesar_preturi` sau codul configurat pentru denumirea Necesar prețuri, cu aceeași normalizare a denumirii folosită de transferul cotației AI.
- **Poziții de comandat**: rânduri numite, cu cantitate pozitivă și status necomandat (sau lipsă pentru date vechi), din necesarul salvat al comenzilor active. Se folosesc comenzile prezente în fluxul de aprovizionare, cu valorile existente oprit/in_curs/terminat. Rândurile deja comandate ori pe stoc sunt excluse. Nu se cumulează unități sau formate diferite și nu se importă estimări automat.

Listele și contoarele folosesc aceleași date clasificate, fără calcule paralele. Problemele fără comandă duc către modul operator cu utilajul selectat, dacă accesul permite, sau către calendar. Comenzile duc către fișa lor dacă aceasta este permisă, iar materialele către centralizatorul de aprovizionare al comenzii.

## Acces și actualizare

Indicatorii comerciali respectă `lista_comenzi`, problemele respectă `calendar`, iar necesarul respectă `aprovizionare`. Deschiderea fișei sau a modului operator respectă `fise_comanda` și `mod_operator`. Dreptul de vizualizare permite citirea indicatorilor, fără acțiuni de scriere în această zonă. Regulile PocketBase continuă să limiteze înregistrările efectiv accesibile.

Datele sunt citite separat, cu câmpuri limitate la cele necesare indicatorilor. Nu se cer planificări și taskuri fără comandă dacă utilizatorul nu are acces la indicatorul de probleme. Există actualizare realtime cu debounce, reîncărcare manuală și protecție împotriva răspunsurilor întârziate. Schimbarea zilei actualizează clasificarea întârzierilor.

O eroare de citire afișează „—” și opțiunea de reîncercare, nu zero. Eșecul citirii taskurilor sau utilajelor afectează indicatorul de probleme; ceilalți indicatori rămân disponibili dacă citirea comenzilor a reușit.

## Instrumente și funcțiile păstrate

Generatorul de cutii și generatorul de etichete sunt în Instrumente, pe desktop și telefon. Sunt deschise aceleași componente existente. Calendarul și Comandă nouă rămân în antet. Widgeturile, ordonările, filtrele, taskurile personale și meniul contextual existent își păstrează funcționarea.

Nu sunt modificări de schemă, scrieri în baza de date sau apeluri AI pentru calcularea indicatorilor.

## Verificări

- Șase teste de clasificare: zile-limită, statusuri, probleme pe operații, taskuri fără comandă, necesar cu cantități/unități diferite și lipsa mutațiilor asupra datelor de intrare. Rulare: `node --test scripts/dashboard-attention.test.mjs` din frontend.
- Browser izolat cu dashboard-ul și generatoarele reale: indicatori, liste/paginare/legături, eroare parțială/reîncercare, realtime, acces restricționat fără cereri pentru taskuri, Instrumente, Escape, telefon și engleză. Exclusiv date și servicii simulate; animațiile și gesturile DnD sunt simulate în fixture.
- 14 funcții și componente existente ale dashboard-ului verificate structural ca neschimbate. Fără erori ESLint suplimentare; fișierele noi trec ESLint.
- TypeScript păstrează cele 27 de erori cunoscute din alte fișiere; fără erori în fișierele acestei etape.

Checkpoint: `Rollback/2026-11-09-dashboard-attention`.
