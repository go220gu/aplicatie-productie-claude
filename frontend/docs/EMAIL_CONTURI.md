# E-mail pentru conturi

Fiecare firmă își poate alege furnizorul SMTP, numele, expeditorul și logo-ul. Configurația este comună unei instalări Next.js cu propria instanță PocketBase. Două firme care folosesc aceeași instanță PocketBase ar împărți setările și șabloanele.

## Instalare simplă, fără e-mail

Nu este nevoie să activezi nimic. Din meniul personal, **Contul meu** permite schimbarea parolei actuale. Recuperarea unei parole uitate rămâne în sarcina administratorului. Aplicația verifică disponibilitatea serviciului la deschiderea loginului și profilului, fără verificări periodice. Lipsa extensiei sau imposibilitatea de a citi starea ascunde opțiunile dependente de e-mail. Interfața singură nu dezactivează eventualele servicii native deja configurate separat pe PocketBase.

## Instalare cu e-mail

### 1. Pregătirea

- Confirmă că ai o instanță PocketBase dedicată firmei și acces administrativ independent. Verifică backupul. Salvează separat setările SMTP, expeditorul și cele trei șabloane din colecția users. Nu copia secrete în Git sau în documentația accesibilă utilizatorilor.
- Înainte de activarea SMTP, verifică adresele declarate verificate, alertele automate de login, OTP și celelalte automatizări care pot trimite mesaje către adrese vechi. Nu marca drept verificate adrese fictive. Înlocuiește adresele fictive după ce utilizatorii au un nume de login testat.
- Verifică regulile PocketBase pentru editarea propriului cont. Utilizatorii obișnuiți trebuie să poată schimba parola cu parola actuală și să își poată restrânge vizibilitatea adresei. Drepturile administrative, rolurile și starea de verificare nu trebuie să poată fi acordate de utilizatorul obișnuit. Configurează limitarea cererilor în PocketBase. Nu slăbi regulile existente pentru a activa serviciul.
- Publică versiunea care conține pagina publică `/confirmare-cont` la adresa HTTPS stabilă a firmei. Nu folosi un URL temporar de previzualizare pentru linkurile din mesaje.

### 2. Extensia PocketBase

Copiază numai [account_mail.pb.js](../deploy/pocketbase/account_mail.pb.js) în directorul activ `pb_hooks` al instanței PocketBase, alături de celelalte fișiere. Nu înlocui directorul. Repornește PocketBase dacă instalarea o cere. Publicarea frontendului în Vercel nu instalează această extensie.

Verifică la furnizor dacă permite extensii JavaScript persistente. Pe PikaPods, această posibilitate trebuie confirmată pentru instanța folosită. Dacă extensia nu se poate instala, păstrează recuperarea prin administrator până la alegerea unei găzduiri compatibile.

Extensia se aplică întregii colecții users, inclusiv apelurilor directe. Imediat după instalare blochează solicitările și confirmările de e-mail pentru users până la activare. Planifică trecerea dacă există deja astfel de fluxuri. Recuperarea este permisă numai conturilor verificate. Verificarea adresei existente poate fi cerută numai din propriul cont. Asocierea unei adrese noi folosește un link temporar și parola contului.

### 3. Configurarea firmei

Serverul Next.js folosește datele tehnice PocketBase existente. Adresele publică și internă trebuie să indice aceeași instanță. Adaugă pe serverul Next.js variabilele de mai jos, cu valorile reale ale firmei. Exemplele nu sunt funcționale.

```dotenv
ACCOUNT_MAIL_APP_URL=https://aplicatie.exemplu.ro
ALLOW_MAIL_SETUP=true
ACCOUNT_SMTP_HOST=smtp.exemplu.ro
```

- `ACCOUNT_MAIL_APP_URL` este adresa publică a aplicației, fără cale sau parametri. Linkurile includ un fragment după caracterul #. Pagina îl șterge din bara de adrese după citire. Dacă reîncarci pagina înainte de confirmare, redeschide mesajul original.
- `ALLOW_MAIL_SETUP` permite temporar modificări și teste administratorilor. Lasă opțiunea absentă sau false în mod obișnuit. Permisiunea este separată de `ALLOW_AUTH_SETUP`.
- `ACCOUNT_SMTP_HOST` este opțional dacă serverul SMTP este deja configurat în PocketBase. Pentru configurare din aplicație, setează gazda aprobată de furnizor, fără protocol sau port. Această opțiune permite configurarea în interfață a portului 465, 587 sau 2525 și autentificarea PLAIN. Pentru alte opțiuni folosește configurarea nativă PocketBase.
- Repornește serverul Next.js sau redeployează versiunea cu variabilele noi. Nu pune parola SMTP în variabile NEXT_PUBLIC. SMTP și expeditorul sunt setări globale PocketBase. Protejează baza și copiile de siguranță, inclusiv prin opțiunea de criptare a setărilor oferită de PocketBase.

### 4. Activarea și proba

