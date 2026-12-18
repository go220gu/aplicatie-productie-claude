# Workflow vizual pentru lucrări

Editorul înlocuiește butonul „Etape” cu **Workflow**. Poți desena ramuri paralele, operații repetate pe același utilaj și puncte de reunire. De exemplu: CNC → Tâmplărie și Epson → Laminator → Zund; Branding are intrări atât din Tâmplărie, cât și din Zund.

## Utilizare

### Statusul comenzii la introducerea în calendar

După plasarea reușită în calendar (inclusiv sertarul de așteptare, auto-popularea, mutările/clonările și planificarea pe utilaje), statusul comenzii este trecut în **În producție**, folosind definiția din `workflow_statuses`, nu un slug presupus. Pentru **Livrată** și **On hold** apare confirmarea cu numărul/titlul comenzii și statusul actual. **Nu** păstrează statusul, fără să anuleze plasarea. Dacă statusul este deja cel de producție, nu se rescrie. Statusul este recitit înainte de actualizare; dacă se schimbă între citiri, decizia se reevaluează. Dacă actualizarea statusului eșuează, calendarul rămâne salvat și se afișează un avertisment. Marcarea explicită ca livrat/terminat din calendar își păstrează acțiunea existentă.

### Utilajele comenzii și workflow-ul

La salvarea comenzii, utilajele definite în câmpul **Utilaje** se sincronizează cu workflow-ul. Un utilaj adăugat în câmp apare ca etapă neprogramată, fără conexiuni automate, dacă nu există deja. Etapele existente își păstrează identitatea, instrucțiunile și legăturile. La salvarea workflow-ului, utilajele reale sunt scrise în câmpul comenzii, fără duplicate; mai multe etape pe același utilaj înseamnă un singur tag. DUMMY, imaginile și zonele nu devin taguri de utilaje. Lucrările fără comandă primesc această asociere când sunt legate ulterior de o comandă.

Eliminarea unui tag scoate etapele neprogramate corespunzătoare și legăturile către ele. Etapele cu programări, progres manual sau poziții blocate sunt păstrate; tagurile lor sunt readăugate și formularul afișează un avertisment. Nu se șterg programări și nu se rescrie progresul operatorilor. Eliminarea ultimei etape neprogramate a unui utilaj din workflow elimină tagul lui la salvare. Pentru datele vechi fără reper de sincronizare, prima asociere păstrează schema existentă și stabilește baza comună; formularul transmite și lista anterioară pentru a identifica eliminările explicite.

Salvarea formularului aplică modificările de taguri față de lista inițială peste lista curentă de pe server, pentru a păstra utilajele adăugate între timp din workflow. Sincronizarea structurală folosește batch-ul și garda de revizie existente; modificarea tagurilor din workflow este atomică împreună cu salvarea schemei. Salvarea formularului și sincronizarea ulterioară sunt operații distincte: la eșec, comanda salvată rămâne și apare un avertisment pentru reîncercare. Funcția urmează activarea **Workflow vizual și dependențe**. Nu sunt necesare colecții, câmpuri sau variabile Vercel noi pentru această sincronizare.

Biblioteca de utilaje din editor este așezată pe două rânduri; la un număr mare de utilaje poate fi derulată orizontal. Fiecare cartonaș are **Afișează în calendar** și **Necesită programare**. Pentru utilaje reale ambele sunt implicit bifate, inclusiv pe workflow-urile vechi care nu au aceste câmpuri. Pentru DUMMY ambele sunt implicit debifate, păstrând vizibilitatea aleasă anterior.

**Afișează în calendar** controlează indicatorul de pe comanda din calendar, fără să ascundă cartonașul din editor sau să șteargă o programare. **Necesită programare** controlează planificarea unei operații noi, contorul și verificarea dependențelor: utilajele debifate rămân etape vizuale transparente pentru dependențe, iar strămoșii lor reali sunt verificați în continuare. Cele vizibile și neprogramate afișează „Fără programare”, fără avertizarea „Neprogramat”. Debifarea nu șterge programările și nu resetează progresul existent. Pentru DUMMY, această bifă este numai un marcaj „de urmărit”; nu cere un utilaj, nu creează o programare și nu blochează pornirea etapelor reale. Bifele se salvează cu schema și se copiază în șabloane și clone.

