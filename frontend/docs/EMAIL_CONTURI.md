# E-mail pentru conturi și verificarea în doi pași

Ambele sunt opționale. Fără ele aplicația funcționează complet, iar o parolă uitată o schimbă administratorul.

## E-mail

1. **Administrare, Securitate și autentificare, Conectează un cont.** Alegi furnizorul (Google, Microsoft 365, Yahoo sau găzduirea firmei) și urmezi pașii afișați. La Google este nevoie de o parolă de aplicație.
2. Aplicația salvează datele numai dacă mesajul de probă a fost acceptat de serverul de e-mail. Altfel explică motivul și rămâne oprită.
3. Fiecare coleg deschide **Contul meu**, scrie adresa și apoi codul de 6 cifre primit.

Mesajele conțin numai coduri, fără linkuri, deci nu este nevoie de o adresă publică a aplicației. Codul este valabil 15 minute și se poate greși de cel mult cinci ori. **Am uitat parola** trimite cod numai conturilor active cu adresă verificată; răspunsul este același și când contul nu există. Textele și logo-ul se schimbă din **Administrare, E-mailuri**.

## Doi pași

Se pornește din **Contul meu**, cu orice aplicație TOTP (Google Authenticator, Microsoft Authenticator). Funcționează fără internet, dar ora serverului și a telefonului trebuie să fie corecte. La pornire se afișează opt coduri de rezervă. Dacă telefonul s-a pierdut, administratorul o oprește din **Securitate și autentificare**. Pentru singurul administrator, comanda `parola` de pe calculatorul-server schimbă parola și o oprește.

Cod: `kit/pb_hooks/cont.js`, `kit/pb_hooks/cont.pb.js`; teste: `scripts/kit-cont.test.mjs`.