1. În **Administrare → Securitate și autentificare → E-mail pentru conturi** apasă **Verifică și configurează**. Confirmă că protecția recuperării este instalată și că adresa linkurilor este cea a aplicației.
2. Completează firma, expeditorul autorizat de furnizor și, opțional, adresa HTTPS publică a logo-ului. Nu folosi un fișier privat sau un URL temporar. Unele programe de e-mail blochează imaginile externe.
3. Folosește SMTP existent sau bifează configurarea pe gazda aprobată și introdu datele SMTP ale firmei. Apasă **Activează serviciul**. Salvarea înlocuiește cele trei șabloane users și actualizează expeditorul global. Configurarea SMTP și șabloanele sunt două operații separate. Dacă apare o eroare, reîncarcă starea și verifică ambele înainte de a repeta.
4. Folosește **Trimite test** numai pentru o adresă reală pe care o controlezi. Butonul trimite un mesaj real prin furnizor. Linkul din test este demonstrativ. Verifică primirea, expeditorul și aspectul.
5. Cu un cont de probă autorizat verifică asocierea din **Contul meu**, apoi recuperarea din **Am uitat parola** într-o fereastră privată. Confirmă autentificarea cu noua parolă. Nicio adresă veche nu este verificată automat în masă.
6. Elimină `ALLOW_MAIL_SETUP` sau seteaz-o la false și repornește serverul aplicației. Serviciul configurat rămâne activ.

## Personalizare după activare

În **Administrare → Personalizare e-mailuri**, un administrator al firmei poate edita cele trei mesaje chiar și cu `ALLOW_MAIL_SETUP=false`. Numele din conținut se poate schimba independent de identitatea SMTP. Variabila `{firma}` folosește acest nume sau numele expeditorului. În conținut, `{nume}` folosește câmpul `name` al destinatarului, care poate fi gol. În previzualizare se folosește Alex.

Previzualizarea încarcă logo-ul HTTPS indicat. Folosește o imagine publică de încredere, fără link temporar. Testul trimite șablonul deja salvat doar la adresa verificată a administratorului. Linkul este demonstrativ. Configurarea tehnică SMTP rămâne în **Securitate și autentificare**.

Salvarea actualizează cele trei șabloane din colecția users pentru întreaga instanță. Un server local conectat la instanța de producție modifică aceleași mesaje. La prima salvare, editorul înlocuiește eventualele personalizări manuale din PocketBase. Păstrează în prealabil o copie. Editorul citește ulterior configurația inclusă în fiecare șablon. Nu este necesară o colecție nouă.

## Confidențialitatea conturilor existente

Actualizează fișierul `account_mail.pb.js` din directorul activ de extensii PocketBase. În PikaPods acesta este `hooks`. Păstrează o copie a versiunii anterioare în afara directorului și lasă intact `main.pb.js`. Dacă instanța nu reîncarcă automat extensia, repornește serviciul. Publicarea pe Vercel nu încarcă extensia.

În **Securitate și autentificare → E-mail pentru conturi → Verifică și configurează**, verifică mesajul „Protecție activă”. Extensia ascunde adresa din răspunsurile standard PocketBase pentru alte conturi, inclusiv pentru administratorii aplicației. Titularul și superadministratorul PocketBase își păstrează accesul. Cererile obișnuite de creare și actualizare impun `emailVisibility=false`.

Instalarea nu rescrie în masă marcajele publice ale conturilor vechi, jurnalele, mesajele sau exporturile istorice. Contorul arată marcajele stocate. La migrare, elimină și marcajele rămase pentru a beneficia de restricțiile native PocketBase inclusiv la filtrare. Verifică separat integrările care folosesc acces de superadministrator.

## Utilizare și oprire

- Fără adresă sau cu adresă fictivă, utilizatorul introduce adresa reală în **Contul meu**. După confirmare cu parola actuală, adresa veche este înlocuită și sesiunile anterioare sunt invalidate.
- Dacă adresa existentă este deja cea corectă, folosește **Trimite din nou verificarea**. Nu trimite către o adresă care nu îți aparține.
- La login, recuperarea răspunde generic pentru a nu confirma existența unui cont. Un link de resetare poate fi solicitat pentru o adresă verificată inclusiv când loginul obișnuit permite numai nume de utilizator. Folosește cel mai recent mesaj.
- Pentru oprire, reactivează temporar permisiunea de configurare, apoi folosește **Oprește e-mailurile pentru conturi**. Extensia blochează inclusiv confirmările cât timp serviciul este oprit. Oprirea nu șterge parola SMTP și nu dezactivează alte mesaje ale instanței. Nu elimina extensia cât timp te bazezi pe restricția de recuperare. Pentru revenirea la configurația anterioară folosește setările și șabloanele salvate.
- Testul `scripts/account-mail.test.mjs` folosește PocketBase 0.40.6 și un server de captură SMTP exclusiv pe 127.0.0.1. Nu verifică livrabilitatea prin furnizorul firmei.

Documentație tehnică [SMTP PocketBase](https://pocketbase.io/docs/going-to-production/), [evenimente PocketBase](https://pocketbase.io/docs/js-event-hooks/) și [operații cu utilizatorii](https://pocketbase.io/docs/api-records/).
