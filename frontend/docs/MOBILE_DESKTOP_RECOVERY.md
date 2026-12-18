# Mod desktop pe telefon și recuperarea interfeței

## Moduri și controale mobile

În modul desktop pe telefon, scara minimă este încadrarea la rezoluția aleasă; poți mări prin pinch și reveni la această încadrare. Nu se mai permite micșorarea sub ea. Metadatele viewport sunt păstrate și dacă un răspuns de navigare le înlocuiește; revenirea dintr-un dialog verifică încadrarea fără să anuleze un zoom-in intenționat. Limitele se recalculează la schimbarea lățimii sau orientării, nu la fiecare modificare de lucrare.

Cu cursorul activ, gestul cu două degete derulează independent cele două axe: tabelul poate prelua orizontala, iar containerul paginii verticala. Dacă un container ajunge la capăt, restul deplasării ajunge la părintele său. O fereastră modală nu derulează pagina din spate. Ridicarea unui deget din gestul de scroll nu începe o mutare accidentală a cursorului.

Lista de comenzi în acest mod folosește profilul de coloane desktop, cu lățimi minime pentru lizibilitate și antete aliniate. Etichetele și statusurile lungi se împart pe rânduri, cu colțuri potrivite textului pe mai multe linii. Tabelul are scroll orizontal propriu când nu încape; coloanele nu se suprapun. Preferințele variantei mobile standard rămân separate.

Din opțiuni se afișează și **lățimea efectivă** a paginii. Schimbarea rezoluției actualizează toate metadatele viewport și păstrează temporar scara de încadrare, apoi permite din nou pinch zoom. Dacă un browser Android nu aplică schimbarea dinamică, **Aplică lățimea prin reîncărcare** cere documentul cu rezoluția aleasă încă din răspunsul serverului. Salvează întâi lucrul deschis; protecția pentru modificări nesalvate rămâne activă. Preferința tehnică `mobile_desktop_view` este un cookie local de sesiune, fără date de autentificare. Login-ul revine la viewport normal.


În modul mobil standard, portrait, calendarul folosește o bară mică de săptămână și selectorul zilei cu săgeți. **Controale** deschide instrumentele complete; **Legendă / ajutor** dezvăluie legenda. Utilajele rămân vizibile pentru programare. Landscape standard și desktop-ul de calculator păstrează bara completă.

Ține apăsat pe mânerul comenzii, apoi trage peste un utilaj și în ziua din sertar. Detectarea utilajului nu depinde de mouse hover, iar sertarul nu se închide în timpul tragerii. Cu cursorul virtual se folosește dubla atingere cu a doua atingere menținută. O atingere simplă pe numele utilajului deschide și păstrează sertarul; îl închizi din X sau prin atingere în afară.

În lista de comenzi, apăsarea lungă pe textul unui cartonaș sau rând deschide meniul comenzii și suprimă selecția textului/meniul nativ. Funcționează în portrait și landscape. O mișcare de scroll anulează apăsarea lungă; câmpurile editabile, linkurile, butoanele și mânerele de mutare rămân independente.

Deschiderea tastaturii sau a numpadului din bara flotantă păstrează focusul și selecția câmpului. Tastele virtuale folosesc câmpul activ și readuc focusul la el dacă un control auxiliar l-a preluat.

Pe dispozitive cu ecran tactil, iconița de monitor **Mod desktop** este în bara flotantă. Viewport-ul devine implicit 1920 px, cu mărirea automată a textului dezactivată, pentru a reproduce structura paginii de pe monitor. Din rotița **Opțiuni mobile → Lățime desktop** poți alege 1280, 1440, 1920 sau 2560 px; alege lățimea ferestrei folosite pe calculator. Lățimea se memorează în browser, iar activarea modului în tab. Pagina nu poate activa direct bifa internă „Site desktop” din Chrome și nu schimbă identificarea browserului; reproduce layout-ul la rezoluția aleasă.

Activarea încearcă fullscreen cu ascunderea navigării browserului și orientare landscape. Aceste funcții depind de browser și de permisiunile acestuia. Iconița **Fullscreen și landscape** permite reîncercarea dintr-o interacțiune directă. Dacă sunt refuzate, mesajul se găsește la Opțiuni; pe unele telefoane trebuie rotire manuală sau instalarea aplicației pe ecranul principal pentru o afișare fără bara de adrese.

Bara are simboluri mici pentru desktop/mobil, cursor, fullscreen, numpad, tastatură și opțiuni. O muți trăgând de mânerul punctat din stânga. Poziția aleasă manual se memorează în browser. Ajustările temporare, când apare tastatura telefonului sau crește un panou, nu suprascriu această poziție: bara revine când spațiul se eliberează. Cursorul are 14×18 pixeli vizibili și poate fi activat și în modul mobil obișnuit.

La schimbarea lățimii, aplicația reaplică pentru scurt timp limitele de zoom corespunzătoare noii rezoluții, apoi permite din nou pinch zoom. Aceasta evită situația în care Android păstrează zoom-ul anterior, deși valoarea configurată s-a schimbat.

În calendar, bara compactă se folosește în portrait standard și în modul desktop pe telefon. Landscape standard și desktop-ul pe calculator păstrează bara completă. Pe portrait, instrumentele fiecărui rând stau lângă titlu, lăsând utilajelor lățimea ecranului.

Cursorul/touchpad-ul este opțional și acoperă ecranul cu o suprafață transparentă:

- Un deget mută relativ cursorul; o atingere scurtă face click după un scurt interval de diferențiere față de dubla atingere.
- Apăsarea lungă deschide meniul contextual al aplicației.
- Două degete fac scroll în zona de sub cursor.
- Selectarea unui câmp text nu mai oprește cursorul. Activarea este independentă de modul desktop și se păstrează la schimbarea modului și a dimensiunii viewport-ului.
- Pentru **drag & drop**, pune cursorul pe lucrare sau pe mânerul ei, atinge de două ori și menține a doua atingere, apoi glisează. Ridicarea degetului face drop. Se folosesc aceleași evenimente și validări ale aplicației, pentru senzorii mouse/pointer și pentru zonele cu drag HTML5. Nu se face click pe sursă la finalul unei trageri. Anularea gestului sau trecerea la două degete eliberează tragerea fără drop.
- Dezactivarea cursorului redă gesturile tactile normale. Cursorul virtual nu emulează un mouse al sistemului de operare; unele controale native, hover-uri CSS și operații care cer evenimente de încredere depind în continuare de browser. Tragerea între ferestre diferite ale browserului nu poate fi realizată prin acest cursor virtual.

**Mod mobil** restaurează viewport-ul inițial, eliberează blocarea orientării și închide fullscreen-ul deschis de această funcție. Cursorul rămâne în starea aleasă de utilizator.

### Tastaturi virtuale

Iconița calculator deschide **Numpad**, iar iconița tastatură deschide o tastatură QWERTY cu diacritice. Selectează câmpul dorit înainte sau după deschidere; tastele publică valoarea în formularul React, inclusiv în câmpurile controlate. Ambele panouri oferă trei dimensiuni — **Mică, Medie, Mare** — memorate în browser. Numpad-ul acceptă zecimale, minus și ștergere. Tastatura are majuscule, spațiu, ștergere și Enter, precum și tasta **`** pentru scurtătura configurată pe Backquote (implicit căutarea universală). Această tastă eliberează focusul câmpului și folosește dispecerul existent de scurtături; nu inserează caracterul în ultimul câmp editat. Restricțiile obișnuite ale scurtăturilor în dialoguri rămân valabile.

Panourile se pot muta independent și se închid cu X. În **Opțiuni mobile → Dezactivează tastatura Android**, poți suprima tastatura nativă chiar și fără un panou virtual deschis. Se memorează această alegere. Aplicația aplică `inputmode=none` câmpurilor editabile, inclusiv celor adăugate ulterior, și restaurează modurile inițiale când debifezi opțiunea. Cât o tastatură virtuală este deschisă, aceeași suprimare se aplică temporar. **La login, tastatura nativă rămâne disponibilă**, deoarece instrumentele flotante sunt ascunse acolo. Valorile, editabilitatea și tastatura fizică nu sunt blocate. Controalele native de tip dată, fișier și dropdown păstrează interacțiunea browserului.

Instrumentele pot fi afișate și deasupra dialogurilor native ale aplicației. Nu reprezintă o tastatură sau un cursor al sistemului de operare și nu pot controla interfața Chrome sau alte aplicații.

### Materiale comandate

Pagina `/aprovizionare/materiale-comandate` este accesibilă din sidebar, sub Aprovizionare, cu aceleași drepturi și funcții de recepție. Poți ascunde/reordona intrarea din personalizarea meniului. În **Administrare → Personalizare → Aspect și texte → Materiale comandate** există setări distincte pentru titluri, material, format/cod, comandă/client, cantități, data recepției și controale, cu previzualizare și salvare globală sau per utilizator.

## Actualizări și ecran alb

Butonul mic **↻** din dreapta sus deschide manual repararea. Este montat în afara furnizorilor aplicației, pentru a rămâne accesibil când pagina nu se poate afișa. Aceeași fereastră se deschide pentru erori de încărcare a codului vechi, erori React capturate și pagini fără conținut. Nu toate cauzele unui ecran alb pot fi detectate dacă însuși codul inițial al aplicației nu se descarcă.

În producție, aplicația verifică versiunea publicată la aproximativ cinci minute și la revenirea în tab. O actualizare afișează o invitație la reîncărcare, fără a scoate automat utilizatorul din cont. Versiunea este generată la build; nu sunt necesare variabile Vercel noi.

1. Salvează lucrul deschis, apoi folosește **Reîncarcă aplicația**. Se elimină cache-urile de resurse din CacheStorage și se cere un document nou. Ciornele și preferințele din localStorage/sessionStorage sunt păstrate.
2. **Reîncearcă pagina** reia încărcarea permisiunilor sau, în pagina de eroare, randarea componentei.
3. Dacă problema persistă, **Repară sesiunea** cere confirmare. Șterge doar autentificarea PocketBase (`pb_auth` și `pocketbase_auth`) și deschide login-ul. Nu șterge toate cookie-urile, ciornele sau personalizarea și nu dezînregistrează serviciile pentru notificări.

O problemă temporară de rețea la verificarea sesiunii nu mai șterge automat o sesiune locală validă. Permisiunile pot fi reîncercate la revenirea conexiunii sau a ferestrei. Un cookie expirat nu mai este tratat de middleware drept sesiune validă și nu mai poate suprascrie o sesiune locală încă valabilă. Aceste verificări locale nu acordă acces la date: serverul continuă să verifice autentificarea și permisiunile.

Surse pentru limitările browserului: [fullscreen și navigationUI](https://developer.mozilla.org/en-US/docs/Web/API/Element/requestFullscreen), [mărirea automată a textului](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/text-size-adjust), [blocarea orientării](https://developer.mozilla.org/en-US/docs/Web/API/ScreenOrientation/lock), [evenimente sintetice](https://developer.mozilla.org/en-US/docs/Web/API/Event/isTrusted).