În calendar, **Compact ON/OFF** comută între etichete de utilaje mai înguste (implicit 132 px) și dimensiunile standard. Culorile, numele complet la hover, alertele, hoverul de deschidere și țintele de drag & drop sunt păstrate. În ambele moduri poți redimensiona fiecare etichetă; lățimile sunt memorate separat, local pentru utilizator. Modul compact pornește activ și poate fi dezactivat din aceeași bară. Pe ecrane înguste etichetele pot ocupa rânduri suplimentare, pentru a păstra zonele de drop utilizabile.

1. Deschide meniul contextual al unei comenzi și apasă **Workflow**, inclusiv înainte să existe operații programate. Butonul apare și în fereastra/calendarul utilajului și în editorul de progres. Lucrările fără comandă au același editor.
2. Trage utilajele din biblioteca de sus în spațiul de lucru sau apasă **+**. Biblioteca folosește utilajele definite în administrare. Poți adăuga același utilaj de mai multe ori și redenumi fiecare operație.
3. Apasă punctul din dreapta operației anterioare, apoi punctul din stânga operației următoare. Alternativ: selectează operația anterioară și ține **Shift** când apeși operația următoare. Repetă pentru fiecare intrare a unei operații care așteaptă mai multe ramuri.
4. Selectează o operație pentru a-i modifica denumirea și instrucțiunile pentru operator. **Aranjează** aliniază schema pe niveluri; zoomul și derularea ajută la scheme mari.
5. Apasă **Salvează**. Desenarea și salvarea schemei nu modifică programările existente.
6. Pentru o operație nouă, selecteaz-o, alege intervalul și apasă **Planifică pe utilaj**, după salvarea schemei. Operația apare în calendarul utilajului și în modul operator.

Operațiile existente sunt preluate cu programarea, progresul și starea lor reală. Perioada lor se modifică în continuare din calendar. Pentru a șterge din schemă o operație deja programată, scoate-o mai întâi din calendar. O operație dispărută este marcată „De verificat”; legăturile rămase pot fi eliminate explicit.

**Programare prin drag & drop din calendar:** dacă lucrarea are un workflow salvat și utilajul apare o singură dată, este folosit cartonașul existent. O etapă neprogramată este planificată direct, cu același identificator, instrucțiuni, poziție, grup, blocare și legături. Dacă este deja programată, se mută programarea existentă, păstrând progresul și durata. Poziția în lista de execuție este transmisă la planificare. Nu se mai creează simultan un plan clasic separat pentru aceeași etapă. Dacă utilajul lipsește, asignarea obișnuită îl introduce în workflow la citire.

Dacă același utilaj apare în mai multe etape, drop-ul comenzii întregi afișează un mesaj care cere alegerea etapei din Workflow pentru programare sau mutarea operației concrete din calendarul utilajului. Nu se alege arbitrar o etapă și nu se adaugă încă una. Operațiile explicite/clonate și mutările lor individuale rămân distincte. Pentru o etapă cu „Necesită programare” debifat, bifează opțiunea înainte de planificare.

Și programările clasice create anterior în calendar sunt asociate la citire unui cartonaș neprogramat al aceluiași utilaj, dacă există un singur candidat. Cartonașul își păstrează identitatea și traseul; progresul și datele sunt citite din programarea reală. Asocierea este păstrată la următoarea salvare a workflow-ului, fără a rescrie progresul. Etapele multiple sau duplicatele deja salvate nu sunt șterse automat, pentru a proteja operațiile repetate intenționat.

### Taste

| Comandă | Acțiune |
| --- | --- |
| Shift + click pe următoarea operație | Leagă selecția de operația apăsată |
| E | Începe conectarea din operația selectată |
| Delete / Backspace | Șterge legătura selectată sau operația care poate fi eliminată |
| Ctrl+S | Salvează schema |
| Ctrl + tragere / Ctrl+D | Clonează operația (Cmd pe Mac) |
| Rotița mouse-ului, deasupra schemei | Zoom în jurul cursorului (40–200%) |
| Butonul din mijloc + tragere | Deplasează vederea (pan), fără să miște operațiile |
| G / butonul Snap | Activează sau dezactivează alinierea la o grilă invizibilă de 20 px |
| Esc | Anulează selecția/conectarea; apoi închide editorul |

