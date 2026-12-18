# Căutare globală — punctul 13

Implementat la 10 noiembrie 2026. Deschiderea folosește în continuare evenimentul `app-command-palette-toggle` și shortcut-ul configurat per utilizator.

## Comportament

- Rezultate grupate: Comenzi, Clienți, Materiale, Pagini. Limitele sunt independente: 15 comenzi, 10 clienți, 10 materiale; paginile nu sunt tăiate de aceste limite.
- Comenzile afișează numărul, denumirea, clientul și statusul din `workflow_statuses`. Dacă definițiile nu sunt accesibile, se păstrează statusul salvat și apare avertismentul pentru rezultate incomplete.
- Paginile folosesc catalogul comun `NAV_ITEMS`, inclusiv modulele care lipseau din vechea căutare. Se respectă permisiunile și activarea Gantt. Ascunderea unei categorii din sidebar nu elimină accesul prin căutare, similar shortcut-urilor de navigare.
- Săgețile sus/jos selectează rezultatul și îl mențin vizibil; Enter îl deschide. Escape închide. Focusul rămâne în dialog și revine la controlul care l-a deschis. Click dreapta pe o comandă păstrează meniul contextual existent.
- Comanda deschide fișa existentă. Materialul folosește `/magazie?material=ID&section=data`, inclusiv protecția existentă a editorului. Clientul folosește `/clienti?client=ID`, filtrat pe ID pe server, inclusiv clienții din afara primei pagini de 100 de înregistrări. Butonul „Arată toți clienții” elimină filtrul.
- Navigarea rezultatelor folosește `allowAppNavigation`, păstrând protecția formularelor nesalvate.

## Încărcare și acces

Căutarea de date începe de la două caractere, după 220 ms. La deschiderea listei de pagini, la un singur caracter sau când fereastra este închisă nu se fac cereri de căutare. Filtrele folosesc parametrizarea SDK PocketBase. Cererile au `requestKey: null` și AbortSignal propriu: nu anulează alte cereri din aplicație. Răspunsurile vechi sunt ignorate chiar dacă transportul nu răspunde la anulare.

Nu se citesc surse fără acces. Comenzile cer atât `lista_comenzi`, cât și `fise_comanda`; clienții cer `clienti`, materialele `magazie`. Regulile PocketBase rămân autoritatea pentru accesul efectiv la înregistrări.

Eroarea unei surse nu ascunde rezultatele celorlalte. Se afișează avertisment și „Reîncearcă”; lipsa datelor nu este prezentată drept zero rezultate atunci când cererea a eșuat.

Nu sunt introduse colecții, câmpuri sau operațiuni de scriere pentru căutare. Editarea clienților păstrează formularul și salvarea existente.

## Validare și domeniul etapei

`node --test scripts/global-search.test.mjs` verifică accesul, gruparea/limitele, metadatele, destinațiile, erorile parțiale și parametrizarea folosind SDK-ul real doar pentru construirea filtrelor, fără rețea.

Testul local Chrome din `Test_Output/quick-quotes-preview` verifică interfața reală, tastatura, protecția navigării, meniul contextual (substituit în test), reîncercarea, răspunsurile întârziate, linkurile, pagina reală de clienți și telefonul. Serviciile sunt fictive; nu a fost accesat PocketBase real.

Această etapă acoperă rezultatele și navigarea propuse înainte de implementare. Acțiunile noi de creare direct din căutare și indexarea paginilor secundare de administrare pot fi adăugate într-o etapă ulterioară.

Rollback: `Rollback/2026-11-10-global-search/README.md`.

## Extensie: tastatură și editare rapidă

10 noiembrie 2026 — `Rollback/2026-11-10-search-keyboard-actions`.

- ↑/↓ deplasează selecția și ajustează explicit scroll-ul containerului, cu spațiu pentru antetul fix al categoriei. Selecția cu mouse-ul folosește mișcarea reală a cursorului, nu intrarea cursorului într-un rând care trece pe sub el în timpul scroll-ului.
- → are aceeași funcție ca Enter: deschide rezultatul selectat. ← deschide acțiunile rapide pentru o comandă sau un material. Combinațiile cu Ctrl/Alt/Meta nu sunt suprascrise de aceste scurtături locale.
- În meniul rapid: ↑/↓ alege secțiunea, →/Enter intră în ea; ←/Esc revine la căutare. În editor, controalele native se folosesc cu Tab, săgeți și tastare. Ctrl+Enter salvează. Esc revine la meniu, cu confirmare dacă există modificări nesalvate. În timpul salvării, ieșirea este blocată.
- Comenzi: status, deadline și tipul acestuia, cele patru stări de flux, căile pentru prelucrare și print. Câmpurile de fișiere păstrează Browse/Explorer și copierea; selectarea unui folder este un draft până la salvare. Meniul contextual complet prin click dreapta pe comandă rămâne disponibil.
- Materiale: preț și monedă, unitatea de bază, adăugarea și ștergerea formatelor proprii. Formatele noi cer denumire și factor pozitiv și pornesc cu stoc zero. Ștergerile sunt marcate în draft și confirmate la salvare. Un format global din catalog sau al altui material nu poate fi șters prin acest editor; asocierile de catalog rămân în magazie.
- Modificarea unității corectează eticheta; nu convertește automat valorile stocului, prețului sau factorilor existenți.
- La schimbarea statusului se păstrează dezactivarea producției pentru livrat/livrat parțial și notificările existente. Dacă notificările eșuează după salvare, mesajul distinge salvarea reușită de notificările nereușite.
- Fluxul este recitit la salvare, iar numai cheile modificate sunt combinate cu datele curente. Câmpurile fără legătură cu secțiunea editată nu sunt rescrise.
- Crearea formatelor păstrează ID-ul încercării pentru recuperarea unui răspuns pierdut și reîncercarea salvărilor parțiale fără duplicare.
- Actualizarea rezultatelor după salvare păstrează lista aceleiași căutări vizibilă și navigabilă. Nu se păstrează rezultatele atunci când se schimbă textul, utilizatorul sau permisiunile de acces.

Editarea comenzilor necesită drept de editare pentru `meniu_contextual` și acces la `fise_comanda`; materialele necesită editare în `magazie`. Accesul de vizualizare nu permite salvarea.

Validare: `node --test scripts/global-search.test.mjs scripts/search-quick-actions.test.mjs` — 11 teste; testul Chrome izolat verifică scroll-ul cu cursorul deasupra listei, toate secțiunile, salvarea/reîncercarea, ștergerea și crearea formatelor, păstrarea stocului, focusul, drafturile și afișarea pe telefon. Componentele Browse și meniul contextual complet sunt substituite în acest test; implementările lor existente sunt reutilizate în aplicație. Nicio operațiune pe PocketBase real nu a fost executată.
