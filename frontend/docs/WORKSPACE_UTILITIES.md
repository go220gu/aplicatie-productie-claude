# Fluxuri de producție — etapa 1: instrumente și echipă

Implementat la 10 noiembrie 2026. Checkpoint: `Rollback/2026-11-10-workspace-utilities`.

## Ce se poate testa

În lista de comenzi și calendar, butonul cu cheia, „Instrumente și echipă”, deschide:

- Generatorul de cutii existent.
- Generatorul de etichete existent.
- Panoul „Echipă · activitate colegi”.

Butonul folosește rândul de acțiuni existent; nu adaugă un rând permanent sau o bandă nouă. Meniul este randat în portal pentru a nu fi tăiat de bara cu derulare a calendarului. Generatoarele și panoul sunt încărcate la cerere.

Panoul echipei permite:

- Vizualizarea colegilor favoriți, folosind relația existentă `users.pinned_colleagues`, comună cu dashboard-ul.
- Afișarea tuturor colegilor accesibili și filtrarea după nume.
- Adăugarea/eliminarea favoriților cu steluța. Salvarea recitește lista curentă și trimite doar `pinned_colleagues`, păstrând rolurile și celelalte preferințe. Eșecurile sunt vizibile și pot fi reîncercate.
- Vizualizarea sesiunii de lucru curente din `work_sessions`, actualizată la 30 de secunde cât panoul este deschis și vizibil, plus la revenirea în fereastră.
- Deschiderea comenzii active, dacă utilizatorul are acces la fișele de comandă, respectând protecția navigării cu modificări nesalvate.
- Deschiderea previzualizării existente a taskurilor colegului prin apăsarea numelui.

Sesiunea activă nu este un indicator de prezență online. O sesiune fără comandă asociată este descrisă explicit; eroarea de citire a activității nu este prezentată drept lipsă de activitate.

Esc închide meniul sau panoul și restabilește focusul. În previzualizarea taskurilor, Esc închide întâi previzualizarea și păstrează panoul echipei. Navigarea prin Tab rămâne în dialogul activ.

## Limite și compatibilitate

Dashboard-ul, pagina de start aleasă per utilizator și instrumentele existente nu sunt eliminate sau modificate în această etapă. Nu se schimbă permisiunile PocketBase și nu se creează colecții sau câmpuri. Accesul efectiv la colegi, sesiuni și taskuri este supus regulilor existente.

Favoriții folosesc aceleași date ca dashboard-ul; un dashboard deja deschis într-o altă fereastră păstrează propriul mecanism existent de reîncărcare. Nu sunt introduse taskuri, conversații sau sisteme de notificări paralele.

În cele două pagini de lucru sunt adăugate numai importul și montarea componentei comune. Codul existent al comenzilor și calendarului rămâne identic.

## Validare

- `node --test scripts/team-activity.test.mjs` — 4 teste pentru câmpurile citite, alegerea sesiunii curente, salvarea favoriților fără rescrierea contului și reîncercare.
- Browser Chrome cu pagina reală de comenzi: generatoarele reale, previzualizarea existentă a taskurilor, favoriți și reîncercare, activitate și erori, protecția navigării, focus, portal și telefon.
- Browser Chrome cu pagina reală de calendar: deschiderea echipei și generatorului de cutii, păstrarea înălțimii barei, lipsa citirilor despre echipă când panoul este închis și meniul din bara cu derulare pe telefon.
- Verificările existente ale listei de comenzi trec în continuare. Testele folosesc PocketBase, drag-and-drop și alerte fictive; nu accesează servicii reale.
- ESLint trece pentru cele trei fișiere de implementare noi; cele două pagini nu introduc încălcări suplimentare. TypeScript nu raportează erori în această etapă și păstrează cele 27 de erori preexistente ale proiectului.

## Ordinea etapelor următoare

După testarea locală a acestei etape:

1. Probleme comune, responsabil, preluare și escaladare.
2. Pregătirea pentru producție și revizii confirmate.
3. Recepții parțiale și rezervări de materiale.
4. Succesiunea operațiilor, capacitate și verificare finală.

Aceste etape nu sunt implementate prin modificarea de față.
