# Configurare, instalare și comercializare

**Confirmat · D18–D20.** Direcția comercială include preț inițial și abonament pentru mentenanță, actualizări și personalizare. Firma selectează funcțiile necesare. Schimbările structurale se realizează cu furnizorul. Nu sunt stabilite prețurile, pachetele sau condițiile contractuale.

## Trei moduri de operare dorite

| Mod | Unde rulează | Ce trebuie verificat înainte de livrare |
|---|---|---|
| Local | Echipamentele firmei | Instalare cu dependențe, pornire după restart, LAN, autentificare fără SMTP, backup și restaurare fără internet |
| Online pe resursele firmei | Infrastructura aleasă de client | Domeniu, conexiuni, fișiere, actualizări, responsabilități de administrare și restaurare |
| Online administrat de furnizor | Infrastructura gestionată de noi | Separarea firmelor, actualizări, incidente, recuperare și export la încetarea serviciului |

**Propus.** Păstrăm un produs comun, cu integrarea iBee separată. Pentru pilot, o instanță PocketBase dedicată firmei este compatibilă cu setările globale actuale de e-mail. Izolarea mai multor firme în aceeași instanță nu este demonstrată.

## Prima pornire

1. Alegerea modului de instalare, verificarea dependențelor și a locației datelor.
2. Crearea primului administrator și stabilirea unei proceduri de recuperare.
3. Identitatea firmei, formatul datelor, moneda și configurarea opțională a e-mailului.
4. Alegerea modulelor, afișarea dependențelor și verificarea că traseul minimal este funcțional.
5. Departamente, utilizatori și drepturi. Clienți și import opțional din Excel, cu mapare, previzualizare, duplicate și raport de erori.
6. Verificare printr-o lucrare demonstrativă într-un mediu de test și prin restaurarea unei copii separate.

## Limitele personalizării

| Actor | Domeniu |
|---|---|
| Utilizator | Preferințe, taburi, filtre, componente și scurtături în limita drepturilor |
| Administrator firmă | Departamente, roluri disponibile, funcții opționale, procese, notificări și identitate vizuală |
| Furnizor | Integrări, fluxuri speciale, conversii de date și modificări structurale |

**Propus.** Separăm funcția activă și vizibilă, serviciul intern necesar fără meniu, funcția dezactivată și disponibilitatea contractuală. Când magazia este oprită, o lucrare simplă poate continua fără un pas invizibil de recepție. Când calendarul are nevoie de comenzi, păstrăm serviciul necesar și explicăm dependența administratorului.

## Panoul furnizorului

**Confirmat ca direcție viitoare.** Urmărirea instalărilor, versiunilor, licențelor, modulelor utilizate și problemelor tehnice pentru suport și discuții cu clienții.

**Propus pentru proiectare.** Inventar de instalări separat de datele operaționale. Pentru măsurători opționale, precizăm per firmă ce date pleacă, cu ce frecvență, cine le consultă, durata de păstrare și cum se opresc. Folosim contoare agregate, fără documente, texte de comandă, prețuri, nume de utilizator sau parole. O instalare offline poate furniza un raport exportat manual. Lipsa raportării se distinge de utilizarea zero.

**Deschis · Q09.** Responsabilitatea pentru actualizări, suport, funcționarea licenței offline, copii, export și restaurare se stabilește separat pentru fiecare mod. Acest document nu activează colectarea datelor.
