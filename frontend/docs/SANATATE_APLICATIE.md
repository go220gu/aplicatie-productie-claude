# Sănătatea aplicației

Deschide **Administrare → Sănătatea aplicației** cu un cont de administrator. Ruta este `/admin/sanatate`. La deschidere și la **Verifică din nou**, pagina verifică accesul din browser la PocketBase și cere raportul serverului. Nu există verificări periodice suplimentare. Datele de pe carduri reflectă ultima verificare.

## Cum citești rezultatele

- **Rețeaua browserului** indică starea raportată de dispozitiv. Un dispozitiv online poate avea totuși probleme de acces la server.
- **Browser → PocketBase** măsoară o cerere de sănătate. **Autentificare server → PocketBase** măsoară separat confirmarea sesiunii de administrator. Dacă prima merge și a doua nu, verifică sesiunea și conexiunea serverului.
- **Actualizări în timp real** arată conexiunea PocketBase din fila curentă. Poate fi inactivă în lipsa abonamentelor.
- **Ultima arhivă PocketBase** arată data modificării celei mai recente arhive cu dimensiune pozitivă și dată validă din lista PocketBase. Serverul folosește accesul tehnic existent, numai după verificarea rolului. Dacă lista lipsește ori nu poate fi citită, apare „Neconfirmat”. „Nicio arhivă” apare numai după citirea unei liste goale. Fișierele nu sunt descărcate. Copiile furnizorului și restaurarea efectivă se verifică separat.
- **Versiune** compară identificatorii versiunilor din browser și de pe server. Salvează lucrul înainte să reîncarci o filă veche.
- **Integrări** indică prezența variabilelor de configurare Drive și Firebase și starea opțiunii de notificări V2. Nu confirmă valabilitatea cheilor sau livrarea mesajelor.

## Eșantionul local

În timp ce un administrator navighează în aplicație, fila păstrează în memorie cel mult 200 de evenimente. Pentru a investiga o problemă, deschide pagina de sănătate, resetează măsurătorile, navighează în aceeași filă la ecranul dorit și revino prin meniul aplicației. O reîncărcare completă, schimbarea contului sau închiderea filei elimină istoricul. Resetarea afectează doar eșantionul local.

Duratele provin din Resource Timing pentru cereri fetch și XMLHttpRequest către API-ul aplicației și PocketBase. Browserul poate omite codul HTTP, în special pentru un server extern. O cerere fără cod raportat nu este clasificată automat ca reușită sau eșuată. Cererile de minimum trei secunde, răspunsurile HTTP 4xx și 5xx, deconectările și erorile observate ale interfeței apar în lista ultimelor 20 de incidente. Codurile 4xx pot include conflicte de salvare gestionate corect de aplicație.

Modulul nu stochează URL-uri, conținutul cererilor, texte de eroare, nume de fișiere sau date din comenzi. Nu trimite istoricul către un serviciu extern. Nu agregă evenimente de la colegi sau din alte file. Nu sunt necesare colecții ori migrări noi.
