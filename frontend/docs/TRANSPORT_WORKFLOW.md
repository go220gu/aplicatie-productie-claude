# Transport — vederea programului zilnic

Punctul 14, etapa 1. Implementat la 10 noiembrie 2026.

## Interfață

- Pagina se deschide implicit în „Programul zilei”. Legătura existentă `?tab=librarie` continuă să deschidă librăria de adrese.
- Selecția mașinii și data programului apar în aceeași bară compactă. Se păstrează mașina și data folosite anterior; denumirea „Programul zilei” se referă la ziua selectată, fără resetarea automată a datei la fiecare vizită.
- Programul ocupă întreaga lățime atunci când harta este închisă. „Arată harta” extinde zona traseului; pe ecrane mari programul și harta se afișează alăturat, pe telefon se așază vertical.
- Harta este montată la cerere și recalculată cu punctul de plecare și adresele din ordinea programului. Se păstrează harta existentă, statisticile, segmentele și redimensionarea. Înălțimea aleasă rămâne memorată.
- „Administrare → Administrare mașini” deschide formularul existent. Meniul se închide cu Escape, prin click în exterior sau după alegerea acțiunii.
- Filtrele active indică mașina și data. „Resetează filtrele” revine la data curentă și elimină selecția mașinii. Punctul de plecare este păstrat; resetarea nu modifică opririle și nu scrie în PocketBase.
- Acțiunea existentă pentru taskuri diverse este etichetată „Altă oprire”; formularul și salvarea sunt cele existente.
- Memorarea locală îmbină proprietățile din `transport_state`, astfel încât salvarea tabului să nu elimine mașina, data și punctul de plecare.

## Păstrarea operațiunilor

Nu se modifică schema sau colecțiile. Au fost păstrate funcțiile existente de încărcare, adăugare, reordonare, actualizare a adresei, ștergere, salvare a programului, administrare a mașinilor, librărie, previzualizare săptămânală și export PDF. Nu sunt schimbate regulile de acces în această etapă.

## Validare

- Comparația AST confirmă că 16 funcții/componente operaționale sunt neschimbate față de checkpoint.
- Testul Chrome izolat din `Test_Output/quick-quotes-preview/transport-check.cjs` verifică pagina reală, vederea implicită și deep link-ul, memorarea mașinii/datei, harta extensibilă și datele traseului, accesul la formularul mașinilor, filtrele și resetarea fără scrieri, modificarea adreselor, salvarea explicită, previzualizarea săptămânii, adăugarea unei opriri și telefonul.
- PocketBase, Google Maps, autocompletarea și drag-and-drop sunt substituite în test. Nu sunt apelate servicii reale; calculul real Google, gestul drag-and-drop și generarea PDF nu sunt executate de test. Implementările lor nu au fost modificate.
- Verificarea TypeScript nu raportează erori în Transport; proiectul păstrează cele 27 de erori preexistente din alte zone. Numărul problemelor ESLint ale paginii nu crește.

Rollback: `Rollback/2026-11-10-transport-daily-view/README.md`.