Tastele de editare a schemei nu se aplică în câmpurile de text. La închidere sau reîncărcare se confirmă renunțarea la modificări nesalvate. Un eșec de salvare păstrează draftul în fereastră. Dacă alt coleg modifică structura, se cere reîncărcarea înainte de salvare.

Zoomul din rotiță se aplică numai deasupra spațiului de lucru; lista de șabloane și câmpurile laterale se derulează normal. Snap se aplică la adăugarea și mutarea cartonașelor, fără să mute automat operațiile existente când este activat. Pozițiile modificate se păstrează prin salvarea obișnuită a workflow-ului; navigarea nu schimbă programările sau progresul.

Butonul **Clonează** pentru operația selectată, **Ctrl+D** sau **Ctrl + tragere** creează o operație independentă în draft, cu același utilaj, denumire și instrucțiuni. Nu se copiază programarea, progresul sau legăturile; originalul rămâne intact. La tragere copia apare după o deplasare minimă, astfel încât Ctrl + click simplu nu creează accidental operații. Snap se aplică și copiei; anularea gestului elimină copia temporară. După clonare poți edita și lega operația nouă, apoi salvezi schema și o programezi explicit. Limita rămâne de 40 de operații.

## Export PDF

### Imagini lipite din clipboard

Copiază captura, apasă pe fundalul workspace-ului și folosește **Ctrl+V**. Lipirea în câmpurile de text păstrează comportamentul obișnuit al câmpului. Imaginea este optimizată la maximum 1600 px pe latura mare și 1 MB, apoi încărcată în PocketBase. Există maximum 8 imagini și 20 de zone/imagini în total per workflow. Imaginile foarte mari din clipboard sunt refuzate înainte de procesare (peste 20 MB).

Imaginea apare singură, fără chenar, fundal adăugat sau titlu vizibil. Trage direct suprafața imaginii pentru mutare; când este selectată, apare în colțul din dreapta jos mânerul pentru redimensionare. Conținutul își păstrează proporțiile. Poți selecta, grupa, bloca sau scoate imaginea din desen. Poziția și dimensiunea se păstrează prin **Salvează**. Fișierul se încarcă la lipire, dar plasarea lui nu salvează automat workflow-ul. Scoaterea imaginii sau renunțarea la draft nu șterg fișierul din stocare, deoarece acesta poate fi reutilizat în alte lucrări ori șabloane. Șabloanele copiază poziția și dimensiunea independent și reutilizează fișierul imuabil. Și PDF-ul include doar imaginea, fără chenar ori titlu suplimentar.

Fișierele sunt private, în colecția **workflow_images**, și se încarcă prin API-ul autentificat al aplicației. Colecția are toate regulile API blocate și câmpul imagine protejat. Dreptul de citire al workflow-ului sau folosirea unui șablon comun autorizează accesul; tokenurile tehnice PocketBase nu sunt trimise browserului. Nu pune reguli publice pe această colecție.

**Instalare necesară înainte de prima lipire:**

1. În PocketBase: Settings → Import collections, selectează `pocketbase/workflow-images/collection.json`.
2. Alege **Merge with the existing collections**. Previzualizarea trebuie să arate doar adăugarea colecției `workflow_images`, fără ștergeri sau modificări ale celorlalte colecții. Dacă apar ștergeri, oprește importul și activează Merge.
3. Confirmă importul, apoi reîncearcă lipirea. Nu sunt necesare variabile Vercel noi.

Dacă preferi creare manuală: colecție Base `workflow_images`; `root` Text obligatoriu, max. 40; `actor` Text obligatoriu, max. 15; `image` File obligatoriu, max. 1 fișier, 1 MB, MIME `image/png` și `image/jpeg`, **Protected** activat. Toate cele cinci API Rules rămân Locked (null).

PDF-ul include pixelii imaginilor la pozițiile din schemă. Dacă o imagine încă nu s-a încărcat sau este indisponibilă, exportul cere remedierea/reîncercarea, în loc să omită imaginea. Pentru această extindere au trecut 123 de teste selectate și teste Chrome pentru clipboard, repoziționare, reîncărcare, șabloane și export. Fișierele și autorizarea au fost verificate pe PocketBase local izolat, iar PDF-ul cu raster a fost verificat separat. Punct de revenire: `Rollback/2026-11-19-workflow-images`.

