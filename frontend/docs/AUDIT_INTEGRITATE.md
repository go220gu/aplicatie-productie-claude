# Verificare locală a integrității și recuperării datelor

23 decembrie 2026 · commit `aacbfe0` · evaluare defensivă parțială

## Modificări locale după audit

- Pagina de backup identifică serverul din `NEXT_PUBLIC_POCKETBASE_URL`. Administratorul vede numele gazdei și tipul serverului înainte să deschidă panoul. Adresa trebuie să fie HTTPS sau HTTP pe calculatorul local, fără cale suplimentară. La configurare invalidă sau absentă, pagina afișează o explicație. Panoul PocketBase își păstrează autentificarea proprie.
- Pentru documente, serverul verifică sesiunea, rolurile și vizibilitatea comenzii în PocketBase. Nivelul `view` din `fise_comanda` permite listarea. Nivelul `edit` permite și încărcarea, redenumirea la confirmare și mutarea fișierelor în coș. Administratorul trebuie să poată citi comanda. Aceste reguli se aplică rutei din aplicație. Permisiunile din Drive și din Explorer sunt administrate separat.
- Cererile pentru documente folosesc `orderId` și `path`. Serverul calculează folderul din datele salvate. Subfolderele acceptate sunt Vanzari, Proiectare, DTP, Productie, Livrare și Design. Pentru mutarea în coș, serverul verifică părintele fișierului. O verificare eșuată oprește operația. Listele au paginare Drive și nu sunt memorate în cache.
- Modulul existent ListaFisiereNAS a fost adaptat la acest contract. Nu a fost introdus un nou panou în fișa comenzii. Orice client extern care folosește ruta veche trebuie adaptat înainte de publicare.
- Jurnalul serverului înregistrează erorile interne de la `/api/nas` și operațiile de cel puțin trei secunde cu metoda HTTP, codul de răspuns și durata. Acest prag este o alegere inițială. Nu există un serviciu extern nou sau cereri periodice suplimentare.
- Verificările locale au acoperit patru variante de afișare pentru backup și operațiile cu Drive simulat. Configurația locală indică o adresă la distanță validă sintactic. Verificarea nu confirmă configurația Vercel sau existența copiilor automate.

## Sincronizare și volum de date

- Calendarul anulează citirea intervalului precedent când se schimbă săptămâna. Calendarul și lista de comenzi grupează evenimentele apropiate și reiau citirile automate la reconectare sau revenirea în pagină. Lista amână actualizarea automată cât timp citirea curentă este ocupată. Rămâne posibilă actualizarea manuală.
- Sarcinile personale au o singură cale de încărcare în lista de comenzi. O eroare temporară păstrează ultimele marcaje disponibile. Schimbarea paginii anulează citirile pentru indicatorii de aprovizionare care nu mai sunt relevanți.
- Cu 100 de estimări fictive egale în PocketBase local, filtrul pentru o pagină de 50 a întors exact cele 50 de ID-uri cerute. Rezultatul serializat în JSON a scăzut de la 49.001 la 24.501 caractere. Acest exemplu măsoară conținutul rezultatului pentru indicatori. Nu măsoară traficul total sau costurile Vercel.
- În Chrome izolat, am rulat mecanismul de sincronizare a ferestrelor cu abonamente simulate. Două serii de câte 1.000 de evenimente au produs două apeluri de actualizare. O comandă din afara calendarului afișat nu a produs niciun apel. La închidere s-au oprit ambele abonamente.
- Testele de regresie sunt în `scripts/calendar-refresh.test.mjs`, `scripts/calendar-windows.test.mjs` și `scripts/order-list-model.test.mjs`.

## Salvări simultane și pontaj

Pentru o sosire sau o plecare prin aplicație, serverul generează ID-ul PocketBase din utilizator, ziua din București și ultima înregistrare a zilei. Două cereri bazate pe aceeași stare concurează pentru același ID. O singură scriere poate reuși. Cealaltă cerere primește un conflict, iar interfața recitește pontajul. Clientul trimite ziua și, când o cunoaște, înregistrarea anterioară, astfel încât serverul să poată respinge un formular vechi. O cerere dintr-o versiune veche fără aceste câmpuri nu beneficiază de verificarea suplimentară a stării afișate.

Alerta de dispozitiv comun se scrie după salvarea pontajului. În caz de eroare, pontajul rămâne salvat, aplicația afișează un avertisment și serverul consemnează eroarea. Cele două scrieri sunt separate. O alertă nesalvată necesită verificarea administratorului. Nu s-au schimbat colecțiile sau înregistrările vechi.

