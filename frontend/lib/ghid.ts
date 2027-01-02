/** Manualul din aplicație: fluxul complet, zonele și rolurile. Textele descriu numai ce există în ecrane; ghidurile pas cu pas trimit aici. */
export type Pas = readonly [titlu: string, text: string];
export type Capitol = { id: string; grup: string; nume: string; rezumat: string; href?: string; zona?: string; pasi: readonly Pas[]; detalii: readonly string[] };
export type EtapaFlux = { id: string; nume: string; cine: string; text: string; rezultat: string; capitol: string };

export const FLUX: readonly EtapaFlux[] = [
  { id: 'cerere', nume: 'Cerere', cine: 'Vânzări', text: 'Agentul scrie ce vrea clientul, termenul dorit și cine trebuie să răspundă cu prețul.', rezultat: 'Cererea primește număr, apare la departamentele alese și în lista de comenzi.', capitol: 'cereri' },
  { id: 'preluare', nume: 'Preluare și întrebări', cine: 'Proiectare, DTP, Aprovizionare, Producție', text: 'Fiecare departament ales preia separat cererea. Dacă lipsește ceva, întreabă agentul fără să îi oprească pe ceilalți.', rezultat: 'Statusul trece singur în „Cerere preluată” sau „Necesar feedback”.', capitol: 'cereri' },
  { id: 'estimare', nume: 'Estimare și materiale', cine: 'Departamentele cererii', text: 'Se calculează materialele, procesele și ambalarea pe fiecare articol, cu prețurile din Magazie și tarifele firmei. Asistentul AI poate propune rândurile.', rezultat: 'Cererea trece manual în „Așteaptă prețuri” sau „Cerere completată”.', capitol: 'estimare' },
  { id: 'oferta', nume: 'Ofertă', cine: 'Vânzări', text: 'Agentul pornește de la cost, pune prețul, tipărește oferta sau o salvează ca PDF și o marchează trimisă.', rezultat: 'Oferta trimisă nu se mai schimbă. Pentru alt preț se face o revizie.', capitol: 'oferte' },
  { id: 'comanda', nume: 'Comandă fermă', cine: 'Vânzări', text: 'După acceptare, cererea devine comandă pe același rând, cu estimarea, materialele și fișierele ei.', rezultat: 'Comanda primește numărul din seria firmei. Termenul clientului ajunge la producție ca propunere.', capitol: 'fisa' },
  { id: 'bt', nume: 'Bun de tipar', cine: 'DTP și Vânzări', text: 'DTP trimite machetele pe articole, iar agentul notează răspunsul clientului.', rezultat: 'Aprobarea aparține versiunii: o machetă nouă cere alt acord.', capitol: 'bt' },
  { id: 'aprovizionare', nume: 'Aprovizionare', cine: 'Aprovizionare', text: 'Necesarul din estimare se comandă la furnizori și se recepționează, total sau parțial.', rezultat: 'Recepția intră în stocul din Magazie, iar costul rămâne la comandă.', capitol: 'aprovizionare' },
  { id: 'planificare', nume: 'Planificare', cine: 'Directorul de producție', text: 'Lucrarea se așază pe zile și pe departamente în Calendar.', rezultat: 'Operatorii și hala văd automat ce au de făcut și în ce ordine.', capitol: 'calendar' },
  { id: 'productie', nume: 'Producție', cine: 'Operatori și Producție hală', text: 'Fiecare pornește operația, mută progresul, semnalează problemele și marchează ce a terminat.', rezultat: 'Progresul se vede imediat în Calendar și în lista de comenzi.', capitol: 'operator' },
  { id: 'livrare', nume: 'Livrare', cine: 'Producție și Logistică', text: 'Se livrează tot sau în tranșe, cu aviz, mașină și traseu.', rezultat: 'Statusul devine „Livrată parțial” sau „Livrată”, după cantitățile confirmate.', capitol: 'logistica' },
  { id: 'postcalcul', nume: 'Postcalcul', cine: 'Producție și Aprovizionare', text: 'Se compară estimarea cu materialele și manopera reale.', rezultat: 'Vezi profitul real al lucrării și ce să corectezi la următoarea estimare.', capitol: 'costuri' },
];

export const ROLURI_GHID: readonly { id: string; nume: string; zi: string; pasi: readonly string[]; capitole: readonly string[] }[] = [
  { id: 'vanzari', nume: 'Vânzări', zi: 'Începi din Acasă: cererile care așteaptă un răspuns de la tine, ofertele de urmărit și BT-urile fără răspuns de la client.', pasi: ['Deschizi cererea cât vorbești cu clientul și alegi departamentele care răspund.', 'Răspunzi la întrebări din cerere, nu separat, ca să le vadă toți cei care lucrează.', 'Când costurile sunt gata, pregătești oferta, o marchezi trimisă și alegi când îl suni pe client.', 'La acceptare transformi cererea în comandă și urmărești BT-urile.', 'Dacă clientul cere altă dată, folosești „Cere alt termen”; calendarul se mută numai după decizia producției.'], capitole: ['acasa', 'cereri', 'oferte', 'fisa', 'bt', 'clienti'] },
  { id: 'proiectare', nume: 'Proiectare', zi: 'Vezi pe Acasă cererile de preluat și pe cele la care lucrezi.', pasi: ['Preiei cererea, ca nimeni să nu lucreze în paralel la același lucru.', 'Completezi consumurile în Estimare și materiale. Poți porni din catalog, din Excel sau de la propunerea AI.', 'Verifici cotele produselor clientului din „Produse de referință”.', 'Schimbi statusul cererii când ai terminat partea ta.', 'La comandă, pui fișierele în dosarul ei și scrii adresa pentru tăiere.'], capitole: ['cereri', 'estimare', 'ai', 'produse', 'fisiere'] },
  { id: 'dtp', nume: 'DTP', zi: 'Vezi cererile de preluat și BT-urile de trimis sau de corectat. Cele respinse apar primele.', pasi: ['Preiei cererile pe partea de grafică și completezi printul în estimare.', 'Încarci macheta la articol și o marchezi trimisă la client.', 'Dacă vine cu modificări, trimiți o versiune nouă; cea veche rămâne în istoric.', 'Pui adresa fișierelor de print, care apare la operator.'], capitole: ['bt', 'cereri', 'estimare', 'fisiere'] },
  { id: 'productie', nume: 'Director de producție', zi: 'Vezi termenele de confirmat, comenzile neplanificate, întârzierile și livrările.', pasi: ['Accepți termenul cerut sau propui altul.', 'Așezi comanda în calendar și o tragi pe departamentele care lucrează la ea.', 'Urmărești progresul și problemele direct pe cartonașe.', 'Programezi livrarea și mașina.', 'La final, cauți în Consumuri și costuri diferența față de estimare.'], capitole: ['calendar', 'fisa', 'probleme', 'logistica', 'costuri'] },
  { id: 'aprovizionare', nume: 'Aprovizionare', zi: 'Vezi cererile care așteaptă prețuri, comenzile cu materiale de cumpărat, ce trebuie să vină și ce este sub prag.', pasi: ['Completezi prețurile cerute în estimare.', 'Verifici necesarul fiecărei comenzi și marchezi ce ai comandat, cu furnizorul.', 'Recepționezi marfa, chiar dacă vine în mai multe rânduri, și atașezi factura.', 'Ții prețurile din Magazie la zi: din ele se calculează estimările noi.'], capitole: ['aprovizionare', 'materiale', 'magazie', 'costuri'] },
  { id: 'operator', nume: 'Operator', zi: 'Deschizi Mod Operator: ai lucrările zilei pe departamentul tău, în ordinea de lucru.', pasi: ['Citești instrucțiunile și deschizi fișierele cu butonul Explorer.', 'Apeși START, muți progresul și apeși Gata la final.', 'La orice blocaj, apeși butonul de problemă și scrii pe scurt ce s-a întâmplat.', 'Dacă nu mai ajungi la o lucrare azi, o împingi pe ziua următoare din Acțiuni.'], capitole: ['operator', 'probleme', 'hala'] },
  { id: 'hala', nume: 'Producție hală', zi: 'Deschizi Mod Hală pe telefon: proiectele tale, pontajul, montajele, releveele și semnalările.', pasi: ['Pontezi sosirea.', 'Deschizi proiectul și verifici cerințele și referințele.', 'Pornești și termini operațiile tale.', 'Ridici materialul din magazie scanând eticheta de pe raft.', 'Pontezi plecarea.'], capitole: ['hala', 'montaje', 'relevee', 'magazie', 'pontaj'] },
  { id: 'admin', nume: 'Administrator', zi: 'Pregătești firma o singură dată, apoi verifici din când în când copiile și sănătatea aplicației.', pasi: ['Completezi datele firmei și seriile de numere.', 'Creezi departamentele, conturile și agenții.', 'Alegi drepturile fiecărui rol și notificările.', 'Alegi unde stau dosarele comenzilor și copiile de siguranță.', 'Dacă lipsește cineva, folosești Delegări, nu parola colegului.'], capitole: ['administrare', 'notificari', 'delegari', 'calculator'] },
];