Butonul **PDF** din antet exportă schema afișată, inclusiv draftul curent, fără salvare automată. Prima pagină A3 landscape conține schema vectorială completă și legăturile dintre operații. Antetul compact este centrat și include numărul comenzii, clientul și denumirea, când sunt disponibile. Urmează pagini A4 cu numerele operațiilor, utilajele, instrucțiunile integrale, etapele anterioare, programarea și progresul disponibile în editor. Numerotarea leagă schema de tabelul detaliat.

Exportul cuprinde întregul workflow, indiferent de zona vizibilă și nivelul de zoom. Modificările nesalvate sunt marcate **DRAFT**. Golurile mari dintre cartonașe sunt reduse numai în proiecția PDF, fără să se schimbe ordinea, suprapunerile sau legăturile. Schema este centrată și scalată uniform la dimensiunea maximă permisă de spațiul paginii, cu margini de 7 mm; nu se mai generează coli supradimensionate. Cartonașele și textul cresc sau scad împreună, iar instrucțiunile complete rămân lizibile în anexă. Coordonatele salvate ale workflow-ului rămân intacte. Diacriticele sunt transliterate după convenția celorlalte exporturi jsPDF existente. Generarea este locală în browser; nu scrie în PocketBase.

Cartonașele din schema PDF au fundal alb, contur colorat gros, umbră discretă și spațiere interioară aerisită, scalate împreună cu schema. Denumirile identice cu numele utilajului nu se repetă. Instrucțiunile apar pe maximum cinci rânduri; dacă textul este mai lung, apare „...”, iar varianta integrală rămâne în paginile cu detalii. Culorile disting utilajele fără să schimbe starea sau progresul operațiilor.

## Cartonașe DUMMY

Butonul **+ DUMMY** din biblioteca editorului adaugă un reper vizual, cu denumire și instrucțiuni proprii. Poate fi mutat, conectat, clonat și inclus în șabloane, la fel ca celelalte cartonașe. Nu este legat de un utilaj, nu se programează și nu creează o lucrare în modul operator. Intră în limita totală de 40 de cartonașe din schemă.

În interiorul cartonașului, bifa **Afișează în calendar** controlează dacă reperul apare pe comandă, după salvarea workflow-ului. Implicit este debifată. Reperul vizibil are un indicator pătrat; pornește gri și poate deveni galben sau verde prin ajustarea rapidă descrisă mai jos. Tooltipul arată denumirea, marcajul **DUMMY**, starea și instrucțiunile, fără progres fictiv sau mesaj „Neprogramat”. Reperele nu intră în contorul operațiilor programate. Copiile și șabloanele pornesc cu starea gri.

Legăturile printr-un DUMMY sunt transparente pentru verificarea dependențelor: în `CNC → DUMMY → Epson`, Epson continuă să aștepte CNC, fără să ceară programarea ori finalizarea reperului. Acesta nu poate înlocui o operație reală deja existentă. Toate reperele apar în PDF ca **DUMMY**, cu instrucțiuni și conturul specific, indiferent de bifa pentru calendar.

Datele folosesc aceleași înregistrări private de workflow. Nu se adaugă colecții sau câmpuri PocketBase.

## Ordinea ceasurilor și ajustarea rapidă

### Verificarea rapidă de sfârșit de zi

Butonul mic cu cadran, **Ajustează progresele utilajelor**, este în colțul din dreapta sus al cartonașului comenzii din calendar, lângă livrare și pin. Administratorii și utilizatorii delegați din panoul de ajustare rapidă pot deschide o fereastră compactă cu toate operațiile asociate: utilaje programate, utilaje fără programare și repere DUMMY, inclusiv cele ascunse de pe cartonaș. Ordinea urmează workflow-ul. Operațiile indisponibile sunt afișate fără posibilitate de modificare.

Bare normale: 0–100%, cu introducere numerică; 100% înseamnă terminat, iar coborârea sub 100% redeschide operația și elimină data finalizării. O operație care rulează își păstrează starea de rulare la procente intermediare; nu se pornesc automat alte lucrări. Problemele semnalate rămân independente. DUMMY are exact trei poziții: **Neînceput / În progres / Terminat**.