| Domeniu | Scenariu de regresie | Fișier din scripts |
| --- | --- | --- |
| Pontaj | Două cereri citesc aceeași stare înainte de scriere, refuzul unei cereri depășite, dispozitiv comun, alertă indisponibilă | pontaj-concurrency.test.mjs |
| Magazie | Două comenzi încearcă să rezerve aceeași ultimă unitate | stock-reservations.test.mjs |
| Aprovizionare | Modificări concurente și recepții pe aceeași versiune | aprovizionare-concurrency.test.mjs, procurement-receipts.test.mjs |
| Producție | Doi colegi confirmă aceeași secțiune pe aceeași versiune | production-confirmations.test.mjs |

Testul de pontaj folosește un director nou în Test_Output și PocketBase 0.40.6 pe interfața locală. În Chrome izolat, trei apăsări consecutive pe butoanele de pontaj au trimis o singură cerere simulată. Nu au fost folosite date de localizare reale. Garanția pentru scrieri simultane se aplică rutei de pontaj actualizate și presupune că instanța acceptă ID-uri PocketBase de 15 caractere. Nu acoperă importurile sau scrierile directe în baza de date.

## Constatări inițiale, înainte de modificări

| Prioritate | Constatare și impact | Criteriu de închidere |
| --- | --- | --- |
| Ridicată | Recuperarea datelor firmei rămâne neconfirmată. Proiectul local nu dovedește că serverul găzduit face copii regulate sau că acestea includ fișierele necesare. | Consemnăm ultima copie reușită, intervalul, retenția, responsabilul și rezultatul restaurării într-un mediu separat autorizat. Documentăm separat recuperarea documentelor din Drive/NAS. |
| Ridicată | [Butonul de backup](../app/admin/backup/page.tsx) deschide adresa locală 127.0.0.1 pe portul 8090. Pe un PC fără server local nu ajunge la instanța găzduită. Dacă există un server local, administratorul poate confunda instanțele. | Interfața identifică explicit mediul și folosește adresa administrativă aprobată pentru el. În lipsa configurării, explică situația și dezactivează butonul. Verificăm separat configurația locală și cea găzduită cu adrese simulate. |
| Ridicată | Acceptanța pentru accesul la documente trebuie să acopere întregul flux. Rezultatele pentru diagnostice și notificări nu certifică toate operațiunile cu fișiere. | Stabilim drepturile pe rol și comandă pentru citire, încărcare, redenumire și ștergere. Testele cu Drive simulat trebuie să confirme că refuzul accesului lasă fișierele intacte. |
| Medie | La verificare, ramura locală era cu un commit înaintea referinței locale origin/main. Starea actuală a serverului Git nu a fost verificată. | Confirmăm separat existența unei copii a versiunii ce trebuie recuperată și identificăm commitul folosit în producție. |

Prioritățile reflectă impactul potențial. Nu am constatat o pierdere de date.

## Dovezi din această verificare

- **Restaurare reușită.** PocketBase 0.40.6 a creat o arhivă nativă pentru două colecții fictive. După oprirea instanței sursă, arhiva a fost extrasă într-un director nou. O a doua instanță locală a citit înregistrările restaurate. Am comparat ID-urile, legătura dintre poziție și comandă, cantitatea 12, statusul livrat și conținutul fișierului text. Toate au coincis. Directorul testului este `Test_Output/recovery-V5KHKN`. Primele două încercări au fost blocate la conexiunea locală înainte de crearea copiei.
- **13 teste trecute** din [diagnostic](../scripts/diagnostic-routes.test.mjs) și [notificări](../scripts/legacy-notification-recipients.test.mjs). Au folosit servicii simulate. Se pot relua din frontend cu `node --test scripts/diagnostic-routes.test.mjs scripts/legacy-notification-recipients.test.mjs`.
- **Rezultate anterioare.** Jurnalul local `Test_Output/home-overnight-final-tests.log` consemnează 733 de teste trecute. Include salvări concurente la aprovizionare și evitarea duplicării cartonașelor după reîncercare. Cele 13 teste reluate sunt parte din suita existentă.

## Limite și următoarea verificare

Nu am accesat producția, datele firmei sau arhive existente. Exemplul mic nu măsoară timpul de recuperare al firmei. Nu am evaluat vulnerabilități pe sistemul real. Raportul nu certifică securitatea tuturor rutelor.

Pentru exercițiul de recuperare al firmei, se stabilesc înainte de test pierderea maximă acceptată de date și durata maximă a întreruperii. Se folosește un mediu izolat, cu notificările și integrările externe oprite. Se compară numărul de comenzi, relațiile, livrările, stocurile, pontajul și conținutul unui eșantion de atașamente cu evidența de la data copiei. Se consemnează diferențele și timpul măsurat. Un rezultat incomplet rămâne deschis.
