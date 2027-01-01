import { TUTORIAL_VERSIONS, type TourDefinition } from './guidedTours';

/** Ghidurile paginilor care folosesc antetul comun. Pașii fără element pe ecran se sar singuri, deci același ghid merge pentru toate rolurile. */
type Lectie = readonly [id: string, selector: string, titlu: string, text: string, detalii?: readonly string[], sfat?: string];
const ghid = (id: keyof typeof TUTORIAL_VERSIONS, title: string, lectii: readonly Lectie[]): TourDefinition => ({ id, title, version: TUTORIAL_VERSIONS[id], steps: lectii.map(([pas, selector, titlu, description, points, tip]) => ({ id: pas, title: titlu, description, points, tip, selectors: selector.split(' || ') })) });

export const pageTours = {
  home: ghid('home', 'Ghidul paginii Acasă', [
    ['sus', '[data-tour="acasa-bara"]', 'Pornește ceva nou de aici', 'Butoanele deschid direct ce ai nevoie, fără să treci prin meniu. Vezi numai ce îți permite rolul.', ['Cerere nouă: un client vrea un preț. De aici începe fluxul normal.', 'Comandă nouă: lucrarea este deja hotărâtă și nu trece prin ofertă.', 'Releveu nou: cineva merge să măsoare la client.', 'Probleme și blocaje: numărul arată ce este încă deschis.']],
    ['liste', '[data-tour="acasa-widgeturi"]', 'Ce ai de făcut azi', 'Fiecare listă arată numai ce ține de tine și se actualizează singură când un coleg schimbă ceva.', ['Roșu: a trecut termenul.', 'Portocaliu: se așteaptă o decizie sau o informație.', 'Apasă rândul ca să ajungi direct la lucrare.', '„Vezi toate” deschide pagina cu lista completă.']],
    ['muta', '[data-tour="acasa-widgeturi"] [aria-label^="Mută: "]', 'Mută widgetul unde vrei', 'Trage-l de titlu. Celelalte se așază singure în jurul lui, iar ordinea se salvează pentru contul tău.'],
    ['optiuni', '[data-tour="acasa-widgeturi"] [aria-label^="Opțiuni: "]', 'Fiecare widget are opțiuni', 'Alegi titlul, câte rânduri arată, perioada și dacă numeri toată firma sau numai lucrările tale.', ['La livrări și la lucrări alegi cu câte zile înainte să apară.']],
    ['personalizeaza', '[data-tour="pagina-actiuni"]', 'Alege ce vezi pe Acasă', '„Personalizează” pornește și oprește widgeturi, „Revino la implicit” reface aranjarea rolului. „Setări” apare dacă administratorul ți-a dat voie să schimbi aspectul, meniul sau alte liste.', [], 'Fluxul complet al aplicației este explicat în Ghidul aplicației, din meniul contului.'],
  ]),
  requests: ghid('requests', 'Ghidul cererilor', [
    ['flux', 'main h1', 'De aici începe fiecare lucrare', 'O cerere adună ce vrea clientul, întrebările, calculele și ofertele. La acceptare devine comandă, fără să rescrii nimic.', ['Vânzările scriu cererea și aleg cine răspunde.', 'Departamentele o preiau și calculează.', 'Vânzările fac oferta și notează răspunsul.', 'Cererea acceptată devine comandă fermă.']],
    ['nou', '[data-tour="pagina-actiuni"]', 'O cerere nouă', 'Deschide formularul. Numărul se rezervă pentru tine cât este deschis, ca doi agenți să nu primească același număr.'],
    ['liste', '[aria-label="Liste de cereri"]', 'Liste după ce ai de făcut', 'Cifra arată câte cereri sunt în fiecare. Listele depind de rol.', ['De preluat: nimeni din departamentul tău nu lucrează încă la ele.', 'Preluate de mine: cele la care ai început.', 'Așteaptă agentul: lipsește o informație sau costurile sunt gata.', 'De reamintit clientului: a venit ziua în care ai promis că suni.']],
    ['cauta', '[aria-label="Filtrează după status"]', 'Filtrează sau caută', 'Statusul restrânge lista. Căutarea merge în toate cererile, inclusiv în cele încheiate, după număr, client, titlu sau tipologie.'],
    ['rand', 'main ul.divide-y > li', 'Citește un rând', 'Vezi clientul, agentul, termenul și unde a ajuns fiecare departament.', ['Punct gri: nepreluat. Albastru: în lucru. Portocaliu: a pus o întrebare. Verde: a terminat.', 'Termenul devine portocaliu cu trei zile înainte și roșu după ce trece.', 'Butonul „Preia” apare când cererea este liberă pentru departamentul tău.']],
  ]),
  requestForm: ghid('requestForm', 'Ghidul cererii noi', [
    ['client', '[data-tour="cerere-client"]', 'Clientul și lucrarea', 'Caută clientul sau scrie unul nou: se adaugă singur în lista de clienți. Dă lucrării un nume după care o recunoașteți toți.', ['Tipologia spune ce fel de lucrare este. Poți alege mai multe.', 'Persoana de contact este cea care răspunde la întrebări, nu neapărat cea care plătește.']],
    ['catalog', '[data-tour="cerere-catalog"]', 'Ai mai făcut așa ceva?', 'Un produs din catalog intră în cerere gata calculat, cu cantitatea dorită. Îl poți schimba apoi numai pentru lucrarea asta.'],
    ['referinte', '[data-tour="cerere-referinte"]', 'Pentru ce produs construiești', 'Dacă faci un display, un raft sau o ambalare, alege produsul clientului. Cotele și pozele lui apar lângă calcule.'],
    ['detalii', '[data-tour="cerere-detalii"]', 'Ce cere clientul', 'Scrie tot ce îi trebuie celui care calculează. Fiecare lucru lipsă înseamnă o întrebare și timp pierdut.', ['Dimensiuni, cantitate, materiale și finisaje.', 'Unde se montează și cine montează.', 'Poze și fișiere: le alegi, le tragi sau le lipești cu Ctrl+V.', 'Titlul exact al e-mailului, ca să găsiți conversația.']],
    ['termen', '[data-tour="cerere-termen"]', 'Când îl vrea clientul', 'Este dorința clientului, nu o programare. După comandă, directorul de producție acceptă data sau propune alta.', ['Fix: nu se poate muta. Flexibil: se poate discuta.', 'Cât mai repede: comanda pornește cu prioritate urgentă.']],
    ['pret', '[data-tour="cerere-pret"]', 'De unde vine prețul', 'Alegerea hotărăște cine primește cererea.', ['Calculez eu: treci direct la ofertă.', 'Din istoric: pornești de la o lucrare asemănătoare.', 'Cer prețuri departamentelor: bifezi cine răspunde și fiecare este anunțat.']],
    ['colegi', '[data-tour="cerere-colegi"]', 'Cine te poate înlocui', 'Colegii aleși pot răspunde la întrebări, pot face oferta și pot transforma cererea în comandă.'],
    ['trimite', 'main form button[type="submit"]', 'Lansează cererea', 'Departamentele alese sunt anunțate pe loc, iar cererea apare și în lista de comenzi.'],
  ]),
  request: ghid('request', 'Ghidul cererii', [
    ['antet', 'main h1', 'Unde se află cererea', 'Sub titlu vezi numărul, clientul și statusul. Butonul din dreapta este mereu pasul următor: pregătește oferta, deschide oferta sau transformă în comandă.'],
    ['pas', '[data-tour="cerere-pas"]', 'Pasul următor', 'Mesajul îți spune ce se așteaptă acum și de la cine.'],
    ['zone', '[aria-label="Zonele cererii"]', 'Cererea și calculele ei', '„Cererea” ține discuția. „Estimare și materiale” ține consumurile, prețurile și necesarul. La acceptare, amândouă merg mai departe cu comanda.'],
    ['cere', '[data-tour="cerere-continut"]', 'Ce a cerut clientul', 'Detaliile, tipologia și fișierele. Imagini poate adăuga oricine lucrează la cerere; de șters, numai agentul sau directorul de producție.'],
    ['departamente', '[data-tour="cerere-departament"]', 'Fiecare departament, pe rândul lui', 'Departamentele lucrează în paralel, fără să se aștepte.', ['„Preia cererea” arată tuturor că lucrezi la ea.', '„Întreabă agentul” oprește numai partea ta, nu și pe a celorlalți.', '„Renunț la preluare” o lasă liberă pentru un coleg.', 'Agentul răspunde chiar aici, sub întrebare.']],
    ['discutie', '[data-tour="cerere-discutie"]', 'Discuția despre cerere', 'Pentru ce îi privește pe toți. Mesajele rămân la cerere și sunt anunțate celor implicați.'],
    ['status', '[data-tour="cerere-status"]', 'Statusul îl schimbă cine a terminat', 'Preluarea și întrebările îl mută singure. Restul se alege de aici.', ['Așteaptă prețuri: aprovizionarea trebuie să completeze costuri.', 'Necesar feedback: scrii ce informație lipsește, iar agentul este anunțat.', 'Cerere completată: calculele sunt gata, urmează oferta.', 'Ofertă trimisă: se pune când marchezi oferta trimisă.']],
    ['oferte', '[data-tour="cerere-oferte"]', 'Ofertele și reviziile', 'Toate variantele trimise rămân aici, cu valoarea și răspunsul clientului.'],
    ['reamintire', '[data-tour="cerere-reamintire"]', 'Când suni clientul', 'În ziua aleasă, cererea apare pe Acasă și în lista „De reamintit clientului”.'],
    ['istoric', '[data-tour="istoric"]', 'Cine a făcut ce', 'Fiecare preluare, întrebare, ofertă și schimbare de status, cu ora ei.'],
    ['final', '[data-tour="cerere-final"]', 'Urgențe și închidere', '„Comandă fermă fără ofertă” pornește lucrarea imediat, fără preț. „Închide cererea” cere un motiv și o păstrează în istoric; o poți redeschide.'],
  ]),
  estimate: ghid('estimate', 'Ghidul estimării', [
    ['zone', '[data-tour="estimare-zone"]', 'Trei vederi ale aceluiași calcul', '„Consumuri” este locul în care lucrezi. „Prețuri și ofertă” adună costurile tuturor articolelor. „Aprovizionare” arată ce trebuie cumpărat.'],
    ['articole', '[aria-label="Articolele estimării"]', 'Câte o filă pentru fiecare articol', 'Un articol este un produs din ofertă: o casetă, un set de litere, o colantare.', ['Cerut: câte bucăți vrea clientul.', 'Calcul: pentru câte bucăți scrii consumurile mai jos. Costul pe bucată rezultă din această cantitate.', '„Din catalog” aduce un produs gata calculat.']],
    ['versiuni', '[data-tour="estimare-versiuni"]', 'Compară variante', 'Fă o versiune cu alt material sau alt procedeu fără să o pierzi pe prima. Steaua arată versiunea care intră în ofertă.', ['Cursul euro se poate actualiza și rămâne scris pe estimare.', '„Salvează ca produs” duce articolul în catalog, cu tot cu consumuri.']],
    ['descriere', '[data-tour="estimare-descriere"]', 'Descriere și imagine', 'Descrierea tehnică și imaginea apar și în oferta PDF, deci scrie-le pentru client.'],
    ['excel', '[data-tour="estimare-excel"]', 'Lucrezi mai repede în Excel?', 'Descarci modelul gol sau tabelul completat, îl modifici și îl încarci înapoi.'],
    ['materiale', '[data-tour="estimare-tabele"]', 'Materiale, procese și ambalare', 'Costul se adună pe măsură ce scrii.', ['Materialul se alege din Magazie, iar formatul îi aduce prețul.', 'Procesele vin cu unitatea și tariful din Configurare servicii.', 'Enter adaugă un rând nou.', 'Dacă materialul nu există în Magazie, îl adaugi din butonul de pe rând.', 'Lanțul de lângă rând păstrează linkuri de cumpărare.']],
    ['salvare', '[data-tour="estimare-salvare"]', 'Salvarea', 'Modificările se salvează și singure când treci la alt articol. Verifică mesajul dacă un coleg lucrează în același timp.'],
  ]),
  offer: ghid('offer', 'Ghidul ofertei', [
    ['actiuni', '[data-tour="pagina-actiuni"]', 'De la ciornă la răspunsul clientului', 'Butoanele se schimbă după stadiul ofertei.', ['Ciornă: salvezi, tipărești sau faci PDF, apoi „Marchează trimisă”.', 'Trimisă: notezi Acceptată, Acceptată parțial sau Refuzată.', 'Pentru alt preț, „Revizie nouă” păstrează oferta veche și îi face o copie.']],
    ['articole', '[data-tour="oferta-articole"]', 'Articole, cost și preț', 'Costul vine din estimare și îl vede numai firma. Prețul îl hotărăști tu.', ['Adaosul procentual calculează toate prețurile din cost; apoi corectezi ce vrei.', 'Descrierea este pentru client: ce primește, din ce, cu ce finisaj.', 'Bifa BT cere acordul clientului pe machetă, după comandă.']],
    ['conditii', '[data-tour="oferta-conditii"]', 'Condițiile', 'Termen de execuție, plată, garanție și montaj. Textul standard al firmei apare singur și se poate schimba aici.'],
    ['total', '[data-tour="oferta-total"]', 'Totalul și marja', 'Marja se vede numai aici, nu și pe documentul clientului. Devine roșie dacă vinzi sub cost.'],
    ['setari', '[data-tour="oferta-setari"]', 'Moneda, cursul și valabilitatea', 'Cursul rămâne fixat pe ofertă. Când schimbi moneda, prețurile se convertesc cu el.'],
  ]),
  clients: ghid('clients', 'Ghidul clienților', [
    ['cauta', 'input[aria-label="Caută clienți"]', 'Găsește clientul', 'După nume, CUI, persoană de contact sau agent.'],
    ['adauga', '[data-tour="clienti-adauga"]', 'Adaugă un client', 'Poți face asta și din cerere, scriind un nume nou. Aici completezi restul datelor.', ['CUI, adresa și Registrul Comerțului ajung pe oferte și avize.', 'Agentul ales îl vede în „Clienții mei”, pe Acasă.', 'Câmpurile suplimentare țin prețurile negociate, de exemplu „Preț Banner: 10 EUR/mp”.']],
    ['fisa', '[data-tour="clienti-lista"] > *', 'Fișa clientului', 'Apasă cartonașul ca să vezi sau să modifici datele.'],
  ]),
  products: ghid('products', 'Ghidul produselor standardizate', [
    ['ce', 'main h1', 'Calculezi o dată, vinzi de multe ori', 'Catalogul ține soluțiile gata calculate. Biblioteca ține produsele primite de la clienți, ca referință.'],
    ['nou', '[data-tour="pagina-actiuni"]', 'Adaugă sau ofertează', '„Produs nou” pornește unul gol. „Ofertă PDF rapidă” face un document din câteva produse, fără cerere.', ['Cel mai simplu este să pornești de la un articol deja estimat, cu „Salvează ca produs”.']],
    ['zone', '[aria-label="Zonele catalogului"]', 'Catalogul și produsele clienților', 'Produsele clientului nu au preț: au cote, greutate și poze.', ['„Spațiu pe poliță” calculează câte bucăți încap și ce loc rămâne.', 'La o cerere le alegi din „Produse de referință”.']],
    ['card', 'main a[href^="/produse-standard/"]', 'Un produs', 'Vezi prețul pe bucată și cantitatea pentru care este calculat. Din fișa lui pornești o cerere sau o ofertă PDF.'],
  ]),
  aiQuotes: ghid('aiQuotes', 'Ghidul cotațiilor AI', [
    ['ce', 'main h1', 'Un ajutor la calcul, nu un înlocuitor', 'Asistentul citește cererea și fișierele, apoi propune materiale, procese și încadrări. Nimic nu intră în estimare fără aprobarea ta.'],
    ['nou', '[data-tour="pagina-actiuni"]', 'Pornește o cotație', 'Se deschide o cerere nouă cu asistentul gata pregătit. La o cerere existentă îl găsești în Estimare și materiale.', ['Scrie dimensiuni, cantități și materiale.', 'Alege ce fișiere poate citi.', 'Vezi costul estimat înainte să trimiți.', 'Bifezi rândurile bune și le adaugi în estimare.']],
    ['lucrari', '[data-tour="ai-lucrari"]', 'Lucrările cu asistentul', 'Revii la orice propunere, chiar dacă nu ai aplicat-o.'],
    ['reguli', '[data-tour="ai-reguli"]', 'Regulile firmei', 'Pierderi la tăiere, adaosuri, materiale preferate. Regulile scrise clar dau propuneri mai bune.', [], 'Verifică întotdeauna cotele înainte de tăiere.'],
    ['cost', '[data-tour="ai-cost"]', 'Cât ai consumat', 'Costul lunii și limita pusă de administrator. Când limita se atinge, asistentul se oprește până luna următoare.'],
  ]),
  montaje: ghid('montaje', 'Ghidul montajelor', [
    ['nou', '[data-tour="pagina-actiuni"]', 'Programează un montaj', '„Montaj nou” se găsește aici, pe Acasă și în fișa comenzii. Dacă îl legi de o comandă, clientul, adresa și lista de lucrări vin de acolo.'],
    ['filtre', '[data-tour="montaje-filtre"]', 'Ce montaje vezi', '„Ale mele” arată montajele la care ești în echipă. Căutarea găsește și montajele vechi.'],
    ['lista', '[data-tour="montaje-lista"]', 'Ordinea de lucru', 'Întâi cele în lucru și cele întârziate, apoi azi și ce urmează. Problemele deschise se văd pe cartonaș.'],
    ['lucrarea', '[data-tour="montaj-lucrarea"]', 'Clientul și comanda', 'Alege comanda, dacă există. Montajul apare apoi și în fișa ei.'],
    ['unde', '[data-tour="montaj-unde"]', 'Locul', 'Adresa se vede pe hartă. Apasă pe hartă ca să pui punctul exact; echipa pornește navigația de aici.'],
    ['echipa', '[data-tour="montaj-echipa"]', 'Când și cu cine', 'Echipa primește notificare. Cu dată și mașină, montajul intră în calendar și în programul mașinii din Logistică.'],
    ['lucru', '[data-tour="montaj-lucru"]', 'La fața locului', 'Apasă la începutul lucrului și la sfârșit. Înainte de „Montaj terminat” vezi ce a rămas nebifat, nepozat sau nesemnat.'],
    ['lucrari', '[data-tour="montaj-lucrari"]', 'Ce e de făcut', 'O listă copiată din Excel se împarte singură pe rânduri. Echipa bifează fiecare rând, iar biroul vede imediat.'],
    ['scule', '[data-tour="montaj-scule"]', 'Scule și echipamente', 'Se bifează la încărcarea mașinii.'],
    ['poze', '[data-tour="montaj-poze"]', 'Poze și probleme', 'Pozele se pun separat, înainte și după lucrare. O problemă ajunge la cine a programat montajul și în „Probleme și blocaje”.'],
    ['semnatura', '[data-tour="montaj-semnatura"]', 'Semnătura clientului', 'Clientul semnează pe ecran. Semnătura, lucrările și pozele intră în procesul-verbal PDF.'],
  ]),
  logistics: ghid('logistics', 'Ghidul logisticii', [
    ['vederi', 'main [role="tablist"]', 'Ziua, săptămâna sau livrările', 'Ziua arată mașinile și opririle. „De livrat” arată ce mai are de plecat, iar „Livrate” istoricul.', ['„Mașini și adrese” ține flota și locurile folosite des.']],
    ['zi', 'main [aria-label="Alege ziua"]', 'Alege ziua', 'Săgețile trec la ziua sau săptămâna alăturată.'],
    ['fara', '[aria-label="Fără mașină"]', 'Livrări fără mașină', 'Trage livrarea pe o mașină sau alege mașina de pe rândul ei. Până atunci rămân aici, ca să nu fie uitate.'],
    ['masina', '[data-tour="logistica-masina"]', 'Programul mașinii', 'Opririle în ordinea drumului.', ['Muți o oprire mai sus sau mai jos.', '„Oprire” adaugă și un drum fără comandă, de exemplu ridicarea materialelor.', 'Harta arată traseul, distanța și durata estimată, fără trafic.', '„Foaie de drum” este PDF-ul pentru șofer.']],
    ['confirma', 'main', 'Ce urmează după livrare', 'La „Confirmă livrarea” scrii cine a primit. Cantitatea se scade din comandă, iar statusul ei devine singur „Livrată parțial” sau „Livrată”.', ['Avizul se emite din livrare și primește numărul din serie.']],
  ]),
  issues: ghid('issues', 'Ghidul problemelor', [
    ['ce', 'main h1', 'Un blocaj, de la semnalare la rezolvare', 'Problemele vin din Operator, Hală, calendar sau fișa comenzii. Colorează lucrarea până sunt rezolvate.'],
    ['filtre', '[data-tour="probleme-filtre"]', 'Active, rezolvate sau ale tale', '„Ale mele” sunt cele pe care le-ai preluat sau semnalat.'],
    ['lista', '[data-tour="probleme-lista"]', 'Deschide problema', 'Apasă un rând pentru detalii, poze și discuție.', ['A o deschide înseamnă că ai văzut-o.', 'A o prelua înseamnă că te ocupi de ea.', 'A o rezolva o închide pentru toți.']],
  ]),
  tasks: ghid('tasks', 'Ghidul sarcinilor mele', [
    ['ce', 'main h1', 'Lista ta de treburi', 'Numai tu o vezi. Este separată de comenzi, dar un task se poate lega de una.', ['` urmat de Q: task nou din orice pagină.', '` urmat de W: vedere rapidă.', 'Click dreapta pe o comandă, „Sarcinile mele”: o adaugă aici.']],
    ['culori', '[data-tour="sarcini-culori"]', 'Filtrează după culoare', 'Alegi ce înseamnă fiecare culoare pentru tine: urgent, de sunat, de cumpărat.'],
    ['nou', '[data-tour="sarcini-nou"]', 'Un task nou', 'Se face din scurtătură, din orice pagină. Îi dai titlu, culoare, termen și detalii. Capturile se lipesc cu Ctrl+V.', ['Taskurile cu termen apar și pe Acasă, în „Taskurile mele”.', 'Dacă vine dintr-o comandă, păstrează legătura către ea.']],
    ['lista', '[data-tour="sarcini-lista"]', 'Grupate cum vrei', 'Creezi tipologii și tragi taskurile dintr-una în alta. Grupurile se pot restrânge.'],
    ['pdf', 'main button[title="Export PDF"]', 'Lista pe hârtie', 'Exportul păstrează filtrul de culoare și tipologia alese.'],
  ]),
  delegations: ghid('delegations', 'Ghidul delegărilor', [
    ['nou', '[data-tour="delegare-noua"]', 'Cine decide cât lipsești', 'Alegi rolul, colegul și perioada. Drepturile pornesc și se opresc singure, deci nu trebuie să dai parola nimănui.', ['Merge pentru Director de producție, Vânzări și Aprovizionare.', 'O poți pregăti din timp pentru concediu.']],
    ['lista', '[data-tour="delegari-lista"]', 'Delegările', 'Vezi ce este programat, activ sau încheiat. „Revocă” oprește una imediat.'],
  ]),
  admin: ghid('admin', 'Ghidul administrării', [
    ['ce', 'main h1', 'Setările firmei, pe zone', 'Se fac o dată, de sus în jos, apoi se corectează rar.', ['1. Datele firmei și modulele folosite.', '2. Departamentele și serviciile cu tarife.', '3. Conturile, agenții și drepturile fiecărui rol.', '4. Notificările.', '5. Locul dosarelor și copiile de siguranță.']],
    ['zona', 'main section', 'O zonă', 'Fiecare cartonaș duce la o pagină. Paginile din aceeași zonă au file între ele.'],
    ['cauta', 'main input', 'Caută o setare', 'Scrie ce vrei să schimbi, de exemplu „TVA” sau „parolă”.', [], 'Înainte de o actualizare, fă o copie din Instalare și copii.'],
  ]),
} satisfies Record<string, TourDefinition>;
export type GhidPaginaId = keyof typeof pageTours;
