# Meniul contextual — punctul 8

Meniul comun păstrează funcțiile existente și preferințele `vertex_menu_prefs`. Prima deschidere este compactă; „Mai multe acțiuni” afișează secțiunile suplimentare. Restrângerea acestui grup ascunde secțiunile fără să le demonteze, astfel încât textele deja introduse în secțiunile deschise să rămână disponibile.

## Contexte

- **Comenzi, dashboard, calendar principal:** Planificare (deschisă inițial), Gestionare fișiere și progresul manual dacă acesta este activat în preferințele meniului.
- **Calendarul/fereastra unui utilaj:** acces rapid la editorul existent „Progres · Gata · Problemă”, la detaliile operației și la fișiere. Planificarea generală a comenzii și activarea/oprirea sa în producție rămân în varianta extinsă; nu sunt confundate cu starea unei operații.
- **Calendar principal, comandă planificată pe utilaje:** editorul de stare este disponibil și de aici. Dacă există mai multe operații, se folosește selectorul existent din editor.
- **Gantt utilaj:** progresul (dacă este activat), ajustarea perioadei și planificarea sunt prioritare. Separarea, refacerea și ștergerea rămân accesibile în grupul extins.
- **Task fără comandă:** meniul dedicat, deja scurt, păstrează editarea și ștergerea și adaugă acces la același editor de stare.

Preferințele utilizatorului continuă să poată ascunde secțiuni. Restrângerea „Mai multe acțiuni” nu modifică aceste preferințe. Configurarea este accesibilă în continuare prin rotița din antet. Denumirile noi ale meniului comun sunt disponibile în română și engleză.

## Comportamente păstrate

Nu se modifică scrierile în PocketBase, calculele de progres, notificările, mesajele, taskurile rapide sau operațiile Gantt. Acțiunile de stare trimit către `CalendarOperationEditor` și mecanismul existent de editare, nu către o implementare paralelă. Drepturile de editare continuă să fie verificate.

Fereastra utilajului rămâne fixată cât timp este deschis meniul, editorul de stare sau formularul de detalii. Deschiderea Browse din meniul comun folosește portalul existent, deasupra meniului.

## Verificări

- Test browser izolat pe componentele reale ale meniului, ferestrei utilajului, editorului de stare și detaliilor; numai date și servicii simulate.
- Comparație structurală a celor 23 de funcții existente din meniu: neschimbate; fără erori ESLint suplimentare față de checkpoint.
- Cele 11 teste de operații în calendar trec.
- Suita de utilaje: 94/99 trec. Aceleași cinci teste de shortcuturi eșuează și cu sursele dinaintea etapei, deoarece simulatorul lor nu declară dependența `@/lib/saveFeedback`. Această etapă nu modifică shortcuturile sau acele teste.
- TypeScript: aceleași 27 de erori existente, fără erori raportate în fișierele acestei etape.

Nu sunt necesare colecții sau câmpuri noi. Checkpoint: `Rollback/2026-11-09-context-menu-quick-actions`.