export const CAPITOLE: readonly Capitol[] = [
  { id: 'acasa', grup: 'Zi de zi', nume: 'Acasă', href: '/', rezumat: 'Pagina care îți spune ce ai de făcut azi. Fiecare rol pornește cu widgeturile potrivite, iar tu le schimbi cum vrei.', pasi: [
    ['Citește întâi listele', 'Fiecare listă arată numai ce ține de tine. Nota roșie înseamnă întârziere. Apasă rândul și ajungi direct la lucrare; livrarea și termenul cerut se confirmă direct din listă.'],
    ['Folosește butoanele de sus', 'Cerere nouă, Comandă nouă, Montaj nou și Releveu nou pornesc o lucrare. Sub titlu sunt Pontaj, Activitate colegi, Instrumente și Probleme și blocaje.'],
    ['Aranjează pagina', 'Trage un widget de titlu ca să îi schimbi locul. Din „Personalizează” alegi ce vezi și în ce ordine. Aranjarea este numai a contului tău.'],
    ['Schimbă opțiunile unui widget', 'Butonul de opțiuni de pe widget îi modifică titlul și ce arată, de exemplu cu câte zile înainte apar termenele.'],
  ], detalii: ['Ținta de vânzări și vânzările pe luni socotesc comenzile livrate, în lei, fără TVA.', 'Cursul euro vine de la BNR. Fără internet îl scrii de mână.', 'Listele se actualizează singure când un coleg schimbă ceva.', 'Butonul „Setări” apare numai dacă administratorul ți-a dat voie să schimbi ceva: aspectul, meniul, statusurile sau tipologiile.', 'Administratorul poate folosi widgeturile tuturor rolurilor.'] },
  { id: 'cautare', grup: 'Zi de zi', nume: 'Căutare, meniu și scurtături', rezumat: 'Cum ajungi repede oriunde, fără să cauți prin pagini.', pasi: [
    ['Caută din orice pagină', 'Tasta ` (sub Esc) deschide căutarea universală. Găsește comenzi, clienți, materiale și pagini.'],
    ['Folosește cifrele', 'Implicit: 1 Acasă, 2 Sarcinile mele, 3 Comenzi, 5 Magazie, 6 Aprovizionare, 7 Clienți, 8 Mod Operator, 9 Logistică. Nu se declanșează cât scrii într-un câmp.'],
    ['Întoarce-te repede', 'Esc merge un pas înapoi. Esc apăsat de două ori te duce la pagina ta de start.'],
    ['Aranjează meniul', 'Din Aspect și meniu schimbi ordinea, ascunzi ce nu folosești, mărești meniul și alegi alte taste.'],
  ], detalii: ['` urmat de Q deschide un task personal nou, iar ` urmat de W arată taskurile tale.', 'Shift + ` arată sau ascunde meniul.', 'În liste și în calendar, click dreapta pe o lucrare deschide acțiunile rapide. Pe telefon și pe tabletă ții apăsat.', 'Un modul care lipsește din meniu este oprit de firmă sau nu ține de rolul tău.'] },
  { id: 'cereri', grup: 'De la client la comandă', nume: 'Cereri', href: '/cereri', zona: 'cereri', rezumat: 'Orice lucrare pornește de aici. Cererea ține la un loc ce vrea clientul, întrebările, calculele și ofertele.', pasi: [
    ['Scrie cererea', 'Alegi clientul sau îl scrii pe loc dacă este nou, dai un nume lucrării, alegi tipologia și notezi detaliile. Numărul este rezervat pentru tine cât ai formularul deschis.'],
    ['Adaugă imagini și fișiere', 'Le alegi, le tragi în pagină sau le lipești cu Ctrl+V. Dacă cererea a venit pe e-mail, copiezi titlul exact, ca să găsiți conversația.'],
    ['Pornește de la ceva cunoscut', '„Adaugă din catalog” pune un produs gata calculat. „Alege din bibliotecă” aduce cotele produsului pentru care construiești.'],
    ['Alege de unde vine prețul', '„Calculez eu” te duce direct la ofertă. „Din istoric” pornește de la o lucrare asemănătoare. „Cer prețuri departamentelor” trimite cererea la cine alegi.'],
    ['Preia și lucrează', 'Departamentul apasă „Preia cererea”, apoi „Estimare și materiale”. Dacă nu mai poate continua, „Renunț la preluare” o lasă liberă pentru un coleg.'],
    ['Lămurește ce lipsește', '„Întreabă agentul” trimite întrebarea și schimbă statusul în „Necesar feedback”. Celelalte departamente își continuă lucrul.'],
    ['Marchează stadiul', 'După preluare, statusul se schimbă manual din dreapta: „Așteaptă prețuri” când mai trebuie costuri de la aprovizionare, „Cerere completată” când totul este calculat.'],
  ], detalii: ['Statusurile, în ordine: Cerere lansată, Cerere preluată, Așteaptă prețuri, Necesar feedback, Cerere completată, Ofertă trimisă, Comandă fermă. Pot urma și Refuzată sau Anulată.', '„Ofertă trimisă” și orice schimbare după ea aparțin agentului cererii.', 'Termenul scris în cerere este dorința clientului. Nu mută nimic în calendar.', '„Colegi pe aceeași cerere” pot răspunde, oferta și transforma în comandă în locul tău.', 'O cerere închisă rămâne în istoric, cu motivul ei, și poate fi redeschisă.', 'Cererea greșită sau dublă se șterge cu butonul roșu din listă sau din fișa ei, împreună cu ofertele. Dacă din ea a ieșit o comandă, ștergi întâi comanda.', 'Pentru o urgență, „Comandă fermă fără ofertă” pornește lucrarea imediat; valoarea se completează ulterior.', 'Cererile apar și în lista de comenzi, cu eticheta „cerere”, ca să vezi tot ce urmează.'] },
  { id: 'estimare', grup: 'De la client la comandă', nume: 'Estimare și materiale', rezumat: 'Același tabel pentru cerere, ofertă și aprovizionare. Ce calculezi o dată merge mai departe cu lucrarea.', pasi: [
    ['Împarte lucrarea pe articole', 'Bara de sus are câte o filă pentru fiecare produs. „Adaugă articol” face unul gol, iar „Din catalog” aduce unul gata calculat.'],
    ['Alege cantitatea', '„Cerut” este tirajul clientului, iar „Calcul” este tirajul pentru care scrii consumurile. Așa poți calcula pentru o placă și oferta pentru o mie de bucăți.'],
    ['Completează cele trei tabele', 'Materiale, Procese tehnologice, Ambalare și logistică. Materialul se alege din Magazie, cu formatul și prețul lui; procesul vine cu tariful din Configurare servicii.'],
    ['Compară versiuni', 'Un articol poate avea mai multe variante, de exemplu alt material. Steaua marchează varianta care intră în ofertă.'],
    ['Lucrează din Excel', 'Descarci tabelul, îl completezi și îl încarci înapoi. Modelul are aceleași coloane ca pagina.'],
    ['Treci la prețuri și aprovizionare', '„Prețuri și ofertă” adună costurile pe articole. „Aprovizionare” arată necesarul de cumpărat.'],
  ], detalii: ['Enter adaugă un rând nou, ca să poți scrie fără mouse.', 'Un material care lipsește din Magazie se poate adăuga de pe rândul lui.', 'Lângă material poți păstra linkuri de unde se cumpără.', '„Salvează ca produs” transformă articolul într-un produs de catalog, cu descriere, imagine și consumuri.', 'Moneda tarifelor este comună pentru toată firma. Cursul folosit rămâne scris pe estimare.', 'Imaginea și descrierea tehnică apar și în oferta PDF; costurile nu apar niciodată.'] },
  { id: 'ai', grup: 'De la client la comandă', nume: 'Cotații AI', href: '/cotatii-rapide', zona: 'cotatii_rapide', rezumat: 'Asistentul citește cererea, pozele și schițele și propune consumuri. Tu hotărăști ce intră în estimare.', pasi: [
    ['Dă-i context', 'Scrie dimensiunile, cantitatea, materialele și montajul. Bifează fișierele cererii pe care are voie să le citească. Pozele se pot lipi cu Ctrl+V și se văd în mic înainte să le trimiți.'],
    ['Verifică costul înainte', 'Costul estimat apare înainte să trimiți, iar cel real lângă răspuns. Limita lunară a firmei nu poate fi depășită. Modelul local nu costă nimic.'],
    ['Alege rândurile', 'Propunerea vine pe materiale, procese și ambalare, cu încadrarea pieselor pe coli. Bifezi ce păstrezi, corectezi și adaugi în estimare.'],
    ['Cere documentația', 'Asistentul face lista de piese, iar aplicația desenează vederile cotate, modelul 3D, PDF, STL și DXF. Fișierele se pot atașa la cerere.'],
    ['Învață-l regulile firmei', 'Scrie-le ca pentru un coleg nou, de exemplu „La casete folosim LED 6500K”. În răspuns vezi cum a fost respectată fiecare.'],
  ], detalii: ['Merge cu o cheie Claude sau ChatGPT, plătită de firmă după consum, ori gratuit cu un model local, pe un calculator cu placă video.', 'Modelul local are aceleași unelte ale aplicației, dar greșește mai des și nu caută prețuri pe internet. „Ce a făcut” arată fiecare pas.', 'Când modelul local nu încape în locul de răspuns, aplicația reia singură pasul. Dacă tot nu reușește, mesajul spune din ce cauză, iar propunerea de dinainte rămâne neschimbată.', 'Verifică întotdeauna cotele înainte de tăiere.', 'Imaginile generate sunt pentru prezentare, nu pentru execuție. Au nevoie de cheia ChatGPT sau de generatorul local.', 'În afara firmei pleacă numai ce scrie sub butonul „Trimite”. Cu modelul local nu pleacă nimic.', 'Fără modulul pornit, restul estimării funcționează la fel.'] },
  { id: 'oferte', grup: 'De la client la comandă', nume: 'Oferte', rezumat: 'Costul devine preț, apoi document pentru client. Fiecare revizie trimisă rămâne exact cum a plecat.', pasi: [
    ['Pregătește oferta', 'Articolele vin din estimare, cu costul lor. Poți adăuga și articole scrise de mână.'],
    ['Pune prețul', '„Calculează prețurile din cost” aplică un adaos procentual la toate articolele. Apoi schimbi orice preț. În dreapta vezi costul intern și marja.'],
    ['Completează condițiile', 'Termen de execuție, plată, garanție, montaj. Condițiile standard ale firmei apar singure și se pot schimba pe fiecare ofertă.'],
    ['Trimite-o clientului', '„Tipărește sau PDF” face documentul. După ce îl trimiți din e-mailul tău, apeși „Marchează trimisă” și alegi când îl suni pe client.'],
    ['Notează răspunsul', 'Acceptată, acceptată parțial sau refuzată. La o acceptare parțială bifezi articolele, iar aplicația pregătește revizia numai cu ele.'],
    ['Fă o revizie', '„Revizie nouă” copiază oferta și îi crește numărul. Cea trimisă înainte rămâne în istoric.'],
  ], detalii: ['Costurile și marja sunt numai pentru firmă. Nu apar pe oferta tipărită.', 'Articolele fără preț trebuie confirmate ca gratuite înainte să marchezi oferta trimisă.', 'Bifa BT arată ce articole au nevoie de acordul clientului pe machetă.', 'Fără o dată aleasă, reamintirea vine după trei zile.', 'Cursul rămâne fixat pe ofertă, chiar dacă BNR îl schimbă mâine.'] },
  { id: 'clienti', grup: 'De la client la comandă', nume: 'Clienți', href: '/clienti', zona: 'clienti', rezumat: 'Datele de facturare, contactele și înțelegerile de preț, la îndemână pentru toată echipa.', pasi: [
    ['Găsește clientul', 'Cauți după nume, CUI, contact sau agent.'],
    ['Completează fișa', 'CUI, Registrul Comerțului, cont bancar, adresă și persoana de contact ajung pe oferte și avize.'],
    ['Alege agentul', 'Clientul intră în widgetul „Clienții mei” de pe Acasă al agentului ales. Dacă nu alegi pe nimeni, contează agentul cu cele mai multe comenzi la acel client.'],
    ['Notează prețurile speciale', 'De exemplu „Banner, 10 EUR/mp”. Rămân în fișă, ca să nu le cauți prin e-mailuri.'],
  ], detalii: ['Poți scrie un client nou direct din cerere. Completezi restul datelor mai târziu.', 'Produsele fizice primite de la client stau în Produse standardizate, la „Produsele clienților”.'] },
  { id: 'comenzi', grup: 'Comenzi', nume: 'Lista de comenzi', href: '/comenzi', zona: 'lista_comenzi', rezumat: 'Toate lucrările, de la cerere la livrare, cu flux, termen și departamente pe un singur rând.', pasi: [
    ['Alege vederea', 'Fiecare tab are regulile lui: Toate, Cereri, Cotații, Livrate, Arhivă. Rotița îl configurează, iar + adaugă unul nou, de exemplu numai comenzile tale urgente.'],
    ['Caută și sortează', 'Cauți după număr, client sau titlu; „Căutare avansată” caută și în detalii. Sortarea prin tragere păstrează ordinea aleasă de tine.'],
    ['Lucrează din listă', 'Un click pe titlu deschide fișa. Click dreapta arată toate acțiunile odată: status, prioritate, termen, workflow și fișiere, fără să o deschizi.'],
    ['Alege coloanele', 'Din „Coloane” ascunzi sau readuci informații, iar marginea antetului schimbă lățimea lor.'],
    ['Exportă', '„Opțiuni listă” face un PDF din lista afișată acum.'],
  ], detalii: ['Punctele de flux sunt, în ordine: Client Service, Proiectare, DTP, Aprovizionare. Gri înseamnă nepornit, galben în curs, verde terminat, roșu oprit.', 'Fluxul arată pregătirea lucrării. Statusul arată unde se află comanda. Sunt separate.', 'Ctrl ținut apăsat peste un rând arată articolele, fără să deschizi fișa.', '„Resetează filtrele” golește căutarea și revine la „Toate”; regulile taburilor rămân.', 'Arhivarea păstrează comanda. Nu este ștergere.', 'Aceeași listă se poate deschide și sub calendar.'] },
  { id: 'fisa', grup: 'Comenzi', nume: 'Fișa comenzii', rezumat: 'Tot ce ține de o lucrare: valoare, articole, BT, consumuri, fișiere, livrări și discuția echipei.', pasi: [
    ['Antetul', 'Client, titlu, agent, status și termen. Termenul poate fi fix, estimat, în tranșe sau de stabilit (TBD). Cele patru etape de flux se schimbă dintr-o apăsare.'],
    ['General', 'Prioritatea, data de început, articolele cu prețul lor, moneda, detaliile, departamentele, persoanele și logistica.'],
    ['Articole și BT', 'Fiecare articol are etapa lui, bunul de tipar și cantitatea livrată.'],
    ['Estimare și materiale', 'Calculele venite din cerere, pe care le poți continua.'],
    ['Consumuri și costuri', 'Ce s-a ridicat din magazie, manopera și profitul real.'],
    ['Fișiere', 'Dosarul comenzii, fișierele încărcate și referințele vizuale pentru producție.'],
    ['Discuția și istoricul', 'Cu @ menționezi un coleg, care primește notificare. Cu Ctrl+V lipești o poză. Istoricul arată cine a schimbat ce și când.'],
  ], detalii: ['O modificare din fișă se păstrează după „Salvează”. BT-ul, livrările, fișierele și mesajele se salvează singure, pe loc.', 'Valoarea comenzii este suma articolelor cu preț, fără și cu TVA. La comenzile preluate din iBee rămâne valoarea de acolo.', 'Prețurile le văd vânzările, directorul de producție și administratorul.', '„Alege workflow” pune dintr-o alegere departamentele și persoanele obișnuite pentru un tip de lucrare.', 'Dacă termenul a fost cerut de client, el apare ca „termen cerut” până îl acceptă directorul de producție.', 'Fișa se descarcă și ca PDF.'] },
  { id: 'bt', grup: 'Comenzi', nume: 'Bun de tipar', rezumat: 'Acordul clientului pe machetă, urmărit pe fiecare articol și pe fiecare versiune.', pasi: [
    ['Stabilește ce are nevoie de BT', 'Un articol fără grafică, de exemplu montajul, se trece „Fără BT” și nu mai apare în liste.'],
    ['Trimite macheta', '„Trimite la DTP” o cere, apoi DTP încarcă fișierul trimis clientului sau scrie unde se află. Versiunea se numerotează singură.'],
    ['Notează răspunsul', '„Clientul a aprobat” sau „Cere modificări”, cu ce vrea schimbat.'],
    ['Trimite altă versiune', 'Aprobarea celei vechi nu se mută pe cea nouă. Producția vede mereu ultima versiune aprobată.'],
  ], detalii: ['PDF sau imagine, cel mult 50 MB.', 'Punctul Client Service din listă și din calendar urmează singur situația BT-urilor.', 'BT-urile fără răspuns apar pe Acasă la agent, iar cele respinse sunt primele la DTP.'] },
  { id: 'fisiere', grup: 'Comenzi', nume: 'Fișiere și dosare', rezumat: 'Fiecare comandă are un dosar cu aceeași structură, pe server, pe NAS sau în cloud.', pasi: [
    ['Dosarul se creează singur', 'Locul și structura se aleg o singură dată, din Administrare, Găzduire și stocare. Dacă locul este oprit, dosarele se fac când revine.'],
    ['Deschide-l cu Explorer', 'Butonul din fișă deschide dosarul direct în Windows. Aceeași adresă apare la operator și în „Editează taskul” din calendarul departamentelor.'],
    ['Separă tăierea de print', 'Comanda are o adresă pentru tăiere și prelucrare și una pentru print. Se completează singure din dosar, dar le poți schimba.'],
    ['Adaugă referințe vizuale', 'Imagini, PDF și PowerPoint pentru producție. Le ordonezi prin tragere și le grupezi cu separatoare, care devin titluri în PDF.'],
  ], detalii: ['Explorer are nevoie de programul Craftelis pe acel calculator. Se instalează odată cu aplicația pe server, iar pe celelalte din Resurse downloadabile.', 'Ca adresa să meargă pentru toți, dosarul trebuie partajat în rețeaua firmei.', 'O adresă scrisă de un om nu este niciodată înlocuită automat.', 'Un subdosar marcat „Numai birou” nu apare producției.', 'Pe telefon vezi adresa, dar fereastra Explorer se deschide numai pe Windows.'] },
  { id: 'calendar', grup: 'Producție', nume: 'Calendar', href: '/calendar', zona: 'calendar', rezumat: 'Planul săptămânii. Sus lucrează departamentele, dedesubt sunt lucrările pe zile.', pasi: [
    ['Așază o lucrare', 'O tragi din lista de sub calendar sau din „Așteptare” pe un loc ori pe numele zilei. Pe numele zilei intră în primul loc liber.'],
    ['Pune-o pe departamente', 'Trage aceeași lucrare peste numele unui departament. Intră în programul lui, iar operatorul o vede în ziua respectivă.'],
    ['Editează taskul', 'În calendarul departamentului, meniul lucrării schimbă perioada, instrucțiunile pentru operator și ordinea. Tot aici sunt adresele fișierelor, cu buton Explorer.'],
    ['Alege culoarea', 'Butonul de culoare de pe cartonaș îți lasă ție alegerea. Singurul pas care o schimbă automat este „Livrat”, când cartonașul se face verde. Din „Culori” scrii ce înseamnă fiecare.'],
    ['Urmărește progresul', 'Barele de pe cartonaș sunt departamentele. Se umplu pe măsură ce operatorii lucrează. Deschizi cartonașul și apeși pe bară, la procentul dorit: se salvează imediat, cu „Anulează” câteva secunde.'],
    ['Anunță operatorii', 'Butonul de lângă departament le trimite programul nou.'],
    ['Printează programul', 'Export A4 sau A3, pe săptămână sau pe un interval ales.'],
  ], detalii: ['Alt ținut la tragere mută lucrarea într-o fereastră separată; Alt și Shift fac o copie.', '„Auto populează” adaugă comenzile cu termen fix din săptămâna afișată.', 'Poți vedea o săptămână sau două alăturate și poți deschide o săptămână în altă fereastră, de exemplu pe al doilea monitor.', '„Task fără comandă” rezervă timp pe un departament pentru întreținere sau altceva.', 'Pinul ține un cartonaș sus. Bifa verde trece toată comanda la Livrate.', 'Rândurile de departamente se aranjează pe unul sau mai multe rânduri, din butonul de configurare.', 'Pe telefon și pe iPad ții apăsat pe lucrare ca să o muți.'] },
  { id: 'operator', grup: 'Producție', nume: 'Mod Operator', href: '/operator', zona: 'mod_operator', rezumat: 'Lista de lucru a unui departament pentru o zi, cu butoane mari și fără altceva pe ecran.', pasi: [
    ['Alege departamentul și ziua', 'Dacă ai un singur departament, este deja ales.'],
    ['Pregătește lucrarea', 'Citești instrucțiunile, verifici referințele și deschizi dosarul cu Explorer.'],
    ['START, progres, Gata', 'Apeși pe bară, la reperul sau procentul dorit. 100% nu înseamnă terminat: confirmi cu Gata.'],
    ['Pauză', 'Când pornești altă lucrare, cea dinainte intră singură în pauză.'],
    ['Problemă', 'Scrii ce s-a întâmplat. Colegii desemnați primesc o alertă, iar lucrarea se colorează în calendar.'],
    ['Nu mai ajungi azi', 'Din Acțiuni împingi lucrarea pe ziua următoare și îi anunți pe cei care planifică.'],
  ], detalii: ['Restanțele rămân în listă, cu numărul de zile întârziate.', 'Terminatele se văd în „Completate azi” și se pot redeschide.', 'Chatul este al departamentului: îl văd toți cei care lucrează acolo.', 'Din Acțiuni, scanarea QR scoate din stoc materialul de pe raft, direct pe comanda la care lucrezi.', 'Programul zilei se poate exporta în PDF.'] },
  { id: 'hala', grup: 'Producție', nume: 'Mod Hală', href: '/hala', zona: 'mod_hala', rezumat: 'Aplicația pentru telefon: proiecte, pontaj, relevee, magazie și semnalări.', pasi: [
    ['Deschide proiectele tale', 'Vezi lucrările în care ești trecut tu sau departamentul tău, cu operațiile și termenul lor.'],
    ['Lucrează pe operație', 'Start, Pauză, Terminat și Problemă, ca în Mod Operator.'],
    ['Semnalează din teren', 'Alegi lucrarea, faci una sau mai multe poze și scrii ce ai observat. Persoanele desemnate verifică semnalarea din calendar.'],
    ['Folosește departamentele', 'Butoanele de departament deschid lista de lucru a zilei.'],
  ], detalii: ['Adaugă aplicația pe ecranul principal al telefonului, ca să pornească precum una obișnuită.', '„Terminat” de pe sarcina ta nu livrează comanda.', 'Proiectele deschise recent rămân la îndemână.'] },
  { id: 'probleme', grup: 'Producție', nume: 'Probleme și blocaje', href: '/probleme', rezumat: 'Un blocaj are un responsabil, o discuție și o rezolvare, nu doar un mesaj pierdut.', pasi: [
    ['Semnalează', 'Din Operator, din Hală, din calendar sau din fișa comenzii.'],
    ['Preia', 'Cineva își asumă problema, ca restul să știe că se lucrează la ea.'],
    ['Rezolvă', 'Scrii ce s-a făcut și o închizi. Culoarea de pe calendar revine la normal.'],
  ], detalii: ['A citi o problemă, a o prelua și a o rezolva sunt trei lucruri separate.', 'Destinatarii alertelor se aleg din Administrare, Notificări, Alerte de la operatori.', 'Filtrele Active, Rezolvate și Ale mele împart lista.'] },
  { id: 'campanii', grup: 'De la client la comandă', nume: 'Campanii', href: '/campanii', rezumat: 'De la lista de locații la ultima poză de montaj: trasee calculate, lucrări, plecări, oferta și un link pentru client.', pasi: [
    ['Adaugă locațiile', 'Le scrii pe rând sau alegi un fișier Excel. Vezi câteva rânduri din fiecare coloană și spui ce conține. Pentru o coloană în plus, cum ar fi numărul magazinului, alegi „Câmp nou…”.'],
    ['Verifică harta', 'Locațiile apropiate apar ca un singur punct, cu numărul lor. Mărește harta sau apasă pe punct ca să se despartă. Cele roșii nu au încă echipă.'],
    ['Pune echipele', 'Adaugi echipe noi sau din librărie și tragi litera fiecăreia pe orașul ei. Alegi ce acoperă: o rază, județele bifate sau o zonă desenată cu mâna pe hartă.'],
    ['Generează traseele', 'Alegi programul, durata medie a unei intervenții, costurile și felul traseului: turneu, locație cu locație, pe săptămâni sau cel mai ieftin.'],
    ['Ajustează și acceptă', 'Pentru fiecare echipă vezi zilele, kilometrii, nopțile de cazare și media pe zi. Tragi o oprire în altă zi sau o muți la altă echipă, iar totul se recalculează.'],
    ['Scrie lucrările o singură dată', 'În Lucrări adaugi ce este de făcut, una câte una sau o listă lipită. Le pui în toate locațiile deodată, apoi bifezi sau scoți locații, pe oraș ori pe echipă, și schimbi cantitatea unde diferă.'],
    ['Fă oferta', 'Lucrările, cu prețurile lor, și deplasarea trec într-o ofertă pe care o completezi și o trimiți ca pe oricare alta.'],
    ['Stabilește plecările', 'În Desfășurare alegi ziua în care pleacă fiecare traseu și scrii o mențiune pentru echipă. Apasă pe un traseu ca să-l vezi pe hartă.'],
    ['Dă acces celor din afară', 'Clientul primește un link în care vede progresul, pozele și problemele, fără prețuri și telefoane. Echipa externă primește un link și un cod, iar pe telefon vede numai locațiile ei.'],
    ['Urmărește lucrul', 'Echipele bifează lucrările, pun poze înainte, după și cu geolocație și semnalează problemele. Colegii din echipă găsesc campania în Mod Hală, la „Campaniile mele”.'],
    ['Predă arhiva clientului', '„Arhivă pentru client” adună pozele, numite după locație și fel, și un Excel cu toate informațiile și legături către ele. Arhiva rămâne în dosarul campaniei și se poate descărca.'],
  ], detalii: ['Butonul roșu din listă sau din fișă șterge campania în orice stadiu, cu pozele și linkurile ei. Descarcă întâi arhiva dacă ai nevoie de ele.', 'Linkurile au o dată până la care sunt valabile și se pot închide oricând. Accesul echipelor externe se oprește singur când închei campania.', 'Ca linkurile să se deschidă de pe internet, administratorul pornește „Acces din exterior”. Fără el, merg numai în rețeaua firmei.', 'Poți ascunde de client o poză sau o problemă, din fișa locației.', 'Dacă redeschizi și generezi din nou traseele, locațiile terminate rămân neatinse.', 'Distanțele se iau de pe drumurile din harta instalată, fără internet. Traficul din ziua respectivă nu este cunoscut; de aceea există rezerva de timp.', 'O locație cu program propriu, de exemplu un mall unde se lucrează numai noaptea, se planifică în intervalul ei.', 'Dacă o locație este acoperită de două echipe, merge cea mai apropiată. Poți alege tu alta.', 'Campania are dosar propriu pe server, cu pozele pe locații și un Excel care se actualizează singur.', 'După ce accepți traseele, locațiile și echipele nu se mai schimbă până apeși „Redeschide traseele”. Lucrările și plecările se pot schimba oricând.'] },
  { id: 'montaje', grup: 'Producție', nume: 'Montaje', href: '/montaje', rezumat: 'Programezi echipa, iar ea lucrează de pe telefon: lista de lucrări, poze, probleme și semnătura clientului.', pasi: [
    ['Programează montajul', 'Apeși „Montaj nou” pe Acasă, în Montaje sau în fișa comenzii. Alegi clientul, adresa, zilele și una sau mai multe lucrări. Când alegi un departament, oamenii lui intră singuri în echipă.'],
    ['Scrie ce e de făcut', 'Lucrările, sculele și materialele sunt liste separate și poți lipi o listă întreagă din Excel. Tot aici atașezi sau lipești poze de referință și simulări.'],
    ['Echipa pornește lucrul', 'Montajul apare în Mod Hală, la „Montajele mele”. De acolo pornește navigația, sună clientul și apasă „Am ajuns, începem”, care reține și locul sosirii.'],
    ['Poze și probleme', 'Cu „Fă poza” pui poze înainte, după sau cu geolocație, pe care se scriu adresa, coordonatele, data și ora. O problemă semnalată ajunge imediat la cine a programat montajul.'],
    ['Termină și semnează', 'Clientul semnează pe ecran, apoi echipa apasă „Montaj terminat”. Procesul-verbal se descarcă în PDF.'],
  ], detalii: ['Butonul roșu din listă sau din fișă șterge montajul, cu pozele și semnătura. Comanda legată rămâne.', 'Dacă pui pe o zi din calendar un montaj fără dată, ziua și oamenii departamentului se completează singure în el.', 'Cu „Măsurători” se creează și un releveu legat de montaj.', 'Montajul și releveul au dosar propriu pe server, cu pozele, schițele și informațiile lor. Un fișier șters din dosar nu revine.', 'Camera și poziția merg numai pe adresa https a aplicației.', 'Montajul apare în lista de comenzi, unde îl filtrezi după tipologie, și în calendar, dacă are dată.', 'Cartonașul din calendar își păstrează culoarea aleasă de tine și după ce montajul este terminat.', 'Cu dată și mașină, montajul intră în programul mașinii din Logistică.', 'Dacă muți montajul din „Modifică”, bifele, pozele și observațiile echipei rămân.', 'Cine nu are drept la Montaje vede doar montajele la care este în echipă.'] },
  { id: 'relevee', grup: 'Producție', nume: 'Relevee și ruletă', href: '/relevee', rezumat: 'Măsori la client, pui cotele direct pe fotografie și trimiți un raport curat.', pasi: [
    ['Pregătește vizita', 'Clientul, adresa, termenul și cine merge. Adresa se caută pe hartă, inclusiv fără internet.'],
    ['Fotografiază', 'Încadrează toată zona, cu loc în jur pentru cote.'],
    ['Mod ruletă', 'Tragi toate liniile, apoi măsori pe rând. Cu ruleta Bluetooth SOLA METEC, valoarea intră singură la litera aleasă.'],
    ['Suprafețe și observații', 'Din cel puțin două cote calculezi o suprafață. Poți adăuga săgeți cu explicații și un detaliu fotografiat de aproape.'],
    ['Exportă raportul', 'PDF cu fotografiile, cotele și legenda.'],
  ], detalii: ['Butonul roșu din listă sau din releveu îl șterge, cu fotografiile și cotele lui. Comanda mamă rămâne.', 'Pe Android și pe calculator, ruleta se conectează direct din Chrome.', 'Pe iPhone și iPad, Safari nu poate vorbi singur cu aparatele Bluetooth. „Conectează ruleta” îți arată programul ajutător gratuit de instalat.', 'Conexiunea Bluetooth cere adresa sigură, care începe cu https.', 'Închide aplicația SOLA înainte de conectare: ruleta ține o singură legătură.', 'Un punct pus greșit se corectează cu „Puncte”, fără să refaci cota.'] },
  { id: 'aprovizionare', grup: 'Materiale', nume: 'Aprovizionare', href: '/aprovizionare', zona: 'aprovizionare', rezumat: 'Ce trebuie cumpărat pentru fiecare comandă, de la necesar la furnizor.', pasi: [
    ['Alege ce urmărești', 'Culorile de flux filtrează lista: roșu oprit, galben în curs, verde terminat. „Doar modificări noi” arată ce s-a schimbat de la ultima ta verificare.'],
    ['Deschide necesarul', 'Materialele vin din estimare. Verifici formatul și cantitatea, completezi furnizorul și linkul.'],
    ['Cumpără împreună', '„Materiale comune” arată același material cerut de mai multe comenzi.'],
    ['Marchează ce ai comandat', 'Materialul trece la „Materiale comandate”, unde îl aștepți și îl recepționezi.'],
  ], detalii: ['Butonul de observații devine roșu când cineva a scris ceva.', 'Dacă doi colegi modifică același necesar, aplicația îți arată ambele variante înainte să salvezi.', 'Prețurile de aici intră în postcalculul comenzii.', 'Poți importa necesarul unei comenzi mai vechi.'] },
  { id: 'materiale', grup: 'Materiale', nume: 'Recepții și facturi', href: '/aprovizionare/materiale-comandate', zona: 'aprovizionare', rezumat: 'Marfa sosită intră în stoc, iar factura rămâne legată de materiale.', pasi: [
    ['Recepționează', '„Recepționează” confirmă tot ce a rămas. „Recepție parțială” înregistrează numai ce a venit.'],
    ['Atașează factura', 'Bifezi materialele de pe ea, chiar din comenzi diferite, și o fotografiezi sau alegi fișierul.'],
    ['Fă un retur', 'Din materialul recepționat, cu cantitate și motiv. Stocul scade, iar materialul reapare la „De recepționat”.'],
  ], detalii: ['O factură folosită deja se leagă din „Factură existentă”, fără să o încarci din nou.', '„Ignoră” ascunde materialul numai din lista ta.', 'Recepțiile sunt grupate pe zile.', 'Când sosesc toate materialele unei comenzi, producția este anunțată.'] },
  { id: 'magazie', grup: 'Materiale', nume: 'Magazie', href: '/magazie', zona: 'magazie', rezumat: 'Materialele firmei, cu formate, prețuri și stoc. De aici își iau prețurile toate estimările.', pasi: [
    ['Adaugă un material', 'Alegi unitatea de bază, de exemplu metrul pătrat, și prețul ei. Apoi scrii formatele în care cumperi.'],
    ['Lasă formatul să se calculeze', 'O placă de 3050 × 1560 mm înseamnă 4,758 mp, iar prețul ei rezultă singur. Poți trece și un preț propriu, de exemplu dintr-o ofertă.'],
    ['Mișcă stocul', '− scoate, eventual pentru o comandă, + adaugă. „Stoc și istoric” arată cine, când și pentru ce.'],
    ['Lipește etichete QR', 'Codul scanat cu telefonul deschide materialul, gata de scos sau de adăugat.'],
    ['Pune un prag', 'Când stocul scade sub el, persoanele alese primesc o alertă.'],
  ], detalii: ['Excel descarcă toată magazia. Schimbi prețurile acolo și o încarci înapoi.', 'Fizic este ce ai pe raft, Rezervat ce ai promis unor comenzi, Disponibil diferența.', 'La inventar scrii cât este în realitate, iar aplicația face corecția.', 'Fila Facturi ține documentele de recepție, iar Mișcări de stoc tot istoricul.', 'Dacă adresa aplicației se schimbă, etichetele se printează din nou.'] },
  { id: 'produse', grup: 'Materiale', nume: 'Produse standardizate', href: '/produse-standard', zona: 'produse_standard', rezumat: 'Catalogul soluțiilor gata calculate și biblioteca produselor primite de la clienți.', pasi: [
    ['Fă un produs', 'Descriere, poze, consumuri pentru o cantitate și adaos. Poți porni de la un articol deja estimat.'],
    ['Folosește-l', 'Din cerere sau din estimare, cu orice cantitate. Modificările de acolo nu schimbă catalogul.'],
    ['Trimite o ofertă rapidă', '„Ofertă PDF” face documentul direct din catalog.'],
    ['Măsoară produsul clientului', 'Brand, cote, greutate și poze. Data viitoare știi din prima ce distanță lași între polițe.'],
    ['Calculează spațiul pe poliță', 'Alegi câte bucăți încap pe lățime și adâncime; aplicația arată locul liber și greutatea.'],
  ], detalii: ['„O dată pe lot” se bifează la reglaj sau pregătire: nu se înmulțește cu bucățile.', 'Prima poză este coperta.', 'Un produs arhivat dispare din alegeri, dar rămâne în lucrările vechi.', 'Produsele de referință apar lângă calcule și nu intră în preț.'] },
  { id: 'logistica', grup: 'Livrare și rezultat', nume: 'Logistică', href: '/logistica', zona: 'livrari', rezumat: 'Livrările, mașinile și traseele, pe zi sau pe săptămână.', pasi: [
    ['Programează o livrare', 'Din fișa comenzii sau de aici, pentru tot sau pentru o parte din cantitate.'],
    ['Pune-o pe o mașină', 'Livrările fără mașină așteaptă sus. Le tragi pe mașină sau o alegi de pe rândul lor, apoi muți opririle în ordinea drumului.'],
    ['Verifică traseul', 'Harta arată opririle, distanța și durata estimată, fără trafic.'],
    ['Tipărește foaia de drum', 'Șoferul are opririle în ordine. Din lista mașinii poate porni navigația către fiecare adresă.'],
    ['Confirmă', 'Scrii cine a primit. Cantitatea livrată se scade din comandă, iar statusul se actualizează singur.'],
  ], detalii: ['Avizul primește următorul număr din serie. Un aviz anulat își păstrează numărul.', 'O oprire poate fi și ridicare de materiale sau alt drum, fără comandă.', '„Adrese păstrate” apar primele când scrii o adresă.', 'Dacă numărul casei lipsește de pe hartă, „Fixează locul exact” îl salvează.', 'O livrare efectuată o anulează numai producția, cu motiv.'] },
  { id: 'costuri', grup: 'Livrare și rezultat', nume: 'Consumuri și postcalcul', zona: 'costuri', rezumat: 'Cât a costat de fapt lucrarea față de cât ai estimat.', pasi: [
    ['Notează ce ridici', '„Ridică material” scoate din stoc pentru comandă. La final scrii cât ai folosit, returnat sau pierdut.'],
    ['Adaugă manopera', 'Ore, tarif și alte costuri. Operațiile din estimare pot fi punctul de pornire.'],
    ['Compară', 'Costul real, diferența și profitul apar sus, apoi pe categorii.'],
    ['Cere un postcalcul', '„Cer postcalcul” din fișă anunță directorul de producție. Comanda apare pe Acasă la cei care trebuie să o completeze.'],
  ], detalii: ['Cumpărăturile din Aprovizionare intră singure. Ce ai ridicat din magazie nu se adună a doua oară.', '„Încă în lucru sau nejustificat” arată material ridicat despre care nu s-a scris nimic.', 'Materialul returnat intră înapoi în stoc.'] },
  { id: 'sarcini', grup: 'Echipă', nume: 'Sarcinile mele', href: '/personal-tasks', rezumat: 'Lista ta de treburi, separată de comenzi, dar legată de ele când vrei.', pasi: [
    ['Adaugă repede', 'Tasta ` urmată de Q deschide un task nou din orice pagină.'],
    ['Grupează', 'Creezi tipologii și tragi taskurile între ele.'],
    ['Leagă-l de o comandă', 'Din task sau cu click dreapta pe comandă, „Sarcinile mele”.'],
  ], detalii: ['Taskul poate avea culoare, termen, progres, detalii și fișiere lipite cu Ctrl+V.', 'Se vede și pe Acasă, în „Taskurile mele”.', 'Lista se poate exporta în PDF.'] },
  { id: 'pontaj', grup: 'Echipă', nume: 'Pontaj', href: '/pontaj', zona: 'pontaj', rezumat: 'Sosirea și plecarea, de pe calculator sau de pe telefon.', pasi: [
    ['Pontează', 'Sosire la venire, Plecare la sfârșit. Așteaptă mesajul de confirmare.'],
    ['Explică o excepție', 'Montaj, lucru de acasă sau orice altă situație.'],
    ['Vezi rapoartele', 'Administratorul are orele, intrările și orele suplimentare, cu export.'],
  ], detalii: ['Locația se înregistrează numai dacă permiți accesul în browser.', 'Echipele și programul lor se fac din Administrare, Echipe și program.'] },
  { id: 'notificari', grup: 'Echipă', nume: 'Notificări', href: '/admin/notificari', rezumat: 'Fiecare află ce îl privește, unde îi este ușor și fără să fie deranjat noaptea.', pasi: [
    ['Citește-le din clopoțel', 'Apasă un mesaj ca să ajungi la lucrare.'],
    ['Pornește-le pe telefon', 'Deschide aplicația la adresa https, apasă clopoțelul, apoi „Activează”. Pe iPhone și iPad adaugi întâi aplicația pe ecranul principal.'],
    ['Alege regulile firmei', 'Administratorul pornește, oprește sau schimbă fiecare regulă: când, cui, cu sunet sau fără.'],
    ['Pune ore de liniște', 'Telefonul sună abia după ele. Regulile urgente trec oricând.'],
  ], detalii: ['Rezumatele zilnice adună ce ai de făcut într-un singur mesaj.', 'În aplicație merg și fără internet. Pe telefon și pe e-mail este nevoie de internet.', 'Cine face o schimbare nu este anunțat despre ea.'] },
  { id: 'delegari', grup: 'Echipă', nume: 'Delegări', href: '/delegari', rezumat: 'Cineva pleacă în concediu, iar deciziile lui trec temporar la un coleg.', pasi: [
    ['Alege rolul și colegul', 'Director de producție, Vânzări sau Aprovizionare.'],
    ['Alege perioada', 'Drepturile pornesc și se opresc singure.'],
  ], detalii: ['O delegare se poate revoca oricând.', 'În istoric rămâne numele celui care a luat decizia.'] },
  { id: 'calculator', grup: 'Echipă', nume: 'Contul și calculatorul tău', href: '/cont', rezumat: 'Parola, verificarea în doi pași și cele două completări pentru calculator.', pasi: [
    ['Protejează contul', 'Din Contul meu îți verifici e-mailul și pornești verificarea în doi pași, cu o aplicație gratuită de coduri. Dacă rămâi fără telefon, administratorul o poate opri.'],
    ['Instalează programul Explorer', 'Din Resurse downloadabile, o singură dată pe fiecare calculator cu Windows. Nu cere drepturi de administrator.'],
    ['Instalează extensia iBee', 'Preia în Craftelis comanda deschisă în iBee, cu articolele, prețurile și TVA-ul ei. Adresa serverului se schimbă din „Opțiuni”, cu click dreapta pe iconiță.'],
  ], detalii: ['Aplicația funcționează complet și fără ele.', 'Limba se schimbă din meniul contului.'] },
  { id: 'administrare', grup: 'Administrare', nume: 'Administrare', href: '/admin', zona: 'zona_admin', rezumat: 'Toate setările firmei, pe zone. Se fac o dată și se corectează rar.', pasi: [
    ['Utilizatori și acces', 'Conturi, roluri, agenți și drepturi. Cine are mai multe roluri primește cel mai larg drept.'],
    ['Departamente și producție', 'Departamentele, operatorii lor, serviciile cu tarife, workflow-urile, statusurile și ce se completează singur la o comandă nouă.'],
    ['Firma și aplicația', 'Datele de pe oferte, TVA, curs, module, funcții, aspect și textele e-mailurilor.'],
    ['Găzduire și stocare', 'Unde stau dosarele comenzilor, montajelor, releveelor și campaniilor, copiile și cum se intră din afara firmei.'],
    ['Instalare și copii', 'Copii de siguranță, restaurare, actualizare, harta și licența.'],
    ['Sănătatea aplicației', 'Conexiuni, erori recente și viteză, într-un singur loc.'],
  ], detalii: ['Un modul oprit dispare din meniu, dar își păstrează datele.', '„Inițializare” reia pașii de la prima pornire fără să piardă ceva.', 'Copiile datelor nu conțin fișierele din dosarele comenzilor. Pentru ele alegi un al doilea loc.', 'Fă o copie înainte de fiecare actualizare și verifică din când în când că se poate restaura.', 'Pe „Setări pe tip de utilizator” alegi ce își poate schimba singur fiecare rol.'] },
];

