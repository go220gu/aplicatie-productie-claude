# Activarea numelor de utilizator

## Ce se schimbă

Versiunea actualizată citește metodele active din colecția PocketBase `users`. Până la activarea explicită, o instalare cu login prin e-mail continuă să funcționeze cu identificatorii existenți. Deschiderea paginii de configurare nu pornește migrarea.

| Mod | Cu ce intră angajatul | E-mail |
| --- | --- | --- |
| E-mail existent | Adresa folosită până acum și parola | Rămâne necesar pentru conturile noi |
| Mixt | Nume de utilizator sau e-mail și parolă | Opțional pentru un cont cu nume de utilizator |
| Doar nume de utilizator | Nume de utilizator și parolă | Opțional, fără acces prin e-mail |

**În modul mixt, inclusiv adresele neverificate sunt identificatori de login.** Cunoașterea parolei este obligatorie. Nu folosi starea unei adrese neverificate drept dovadă că aparține persoanei. Verificarea prin e-mail și recuperarea parolei sunt opționale. Vezi [configurarea serviciului de e-mail](EMAIL_CONTURI.md). Istoricul sesiunilor și MFA sunt etape ulterioare. Nu activa trimiterea de mesaje către adrese vechi până nu le verifici cu fiecare coleg.

## Înainte de activare

1. Confirmă că ai acces la panoul tehnic PocketBase independent de contul de administrator al aplicației. Verifică o copie de siguranță recentă și notează configurația actuală a colecției `users`. Planifică trecerea într-un interval fără alte modificări ale utilizatorilor.
2. Asigură-te că toate interfețele care trebuie să accepte numele de utilizator au primit această versiune. În special, un formular vechi care cere obligatoriu un e-mail nu va accepta numele de utilizator.
3. Verifică adresa afișată în **Administrare → Securitate și autentificare**. Aplicația deschisă pe localhost poate lucra direct cu baza firmei. Schimbarea metodelor de autentificare se aplică tuturor instalațiilor conectate la aceeași bază. Modul „Doar nume de utilizator” nu mută baza pe calculator.
4. Adresele `NEXT_PUBLIC_POCKETBASE_URL` și `POCKETBASE_URL` trebuie să indice aceeași instanță. La nevoie serverul folosește adresa publică și pentru backend. Pentru administrarea configurației, serverul trebuie să aibă acces tehnic prin `POCKETBASE_ADMIN_EMAIL` și `POCKETBASE_ADMIN_PASSWORD`. Nu publica aceste valori și nu le pune în variabile cu prefixul NEXT_PUBLIC.

## Activare temporară de pe calculatorul de acasă

Oprește cu Ctrl+C orice server local al acestui proiect pornit în terminalul tău. În PowerShell rulează din directorul frontend al proiectului. Acest exemplu lasă configurarea activă doar pe durata procesului pornit din terminal.

```powershell
Set-Location 'C:\Users\novic\Proiecte\Aplicatie Productie\frontend'
$env:ALLOW_AUTH_SETUP = 'true'
try {
    npm.cmd run dev -- --hostname 127.0.0.1 --port 3000
} finally {
    Remove-Item Env:ALLOW_AUTH_SETUP -ErrorAction SilentlyContinue
}
```

Variabila permite salvarea configurației. Comanda nu aplică singură modificări în baza de date. Nu este necesar să activezi variabila în Vercel. Pentru utilizarea obișnuită las-o absentă.

1. Intră la [Securitate și autentificare](http://127.0.0.1:3000/admin/securitate) cu contul actual de administrator. Selectează **Nume de utilizator sau e-mail**. La prima trecere păstrează minimul actual al parolei sau mărește-l dacă ai decis această regulă. Aplicația nu permite reducerea minimului. Parolele existente rămân valabile.
2. Dacă PocketBase are alerte automate de conectare active, formularul cere acord separat pentru oprirea lor la nivelul tuturor conturilor. Dacă trebuie păstrate, oprește activarea și planifică o configurare compatibilă. Nu dezactiva reguli personalizate, OTP sau MFA pentru a trece de un mesaj de incompatibilitate.
3. Confirmă serverul și backupul, apoi apasă **Aplică pe server**. Prima aplicare adaugă `login_name` cu index unic fără diferențiere de majuscule, permite adrese necompletate și actualizează metodele de autentificare. Nu recreează utilizatori și nu atribuie automat nume.
4. În **Administrare → Utilizatori și permisiuni**, editează întâi contul propriu. Alege, de exemplu, `mihai`. Păstrează e-mailul actual la prima probă. Lasă câmpurile de parolă goale pentru a păstra parola. Testează noul nume în altă fereastră privată fără să închizi sesiunea de administrator.
5. Atribuie fiecărui angajat un nume unic de 3–48 caractere. Folosește litere mici a–z, cifre, punct, cratimă sau subliniere. Primul caracter trebuie să fie o literă sau cifră. Pentru conturile noi poți lăsa e-mailul gol. Adresele noi sau înlocuite sunt salvate cu vizibilitate restrânsă. Drepturile de administrare a conturilor și a adreselor rămân supuse regulilor PocketBase. Dacă o adresă este ascunsă, un câmp gol o păstrează.
6. După ce fiecare utilizator și-a testat numele, poți alege **Doar nume de utilizator**. Pentru o instalare simplă în rețeaua locală recomandăm acest mod. Dacă există conturi fără nume, opțiunea rămâne blocată. Revenirea la modul mixt reactivează accesul și prin adresele păstrate.
7. Oprește serverul cu Ctrl+C. Verifică absența variabilei cu `Test-Path Env:ALLOW_AUTH_SETUP`. Dacă apare True, rulează `Remove-Item Env:ALLOW_AUTH_SETUP`. Pornește aplicația normal cu `npm.cmd run dev` când ai nevoie.

## Recuperare și limite

Dacă loginul prin nume nu reușește, rămâi în modul mixt și verifică numele, parola și instanța folosită. Pentru recuperare din modul local, administratorul tehnic poate reactiva `email` alături de `login_name` la autentificarea prin parolă din colecția users. Acest lucru ajută doar conturile care încă au o adresă cunoscută. Nu șterge câmpurile sau indexurile și nu restaura automat un backup peste date mai noi.

Un client local are nevoie de propriul server PocketBase și de aplicația configurată să folosească acea instanță. Loginul prin nume funcționează fără serviciu SMTP. Verificarea codului a folosit PocketBase 0.40.6 izolat. Configurația efectivă a firmei trebuie verificată înaintea aplicării.

Testele dedicate sunt în `scripts/login-identity.test.mjs`. Loginul este anterior sesiunii, deci informațiile de utilizare apar direct în formular. Ghidurile operaționale existente nu necesită schimbarea pașilor.
