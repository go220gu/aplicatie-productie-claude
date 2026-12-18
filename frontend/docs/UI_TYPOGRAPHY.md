# Aspect și texte

În **Personalizare → Aspect și texte · firmă / utilizator**, poți controla dimensiunea, culoarea și grosimea textelor. Aspectul firmei rămâne configurația implicită. Fiecare utilizator poate activa și salva un aspect propriu. Administratorii și utilizatorii cu drept `zona_admin: edit` pot modifica aspectul firmei și configurațiile colegilor.

Din „Salvează pentru” alege **Toată firma**, **Contul meu** sau un coleg (disponibil administratorilor). Pentru un cont, bifează **Aspect personalizat pentru acest utilizator**. La prima salvare se păstrează o copie completă a configurației, pornind de la aspectul firmei. Modificările globale ulterioare nu o suprascriu. Setările se salvează pe cont, nu în browser, și se aplică pe toate dispozitivele utilizatorului.

Debifează personalizarea și salvează pentru a reveni la aspectul actual al firmei. Configurația individuală rămâne păstrată și poate fi reactivată. Resetările pe element/categorie/toate textele vizează configurația selectată; valorile implicite reprezintă stilurile native ale aplicației. Setările globale existente se păstrează; conturile fără personalizare continuă să le folosească.

## Utilizare

1. Alege Calendar, Ferestre calendar, Lista de comenzi sau Mod operator.
2. Apasă pe un text din exemplu sau alege „Element de text”.
3. Modifică dimensiunea, culoarea și grosimea. Exemplul reflectă imediat modificările; lucrările reale rămân la aspectul salvat.
4. Verifică previzualizarea Desktop/Telefon. Pentru calendar poți simula sidebar-ul și zoom-ul.
5. Apasă **Salvează și aplică**. Configurația se aplică utilizatorului selectat; modificarea aspectului unui coleg nu îl aplică administratorului. Celelalte sesiuni preiau schimbarea la revenirea în fereastră sau la verificarea periodică (30 secunde).

„Automat / după status” păstrează culorile existente. O culoare personalizată suprascrie deliberat culoarea textului selectat, inclusiv variațiile după status. Fundalurile, contururile și culorile inelelor de progres rămân gestionate de aplicație. Inițialele ceasurilor se configurează separat de inel.

Există resetare pe element, categorie sau toate textele. Presetările Compact și Lizibil ajustează dimensiunile; Echilibrat revine la stilurile native. Valorile implicite nu introduc reguli CSS și păstrează dimensiunile actuale, inclusiv diferențele dintre densitățile calendarului.

## Categorii

- **Calendar:** zile/date, număr comandă, client, titlu, observații, status, inițialele ceasurilor și numele utilajelor.
- **Ferestre calendar:** identitatea comenzii, headere, lucrări și instrucțiuni în sertare, procente și pași de progres.
- **Lista de comenzi:** headere coloane, număr, client, titlu, agent/utilaje/logistică, deadline, status/prioritate și filtre. Se aplică și listei integrate sub calendar.
- **Mod operator:** utilaj/secțiuni, număr/ordine, client, titlu, descriere, instrucțiuni, adrese de fișiere, progres, status și butoane.

Exemplele folosesc date fictive. Textele foarte mari pot necesita coloane mai late sau mai mult spațiu pe cartonaș. Configurația privește interfața; nu schimbă șabloanele PDF și Excel.

## Persistență și acces

Nu sunt necesare colecții, câmpuri sau variabile Vercel noi. Este folosită colecția privată `workflow_issue_commits`, deja configurată, și Batch Web API. Datele se păstrează în înregistrări separate pentru cele 34 de roluri de text și într-un antet cu revizia configurației; fiecare valoare respectă limita existentă a câmpului `cursor`.

`GET /api/ui-typography` cere autentificare și returnează aspectul efectiv al contului curent. Parametrii `scope=global` sau `scope=user&userId=…` permit configurarea explicită. Conturile obișnuite pot modifica numai aspectul propriu; citirea și modificarea configurațiilor colegilor necesită administrare. `POST` verifică destinația, drepturile, originea cererii, valorile permise și revizia. Profilurile folosesc înregistrări și revizii separate în aceeași colecție privată. Salvarea este atomică; modificările concurente nu se suprascriu silențios. În caz de eroare, fereastra păstrează modificările pentru reîncercare. O eroare de încărcare nu schimbă funcționalitatea calendarului sau progresul lucrărilor.

Funcția globală **Aspectul personalizat al textelor**, din **Funcții și automatizări**, poate opri aplicarea configurației fără a șterge setările. Butonul de configurare rămâne disponibil utilizatorilor autentificați, cu drepturile descrise mai sus.

Puncte de revenire ale codului: `Rollback/2026-11-24-ui-typography` (panoul inițial), `Rollback/2026-11-24-ui-typography-per-user` (adăugarea profilurilor individuale). Restaurarea nu modifică baza de date; `restore.ps1 -CheckOnly` verifică fișierele înainte de orice restaurare. Revino întâi asupra modificării celei mai recente.