/** Caută în tot capitolul, fără diacritice și fără să țină cont de majuscule. */
export const simplu = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export function cautaGhid(text: string, capitole: readonly Capitol[] = CAPITOLE): Capitol[] {
  const cuvinte = simplu(text).split(/\s+/).filter(Boolean); if (!cuvinte.length) return [...capitole];
  return capitole.map(c => { const nume = simplu(c.nume), tot = simplu([c.nume, c.rezumat, ...c.pasi.flat(), ...c.detalii].join(' ')); return { c, scor: cuvinte.every(x => tot.includes(x)) ? 1 + cuvinte.filter(x => nume.includes(x)).length : 0 }; }).filter(x => x.scor).sort((a, b) => b.scor - a.scor).map(x => x.c);
}
/** Capitolul potrivit fiecărui ghid pas cu pas. */
export const CAPITOL_GHID: Record<string, string> = { home: 'acasa', requests: 'cereri', requestForm: 'cereri', request: 'cereri', estimate: 'estimare', offer: 'oferte', clients: 'clienti', products: 'produse', aiQuotes: 'ai', logistics: 'logistica', issues: 'probleme', tasks: 'sarcini', delegations: 'delegari', admin: 'administrare', calendar: 'calendar', orders: 'comenzi', orderSheet: 'fisa', procurement: 'aprovizionare', orderedMaterials: 'materiale', warehouse: 'magazie', operator: 'operator', hall: 'hala', hallProjects: 'hala', hallOrder: 'hala', hallClock: 'pontaj', montaje: 'montaje', campanii: 'campanii', surveys: 'relevee', surveyJob: 'relevee', surveyForm: 'relevee', surveyPhoto: 'relevee', surveyArchive: 'relevee' };
