# Transferul recepțiilor în magazie — 16 noiembrie 2026

## Recepții noi

În dialogul Recepții, bifa **Adaugă în magazie tranșa primită acum** permite salvarea unei recepții împreună cu intrarea în stoc. Sunt alese explicit materialul și destinația fizică: vrac sau un format care aparține materialului și are stoc propriu. Formularul arată cantitatea care va intra în destinația aleasă.

Fără bifă, recepția rămâne în evidența de aprovizionare, ca înainte. Bifa este disponibilă utilizatorilor care au editare atât în magazie, cât și în aprovizionare sau fișa comenzii. Vizualizarea nu acordă drept de scriere în stoc.

Recepția, contorul transferat, stocul fizic și mișcarea `stoc_miscari` se salvează în aceeași tranzacție PocketBase. O eroare la oricare dintre operațiuni le anulează pe toate. Un răspuns pierdut poate fi reîncercat fără dublarea cantității sau a mișcării.

## Recepții deja înregistrate

Dialogul arată **Transferat în magazie** și **De transferat**. Secțiunea restrânsă Transferă o recepție existentă / retrage un transfer permite introducerea unei cantități din restul primit, fără a crește din nou totalul primit.

Contorul protejează transferurile făcute prin această funcție. Nu poate identifica automat stocul introdus manual anterior, fără legătură cu recepția. Pentru recepțiile istorice, se transferă doar cantitatea care nu a fost deja adăugată manual în magazie; formularul afișează această indicație.

Un rând păstrează aceeași destinație cât timp are cantitate netă transferată. Pentru alte surse simultane sunt folosite rânduri separate. Destinația poate fi schimbată după retragerea integrală a transferurilor sale.

## Conversii exacte

Cantitățile de recepție și de transfer acceptă acum până la șase zecimale, fără modificarea valorilor vechi. Corespondența unui format identic este 1:1. Un necesar în unitatea de bază poate fi transferat în vrac sau convertit după factorul salvat al unui format.

Exemplu: 6,2525 mp, la factorul 6,2525 al unei coli 2050×3050, intră ca exact **o coală**. Transferul în stocul pe formate cere un număr întreg de formate. Nu sunt create fracțiuni de coli prin rotunjire. Pentru alte cantități se corectează recepția conform formatelor reale sau se alege vrac în unitatea de bază.

Șabloanele de formate ale altui material nu sunt stoc fizic. Materialul, proprietarul formatului, unitatea, factorul și identificarea destinației sunt reverificate pe server înainte de scriere. Datele schimbate față de previzualizare cer reîncărcare.

## Retragerea unui transfer greșit

Operațiunea Retrage din magazie folosește destinația și conversia salvate ale transferului. Se completează cantitatea în unitatea recepției și un motiv. Se scade numai transferatul și stocul; totalul primit nu este modificat. Istoricul păstrează intrarea inițială și retragerea, iar magazia primește o mișcare de ieșire asociată aceleiași comenzi.

Retragerea nu poate depăși transferatul și nu poate afecta cantitățile deja rezervate. Trebuie să existe suficient stoc fizic liber. După retragere poate fi făcută separat rectificarea recepției. O rectificare obișnuită nu poate coborî primit sub cantitatea netă deja transferată.

## Persistență și concurență

Nu sunt necesare colecții, câmpuri sau variabile Vercel noi. Sunt folosite `materiale.stoc_curent`, `formate.stoc`, colecția existentă `stoc_miscari` și jurnalul privat `workflow_issue_commits`. Schema locală furnizată a fost verificată numai pentru identificarea câmpurilor.

Mișcarea păstrează materialul, formatul, cantitatea în sursa fizică, comanda și utilizatorul autentificat. Autorul și data jurnalului provin de pe server. Prețurile nu intră în calculul transferului.

Garda recepției serializează transferurile aceleiași cantități. Garda materialului este comună cu rezervările: o retragere și o rezervare care ar depăși împreună disponibilul nu pot reuși simultan. Numeric modifiers PocketBase (`stoc+`, `stoc_curent+`) aplică modificarea în tranzacție, fără rescrierea unui sold vechi citit de browser. Aceiași modificatori sunt folosiți pentru adăugarea manuală, scanarea operatorului și consumul din fișa comenzii, pentru a nu suprascrie o intrare concurentă; regulile acelor fluxuri rămân proprii.

Contorul și destinația transferurilor au o evidență autoritativă separată, `procurement:stock-state`. Câmpurile suplimentare ale stării recepției sunt doar o copie pentru compatibilitate. Un cod mai vechi care rescrie starea recepției fără aceste câmpuri nu poate șterge proveniența stocului și nu poate permite dublarea la reactivarea transferurilor. Evenimentele `stock_in`/`stock_out` și legătura cu mișcarea rămân în jurnal.

Scrierile sau corecțiile independente ale stocului fizic, inclusiv cele directe în PocketBase, nu sunt interceptate integral de acest API. Verificarea rezervărilor la retragere protejează operațiunile care folosesc garda comună; alte fluxuri de consum păstrează verificările lor existente.

## Actualizarea interfeței

După transfer sunt actualizate recepțiile și disponibilul magaziei. Sunt reverificate alertele existente de stoc; o eroare la verificarea alertelor poate fi reîncercată separat, fără repetarea transferului. Ferestrele aceluiași browser primesc un semnal local. La revenire/focus sunt reîncărcate și mișcările materialelor deschise, păstrând drafturile de editare.

Transferul nu creează automat o rezervare pentru comandă și nu schimbă LED-ul de aprovizionare sau indicatorii din calendar. Aceste legături sunt etapele următoare.

## Testare locală

1. Înregistrează o tranșă de 6 din 10 și bifează Adaugă în magazie. Alege materialul și formatul real; verifică totalul primit, transferatul, fizicul și mișcarea asociată comenzii.
2. Înregistrează alte 4 fără bifă. Transferă ulterior doar 2 din restul primit. Totalul primit rămâne 10.
3. Retrage o cantitate din transfer, cu motiv. Verifică ieșirea din stoc și păstrarea intrării inițiale. O cantitate rezervată trebuie eliberată înainte de retragere.
4. Pentru un rând în mp, încearcă 6,2525 mp către formatul cu factor 6,2525: trebuie să rezulte o coală. O cantitate care ar produce fracțiuni de coli este refuzată.

27 de teste native au trecut pentru recepții, transferuri, rezervări, drafturi și salvarea materialelor. PocketBase 0.40.6 este pornit izolat: conversii, roluri, mișcări cu autor real, retrimitere, transferuri concurente, retragere versus rezervare, rollback atomic la validarea ultimei mișcări și păstrarea provenienței după scrierea unui format vechi de stare.

Chrome folosește paginile reale cu servicii fictive: recepție combinată, transfer ulterior, răspuns pierdut fără dublare, destinație explicită, retragere, stoc și istoric reîmprospătat fără reload de pagină, precizie, format nefracționat, citire fără drept de scriere și telefon. Sunt verificate și regresiile recepțiilor fără transfer și ale magaziei. TypeScript păstrează cele 27 de erori preexistente; fișierele acestei etape nu adaugă erori. ESLint este comparat cu checkpointul.

Punct de revenire: `Rollback/2026-11-16-receipts-to-stock`. `restore.ps1 -CheckOnly` verifică restaurarea fără modificări. Restaurarea privește codul și nu retrage mișcările fizice deja salvate; retragerea se face explicit în aplicație. Jurnalele private și mișcările rămân în PocketBase. Nu s-au efectuat operațiuni asupra bazei găzduite și nu s-a făcut deploy.