Tragerea barelor modifică imediat draftul local, fără cereri de salvare pentru fiecare procent. **Salvează** sau **Ctrl+Enter** trimite toate rândurile modificate într-o singură cerere, salvată atomic prin Batch Web API. După salvarea reușită, fereastra se închide automat. La eroare rămâne deschisă, cu ajustările păstrate. Actualizările mai multor utilaje din același JSON al comenzii sunt reunite. Datele, căile de fișiere, detaliile, ordinea și celelalte operații sunt păstrate. Progresul unei operații fără programare rămâne în workflow; nu creează task pentru operator. Ceasurile workflow-ului sunt actualizate direct din răspunsul salvării, inclusiv pentru celelalte cartonașe care afișează aceeași lucrare, fără a aștepta citirea întregului calendar.

La eroare, draftul rămâne în fereastră. Dacă un operator a schimbat un progres editat sau s-a modificat structura workflow-ului, salvarea cere reîncărcare. Renunțarea la ajustări prin închidere/reîncărcare cere confirmare. Scrierile sunt jurnalizate cu utilizatorul actual; reluarea aceleiași cereri nu aplică modificările de două ori. Istoricul secundar al comenzilor se actualizează după salvarea principală și poate raporta un avertisment separat. Gărzile protejează scriitorii acestui modul; editările vechi din aplicație nu participă toate la aceeași tranzacție globală.

Nu sunt necesare colecții sau variabile Vercel noi; este folosit Batch Web API deja configurat cu maximum 200 de cereri. Extinderea are punct separat de revenire: `Rollback/2026-11-19-calendar-progress-popup`.

Scurtătura pentru ajustare este **Ctrl + click**, inclusiv în panoul de delegare din administrare și în tooltip. Alt + click nu mai modifică progresul. Clicul obișnuit deschide workflow-ul. Ciclul utilajelor reale este starea inițială → 0% → 50% → 100% (terminat) → starea inițială; DUMMY păstrează gri → galben → verde.

Funcționează și cu **Necesită programare** debifat. Pentru o operație deja programată se actualizează progresul real, ca înainte. Dacă utilajul nu are o programare, progresul manual se păstrează în workflow, fără a crea o înregistrare calendaristică sau o sarcină pentru operator. Inelul arată procentul manual și starea; contorul programărilor rămâne neschimbat. Salvarea aranjamentului păstrează progresul, iar clonele și șabloanele nu îl copiază. Dacă etapa este programată ulterior, progresul manual este preluat în programarea nouă. Scrierile folosesc aceleași drepturi existente, verificarea stării curente, jurnal și salvare atomică; datele de progres nu pot fi modificate printr-o simplă salvare a schemei.

Pentru workflow-urile salvate, ceasurile sunt ordonate după dependențe, înainte de filtrarea reperelor ascunse: etapele anterioare apar înaintea celor care le urmează. Ramurile paralele sunt ordonate după poziția în schemă (sus/jos, apoi stânga/dreapta). Fără workflow salvat, ordinea indicatorilor existenți este păstrată.

**Ctrl + click** pe un ceas permite administratorilor să parcurgă ciclul **starea inițială → 0% → 50% → 100% terminat → starea inițială**. Starea inițială include procentul, statusul și, dacă există, data finalizării. 0% trece operația în planificat, 50% în pauză, iar 100% în terminat; nu este declanșată pornirea/pauzarea automată a altor lucrări. La revenire se restabilește statusul inițial. Dacă operatorul schimbă între timp progresul/statusul, un click cu date învechite este refuzat, iar noua stare devine punctul de pornire al ciclului următor. Operațiile reale neprogramate păstrează ajustarea manuală în workflow, fără o programare implicită.

Pe un DUMMY, ciclul este **gri (neînceput) → galben (în derulare) → verde (terminat) → gri**. Este o stare vizuală, fără progres, programare, sarcini operator sau condiționarea etapelor reale. Culoarea se sincronizează în calendar, editor și PDF; editarea obișnuită a schemei nu poate ocoli dreptul pentru schimbarea ei.

În **Administrare → Funcții și automatizări → Ctrl + click: ajustare rapidă a progresului**, administratorul poate bifa utilizatorii suplimentari și apăsa **Salvează drepturile Ctrl + click**. Conturile cu rol de administrator au acces implicit, inclusiv cele cu mai multe roluri. Acordările sunt păstrate în stocarea privată de pe server, separat de personalizarea editabilă a utilizatorului. Destinația modificată trebuie să fie accesibilă utilizatorului. Activarea globală **Controlul operațiilor din calendar** controlează și această funcție; pentru DUMMY trebuie să fie activ și workflow-ul.

