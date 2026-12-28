# Lista de comenzi — prezentare și filtre

Punctul 14, etapa 2. Implementat la 10 noiembrie 2026.

## Interfață

- „Comandă nouă” rămâne acțiunea principală, cu aceeași destinație `/comenzi/noua`.
- „Opțiuni listă” grupează limita și exportul PDF, culorile discrete pentru etichete și afișarea coloanelor ascunse. Se păstrează starea și callback-urile existente. Meniul se închide la click în exterior sau Escape și este poziționat în interiorul ecranului pe telefon.
- Sortarea are un rezumat cu criteriul și direcția curente. La extindere sunt disponibile aceleași șapte controale și aceeași memorare locală; algoritmul sortării este neschimbat.
- Rezumatul filtrelor arată vederea selectată, căutarea, căutarea extinsă și regulile salvate: status inclus/exclus, prioritate, agent, logistică, etichete, planificare, deadline, tip de comandă, proprietar și interval. Etichetele folosesc denumirile din configurație unde sunt disponibile.
- „Resetează filtrele” golește căutarea, dezactivează căutarea extinsă, revine la vederea `toate` (sau prima vedere disponibilă) și pagina 1. Nu rescrie regulile salvate ale niciunei vederi. Excluderea anulatelor din vederea implicită rămâne vizibilă și activă. Sortarea și preferințele de coloane sunt păstrate.
- Statusul comenzii folosește aceeași etichetă rotundă pe desktop și telefon și păstrează culoarea configurată. Pentru culori hexazecimale deschise, textul este închis pentru lizibilitate.
- Fluxul rămâne format din patru indicatori compacți, în aceeași ordine și cu aceleași stări și culori. Tooltip-ul și eticheta accesibilă explică etapa și starea completă. Logistica păstrează iconul și chenarul; o legendă restrânsă explică diferențele dintre cele trei tipuri de informație.

## Funcționalitate și integrare

Nu sunt modificate filtrele efective, permisiunile, încărcarea datelor, salvarea vederilor, reordonarea, redimensionarea coloanelor, copierea cu Shift, editarea IBEE, ștergerea, marcarea livrării sau exportul PDF.

Extensia din `public/downloads/ibee-extension/` continuă să deschidă `/comenzi/noua?importIBee=...`; formularul din `app/comenzi/[id]/page.tsx` și tratarea parametrului `importIBee` nu au fost modificate în această etapă. Compatibilitatea a fost verificată prin inspecția traseului de integrare; nu s-a executat o importare din iBee real.

Nu sunt necesare colecții sau câmpuri noi în PocketBase.

## Validare

- Comparația AST cu checkpoint-ul a confirmat 19 funcții sau expresii operaționale neschimbate, inclusiv încărcarea, filtrarea, sortarea, reordonarea, editarea IBEE, marcarea livrării, preferințele, vederile și exportul.
- Testul Chrome izolat `Test_Output/quick-quotes-preview/orders-list-check.cjs` folosește pagina reală și date fictive. Verifică vederile și descrierea regulilor, căutarea simplă și extinsă, resetarea fără scrieri sau modificări de reguli, sortarea, contrastul statusului, fluxul și logistica, preferințele de afișare, formularul de configurare a vederilor, legarea meniului contextual, destinația pentru comandă nouă, telefonul și poziția meniului extins în viewport.
- PocketBase, drag-and-drop și meniul contextual complet sunt substituite în test. Nu se execută operațiuni pe baza de date reală, importul iBee, gesturi reale drag-and-drop sau generarea PDF; implementările acestora sunt păstrate.
- Componenta nouă trece ESLint. Verificarea diferențială a paginii nu introduce încălcări suplimentare. TypeScript păstrează cele 27 de erori preexistente din alte zone și nu raportează erori în fișierele acestei etape.

Rollback: `Rollback/2026-11-10-orders-list-presentation/README.md`.

## Compactarea antetului, fără modificări funcționale

10 noiembrie 2026 — rollback suplimentar: `Rollback/2026-11-10-orders-list-compact`.

- Dimensiuni reduse doar în partea de sus: titlu, butoane principale, taburi, căutare, checkbox, sortare, rezumatul regulilor și legendă. Rândurile și cartonașele comenzilor nu sunt micșorate.
- Titlul și activitatea curentă sunt așezate pe același rând unde există loc; antetul lasă spațiu pentru butonul sidebar-ului.
- Căutarea, căutarea avansată și sortarea împart un rând pe desktop și se așază pe mai multe rânduri pe ecrane înguste.
- Vederea, regulile, explicația, resetarea și legenda folosesc un rezumat flexibil compact. Toate informațiile și controalele existente sunt păstrate, inclusiv textele complete ale regulilor.
- Comparație cu aceeași interfață și aceleași date fictive: la 1500×950, începutul tabelului urcă de la 482 px la aproximativ 179 px; la 390×844, primul grup de cartonașe urcă de la aproximativ 610 px la 342 px. Valorile depind de lungimea regulilor, numărul de taburi și lățimea disponibilă.
- Testul browser existent trece înainte și după compactare, inclusiv cele șapte opțiuni de sortare extinse pe telefon, meniurile, filtrele, resetarea și preferințele. Comparația AST confirmă aceleași 19 operațiuni neschimbate. Nu se introduc probleme ESLint suplimentare. Se folosesc numai servicii fictive.
