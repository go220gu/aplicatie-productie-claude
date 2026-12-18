# Stocuri vizibile și ajustări rapide

Pe fiecare cartonaș este afișat permanent stocul vrac, inclusiv **Stoc 0**, independent de activarea funcției de rezervări. Pentru materialele cu formate, sunt afișate separat stocul vrac, stocul total în unitatea de bază și cantitatea fiecărui format.

Utilizatorii cu drept de editare în magazie pot modifica valorile direct pe cartonaș. **Enter** sau ieșirea din câmp salvează. Pentru golirea unui stoc trebuie scris explicit **0**; un câmp gol nu este interpretat ca zero. Valorile negative și nevalide sunt respinse. Utilizatorii cu acces doar de vizualizare văd cantitățile fără câmpuri editabile.

Formatele suportate care sunt doar șabloane afișează Stoc 0. Butonul **Activează** creează un format propriu cu stoc zero; apoi cantitatea poate fi modificată. Nu se editează niciodată stocul materialului de la care provine un șablon.

## Istoric și salvare

Diferența este înregistrată în colecția existentă `stoc_miscari`:

- 5 → 8: intrare de 3;
- 8 → 0: ieșire de 8;
- pentru un format, diferența reprezintă numărul de plăci/role/bucăți, nu conversia în unitatea de bază.

Mișcarea conține materialul, formatul dacă există, utilizatorul și data. În fila **Istoric** sunt afișate intrările/ieșirile cu sursa și momentul modificării. Istoricul deschis se reîncarcă după ajustare. Erorile de încărcare nu mai sunt afișate ca un istoric gol.

Actualizarea stocului și crearea mișcării folosesc **aceeași tranzacție Batch Web API**. Dacă înregistrarea istoricului este refuzată, nu se schimbă nici stocul. Un ID păstrat pe durata reîncercării împiedică aplicarea dublă după pierderea răspunsului. Stocul este recitit înaintea modificării; o valoare afișată depășită produce un mesaj de reîncărcare. Actualizările folosesc diferențe incrementale pentru a păstra mișcările concurente, iar valoarea finală afișată este recitită din PocketBase.

Aceeași logică este folosită și de editarea stocului din fișa materialului și de editorul existent pentru formate. Modificarea doar a prețului/categoriei/codului, fără schimbarea stocului, nu generează mișcări artificiale și nu suprascrie stocuri actualizate de alt coleg.

## Configurare

Nu sunt necesare câmpuri sau colecții noi. **Batch Web API** trebuie să rămână activat, ca în etapele precedente. Contul autentificat trebuie să poată actualiza materialul/formatul și să poată citi și crea înregistrări în `stoc_miscari`; se folosesc regulile PocketBase existente, fără ocolirea lor cu acces de administrator.

Punct de revenire: `Rollback/2026-11-25-warehouse-quick-stock`. Revenirea codului nu anulează ajustările deja înregistrate în baza de date.