Fiecare scriere verifică dreptul actual, starea afișată și identitatea operației. Acțiunile sunt jurnalizate cu autor și dată; ciclul, auditul și modificarea principală se salvează atomic, cu deduplicarea cererilor și gărzi între ajustările rapide concurente. Sunt păstrate căile, instrucțiunile, datele calendaristice, ordinea și problemele existente. Înainte de scriere este recitită înregistrarea pentru a integra și modificările independente. Pentru comenzile clasice, scriitorii vechi ai JSON-ului nu folosesc aceeași gardă: verificarea nu reprezintă o tranzacție globală între toate editările aplicației. Istoricul/comentariile vechi se actualizează după salvarea principală și pot raporta separat un avertisment; auditul privat rămâne salvat.

## Șabloane reutilizabile

Butonul de lângă Workflow deschide direct lista de șabloane; aceasta este accesibilă și din editor. Poți salva schema curentă sau numai selecția, adăuga, redenumi ori șterge un șablon. Șabloanele sunt comune firmei; editarea cere drept de editare în calendar sau fișa comenzii.

Aplicarea lucrează în draft și necesită salvare. Toate elementele șablonului sunt adăugate ca copii independente într-un spațiu liber: nu se mai potrivesc sau unesc cu utilajele existente. Operațiile, instrucțiunile, legăturile și programările existente rămân intacte. Copiile păstrează pozițiile relative, zonele, grupurile și blocările, cu identificatori noi. Nu se copiază programări sau progres; DUMMY pornește gri. Dacă workspace-ul nu are suficient loc sau sunt depășite limitele, apare un mesaj, fără modificarea draftului. Ștergerea unui șablon nu schimbă lucrările care l-au folosit.

Când există o selecție, butonul **Salvează selecția ca șablon** păstrează numai elementele selectate și legăturile dintre ele. Legăturile spre operații neselectate sunt excluse. Fără selecție se salvează întreaga schemă. Redenumirea unui șablon existent păstrează conținutul lui, indiferent de selecția curentă.

Șabloanele nu copiază datele calendaristice, progresul sau înregistrările lucrării sursă.

## Selecție multiplă, zone, grupuri și blocare

- Trage cu butonul stâng pe fundal pentru selecție dreptunghiulară (marquee). Sunt selectate cartonașele intersectate și zonele colorate cuprinse integral. Ctrl/Cmd + click adaugă sau scoate elemente; Shift + marquee extinde selecția. Ctrl/Cmd+A selectează tot.
- **Ctrl + tragere pe fundal** (Cmd pe Mac) desenează direct o zonă colorată: la eliberarea mouse-ului, dreptunghiul devine zonă și în dreapta apare editorul titlului și culorii. Câmpul titlului primește automat focus, cu textul implicit selectat, pentru a putea tasta imediat denumirea. Gestul este stabilit la apăsarea mouse-ului și funcționează și în sens invers, cu zoom și pan. Esc sau anularea gestului nu creează zona. Un click fără tragere nu creează nimic. Dimensiunea minimă rămâne 160 × 100 px; limita este de 20 de zone. Ctrl + tragere pe un cartonaș rămâne clonare.
- Trage antetul unui cartonaș selectat pentru a muta selecția împreună. Pozițiile relative se păstrează inclusiv cu Snap activ și la marginile workspace-ului. Ctrl + tragere rămâne clonarea unei operații; Shift + click rămâne conectarea.
- Alternativ, după delimitarea dreptunghiului, apasă **Zonă colorată**. Dacă nu ai desenat un dreptunghi, zona încadrează selecția. Definește titlul și culoarea din dreapta. Sub picker apar **Culori folosite în workspace**: mostre ale culorilor zonelor existente, fără duplicate. Un click aplică exact aceeași culoare zonei selectate; mostra activă este evidențiată. Titlul este centrat sus; îl poți trage pentru a muta zona. Colțul din dreapta jos redimensionează zona. Zonele sunt vizuale și nu creează programări ori operații pentru operator. Se păstrează prin salvarea obișnuită a workflow-ului.
- **Grupează** / Ctrl+G leagă selecția pentru mutare. **Degrupează** / Ctrl+Shift+G separă elementele. Selectarea unui membru selectează întregul grup, inclusiv chenarul dacă face parte din grup. Dublu click permite inspectarea individuală. Grupurile sunt plate; nu există grupuri imbricate. Un chenar nu grupează automat conținutul: selectează zona și cartonașele, apoi apasă Grupează.
- **Blochează** / L fixează poziția selecției; **Deblochează** / L permite din nou mutarea. Dacă selecția sau grupul conține un element blocat, mutarea este oprită până la deblocare. Instrucțiunile și starea operațiilor pot fi editate în continuare. Pentru ștergere, deblochează mai întâi.
- **Aranjează** păstrează grupurile ca unități rigide și ignoră unitățile care conțin elemente blocate. Zonele independente rămân pe loc; cele grupate se mută împreună cu grupul. Deblochează înainte de a schimba poziții salvate.

