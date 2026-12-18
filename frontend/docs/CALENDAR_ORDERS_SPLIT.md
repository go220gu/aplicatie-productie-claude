# Lista de comenzi sub calendar

Prima etapă a transformării calendarului în punctul central de lucru. Nu introduce colecții, câmpuri PocketBase sau variabile de mediu noi.

## Utilizare

- În partea de jos a calendarului, click pe „Comenzi” sau pe săgeată deschide/închide lista.
- Trage separatorul în sus/jos pentru a regla înălțimea listei între 20% și 65% din spațiul comun. Tragerea în apropierea marginii de jos închide lista.
- Cu separatorul focalizat: săgeată sus/jos ajustează înălțimea, Home închide, End mărește, Enter/Space deschide/închide.
- Dimensiunea și starea deschis/închis sunt salvate per utilizator în browser, inclusiv după navigare sau reîncărcare. Fereastra detașată poate folosi aceeași funcție.
- Lista reutilizează componenta paginii `/comenzi`, cu aceleași vederi, căutare, sortări, coloane, meniuri contextuale și paginare. Pagina separată păstrează reordonarea manuală; în panoul calendarului mânerul programează comanda.
- „Ascunde filtrele” strânge vederile, căutarea, sortarea și explicațiile filtrelor. Filtrele se aplică în continuare; „Arată filtrele” readuce aceleași valori. Preferința este memorată per utilizator în browser, separat pentru panoul calendarului și pagina de comenzi.
- Sliderul „Zoom” de lângă ajutorul calendarului reglează grila între 60% și 120%, cu pași de 5%. Butonul procentual revine la 100%. Preferința este memorată per utilizator în browser. Lista, ferestrele de editare și exportul PDF nu sunt redimensionate. Controalele se aplică și în calendarul detașat.
- Trage comanda de mânerul din stânga pe o celulă sau pe un utilaj. Panoul include mâner și pentru afișarea mobilă. Lista păstrează comanda după programare.
- Pe o celulă ocupată se caută următorul slot liber, fără înlocuirea cartonașului. Se poate programa și în sertarul „Așteptare”.
- Drop-ul pe utilaj trece prin mecanismul existent de asociere cu workflow-ul. Regulile de status „În producție” și confirmarea pentru Livrată/On hold rămân valabile.
- Renunțarea la drag sau drop-ul înapoi în listă nu programează nimic. Celulele ascunse de scroll în spatele listei nu sunt destinații de drop.

## Administrare și permisiuni

În panoul existent de funcții opționale, grupa „Calendar”, opțiunea **Lista de comenzi sub calendar** controlează funcția pentru toată firma. Dezactivarea nu modifică programările sau preferințele memorate.

Panoul apare doar celor cu acces la lista de comenzi. Programarea este disponibilă doar celor cu drept de editare în calendar. Drepturile PocketBase continuă să se aplice salvării. Montarea/demontarea listei dezabonează numai propriile abonamente realtime, păstrând abonamentele calendarului și ale providerelor comune.

Opțiunile globale „Zoom pentru calendar” și „Ascunderea filtrelor din comenzi” permit oprirea acestor controale. Fără zoom, grila revine vizual la 100%; fără ascundere, filtrele sunt afișate. Preferințele individuale sunt păstrate pentru reactivare. Containerul listei integrate este un `<div>`, astfel încât regula globală a sidebar-ului pentru `<main>` să nu adauge încă o margine laterală. Celulele rândurilor reutilizate au chei React normalizate.

## Verificare și revenire

Testele `scripts/calendar-order-placement.test.mjs` acoperă salvarea, sloturile ocupate, permisiunile, răspunsurile pierdute, erorile și rutarea drop-urilor către calendar/utilaje. Verificarea Chrome folosește paginile și componentele reale, cu PocketBase simulat, fără acces la baza găzduită.

Checkpoint: `Rollback/2026-11-24-calendar-orders-split`. Scriptul `restore.ps1 -CheckOnly` verifică integritatea și oprește revenirea dacă fișierele au fost modificate ulterior. Revenirea privește numai codul din manifest; nu șterge date din PocketBase.

Etapele următoare ale cererii sunt reperele configurabile per utilaj și integrarea barei comune în operator și ferestrele calendarului. Acestea nu sunt incluse în acest checkpoint.