Zonele, grupurile și blocările se păstrează prin **Salvează**, la fel ca pozițiile cartonașelor. Limitele sunt 40 de cartonașe și 20 de zone, într-un spațiu de 6000 × 6000 px; titlurile zonelor au maximum 120 de caractere. Zonele apar și în PDF, cu titlu și fundal colorat discret.

Aceste date folosesc înregistrări private separate în colecția existentă `workflow_issue_commits`. Nu trebuie importată o schemă nouă și nu sunt necesare setări Vercel suplimentare.

Verificarea acestei extinderi: 121 teste selectate au trecut; trei scenarii Chrome au verificat selecția și mutarea reală cu mouse-ul, zonele, gruparea, blocarea la aranjare, salvarea selecției, adăugarea șabloanelor, redeschiderea, clonarea și funcțiile existente. Testele folosesc numai date fictive și PocketBase local izolat. ESLint nu adaugă mesaje; TypeScript păstrează cele 27 de erori preexistente. Punct de revenire separat: `Rollback/2026-11-18-workflow-workspace`.

## Cartonașe și operator

În ferestrele flotante deschise la hover pe utilaje, lucrările terminate (`status=finished`) sunt grupate sub antetul **Completate**, cu numărul lor. Secțiunea este implicit strânsă pentru fiecare zi și se deschide prin click sau tastatură. Lucrările active rămân direct vizibile și păstrează ordinea de execuție. Sunt incluse și taskurile fără comandă. O lucrare redeschisă revine automat în zona activă. Zona de drop a zilei rămâne disponibilă inclusiv când există numai lucrări completate. Calendarul dedicat utilajului și exportul PDF păstrează toate lucrările, independent de starea secțiunii din fereastra flotantă.

Actualizare afișare: operațiile sunt reprezentate prin cercuri compacte cu inițialele utilajului, atât pentru workflow, cât și pentru programările clasice. Hoverul sau focusul arată denumirea completă, starea și bara de progres. Conturul întrerupt indică operațiile neprogramate; problemele sunt roșii și finalizările albastre. Cercurile se așază pe rânduri fără scroll interior; cartonașul crește pentru a le cuprinde. Apăsarea unui cerc deschide workflow-ul când funcția este activă.

Cele două rânduri din bara utilajelor au repartizare și titluri independente. „+” deschide configurarea într-o fereastră modală care nu este tăiată de marginile calendarului. Fiecare utilaj are o margine de redimensionare în dreapta: tragere pentru lățime, săgețile stânga/dreapta când marginea are focus (Shift pentru pas mai mare), dublu click sau Home pentru lățimea implicită. Lățimile, repartizarea și titlurile sunt memorate local în browser, separat pentru utilizator; nu modifică programările. Pe ecrane înguste utilajele trec pe linii suplimentare.

După salvarea workflow-ului, cartonașele din calendar arată toate operațiile din schemă, inclusiv utilajele încă **Neprogramate**, cu contur întrerupt și culoare neutră. Programările au culoarea utilajului și procentul real; problemele sunt roșii, finalizările albastre. Un contor arată câte operații sunt programate. Apăsarea indicatorului deschide workflow-ul. Sertarul utilajului rămâne deschis cât timp editorul este folosit.

Instrucțiunile operației sunt vizibile în modul operator. „Gata” actualizează ramura corespunzătoare; la o reunire trebuie terminate toate ramurile anterioare, inclusiv cele indirecte. 100% pe slider nu înlocuiește „Gata”. Redeschiderea unei operații readuce avertizarea pentru operațiile dependente.

Înainte de Start se verifică situația actuală pe server. Așteptarea sau verificarea indisponibilă produce confirmarea explicită existentă; operatorul poate confirma o pornire anticipată. Acesta este un ajutor operațional, fără blocare definitivă sau calcul automat de capacitate. Anularea confirmării nu pune pe pauză altă lucrare.

## Lucrări fără comandă

O lucrare începută ca task fără comandă are un workflow comun; operațiile programate din el deschid aceeași schemă. Legarea ulterioară la o comandă păstrează întregul grup, progresul și căile de fișiere. Identitatea comenzii este afișată pe cartonașele grupului. Comanda destinație poate avea operații calendaristice clasice, care sunt preluate în schemă, însă nu poate avea deja un alt workflow vizual salvat. Unirea a două scheme deja salvate nu este inclusă în această versiune.

Un task clonat prin mecanismul existent rămâne o copie separată; nu moștenește automat relațiile workflow-ului original.

## Activare și date

În panoul de administrare al funcțiilor globale, opțiunea se numește **Workflow vizual și dependențe** (`operationDependencies`). Dezactivarea ascunde editorul, indicatorii și avertizările aferente; datele salvate sunt păstrate.

Workflow-ul fără imagini folosește `workflow_issue_commits`, accesul server existent și Batch Web API deja activat. Pentru imaginile din clipboard trebuie adăugată colecția privată `workflow_images`, conform instrucțiunilor de mai sus. Nu sunt necesare variabile Vercel noi sau acces la `pb_hooks`.

Configurația este privată: antet, operații, legături, alias pentru legarea lucrării și jurnal de revizii în `workflow_issue_commits`. Salvările folosesc gărzi de revizie în batch atomic. Serverul verifică din nou utilizatorul, drepturile și utilajele, refuză circuite și limitează schema la 40 de operații / 16 intrări pe operație. Instrucțiunile au limita UI de 1.000 de caractere și trebuie să încapă în limita existentă de 2.048 de octeți a înregistrării tehnice.

Operațiile clasice rămân în `comenzi.planificare_resurse`; salvarea schemei nu rescrie acel JSON. Operațiile noi planificate din editor sunt înregistrări independente `calendar_entries` în spațiul existent `machine-task:`, cu metadate de asociere la workflow și, după caz, comandă. Astfel programarea unei operații noi nu suprascrie progresul altui utilaj. Progresul, fișierele și perioada continuă să folosească mecanismele existente. Legarea grupului la comandă salvează asocierea privată, fără să rescrie fișierele sau progresul operațiilor.

Operațiile adăugate ulterior prin calendar sunt preluate la citire în schema comenzii. Mutarea unei operații de tip task pe alt utilaj este reflectată după actualizare. Ștergerea și recrearea unei operații clasice sub exact aceeași cheie, fără identificator de sursă, nu pot fi diferențiate retrospectiv: verifică legăturile în acest caz. Datele sunt actualizate prin evenimente locale, realtime, focus, între ferestre și periodic la 15 secunde cât pagina este vizibilă.

## Verificări și revenire

- 128 de verificări automate selectate au trecut, inclusiv calendar, operator, dependențe, workflow vizual și regresiile etapelor anterioare. Serviciile sunt testate pe PocketBase 0.40.6 local izolat, cu utilizatori fictivi.
- Testul browser folosește componentele reale cu servicii fictive: ramuri și reunire, salvare eșuată și recuperare, Ctrl+S, șabloane independente, programare explicită, cartonașe, identificarea grupului și instrucțiunile operatorului, ecran îngust.
- Comparația ESLint cu punctul de revenire nu introduce mesaje noi. TypeScript păstrează cele 27 de erori preexistente; verificarea integrală a proiectului nu este verde din acest motiv.
- Nu s-a accesat baza găzduită și nu s-a făcut deploy.

Punct de revenire: `Rollback/2026-11-18-visual-workflow`. Scriptul `restore.ps1 -CheckOnly` verifică fără modificări dacă poate fi restaurat codul. Restaurarea efectivă refuză fișiere schimbate ulterior și păstrează datele din PocketBase. Operațiile deja programate rămân în calendar și după retragerea editorului; legăturile vizuale nu sunt șterse din stocarea privată.
