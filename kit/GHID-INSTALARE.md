# Craftelis 1.15 – ghid de instalare

Craftelis se instalează pe **un singur calculator** din firmă, care devine server. Colegii folosesc aplicația din browser, prin rețeaua locală, de pe calculatoare, tablete sau telefoane. Internetul nu este necesar nici la instalare, nici la lucru.

## Ce calculator alegi

- Windows 10/11 sau Windows Server 2016+, pe 64 de biți (există și varianta pentru Linux).
- 4 GB de memorie, recomandat 8 GB; 10 GB liberi, preferabil pe SSD.
- Să rămână pornit în timpul programului: din setările Windows, oprește trecerea automată în repaus.
- Ideal, conectat prin cablu, cu o adresă IP rezervată în router, ca adresa aplicației să nu se schimbe.

## Instalare pe Windows

1. Pachetul conține un singur program. Harta României și programul pentru butoanele „Explorer” sunt incluse în el.
2. Pornește `Craftelis-1.20.2-Setup.exe` și acceptă drepturile de administrator. Programul nu este încă semnat cu un certificat comercial, de aceea Windows poate afișa „Editor necunoscut”: alege **Mai multe informații**, apoi **Executare**. Poți compara amprenta fișierului cu `SHA256SUMS.txt`.
3. Instalatorul este în limba engleză. Bifa **Fresh install** pornește de la zero: datele unei instalări mai vechi sunt mutate într-un dosar separat, nu șterse.
4. La final se deschide inițializarea: limba, unde rulează aplicația, datele firmei, modulele, departamentele, numerele comenzilor și cererilor, tipologiile, contul de administrator, stocarea și accesul din afară.
5. Pașii cu **Setează mai târziu** se pot sări. Îi reiei oricând din **Administrare, Inițializare**; reluarea nu șterge date.
6. Ultima pagină arată adresa pentru colegi, de forma `http://192.168.1.20:8080`.

Aplicația pornește singură odată cu calculatorul, chiar dacă nu se autentifică nimeni în Windows.

După instalare, fiecare coleg găsește în meniul contului **Ghidul aplicației**: drumul unei lucrări, ziua de lucru a fiecărui rol și explicații pentru fiecare pagină. Semnul **?** de lângă titluri pornește un ghid pas cu pas.

**Colegii nu pot deschide adresa?** Rețeaua serverului trebuie să fie marcată „Privată” în Windows (Setări, Rețea și internet). Pe rețele „Publice” accesul rămâne blocat intenționat.

## Instalare pe Linux

```bash
tar xzf Craftelis-1.20.2-linux-x64.tar.gz
```

```bash
sudo ./craftelis/instaleaza.sh
```

Pune fișierul `.harta` lângă arhivă ca să fie instalată și harta. Pentru o instalare de la zero, cu datele vechi puse deoparte, adaugă `--fresh`. Scriptul afișează adresa și **codul de instalare**, cerut când configurezi de pe alt calculator. Pentru o probă fără instalare, rulează `./craftelis/porneste.sh`.

## Unde stau fișierele

Tot ce urmează se află în **Administrare, Găzduire și stocare**.

- **Baza de date** stă întotdeauna pe un disc al serverului. O poți muta pe alt disc cu „Mută pe alt disc”. Nu o ține pe un NAS sau într-un dosar sincronizat: se poate deteriora.
- **Dosarele comenzilor** se creează singure pe server, pe NAS, în Google Drive, OneDrive/SharePoint, Nextcloud sau S3. Alegi numele dosarului și structura din interior. Dacă NAS-ul este oprit, dosarele lipsă se creează când revine. Montajele, releveele și campaniile primesc dosare în același loc, în `Montaje`, `Relevee` și `Campanii`: pozele și schițele se copiază singure, iar fișierele terminate în „automat” (fișa montajului, releveul cu schițe, Excelul campaniei) se rescriu când se schimbă ceva. Pentru modificări proprii, salvează-le cu alt nume.
- **Copia dosarelor de comenzi** trimite aceleași dosare și fișiere și într-un al doilea loc, de exemplu în Google Drive, la aproximativ 10 minute. Copierea merge într-un singur sens și nu șterge nimic; alegi ce subdosare se copiază. Se copiază comenzile în lucru și cele modificate în ultimele 30 de zile.
- **Copiile datelor din aplicație** nu conțin fișierele din dosarele comenzilor. Ele pot fi trimise automat și într-unul sau mai multe dintre aceste locuri.

Pentru un dosar pe server, scrie calea unuia nou, de exemplu `D:\Comenzi`, iar Craftelis îl creează.

**Când partajezi dosarul din Windows** (Properties, Sharing, Share), adaugă în lista „Choose people to share with”, pe lângă colegi, și **LOCAL SERVICE**, cu **Read/Write**. Este contul sub care rulează Craftelis; fără el, aplicația nu mai poate citi dosarul.

Craftelis încearcă să își refacă singur accesul. Dacă nu reușește, îl redai o singură dată din Command Prompt pornit ca administrator, cu dosarul tău:

```
icacls "D:\Comenzi" /setowner "*S-1-5-19"
icacls "D:\Comenzi" /grant "*S-1-5-19:(OI)(CI)M" /T /C
```

Pentru NAS creează acolo un utilizator separat, cu drept de scriere numai în dosarul folosit. „Numai birou” ascunde un dosar în Craftelis; în Explorer contează drepturile date pe NAS.

Pentru Google Drive apeși **Conectează Google Drive** și accepți în fereastra Google. Craftelis vede numai dosarele create de el. După restaurarea unei copii pe alt server, locurile de stocare se conectează din nou: parolele lor nu intră în copie.

## Harta României

Hărțile, căutarea străzilor și traseele de transport folosesc date OpenStreetMap păstrate pe server și merg fără internet. Pachetul se instalează odată cu aplicația sau, mai târziu, din **Administrare, Instalare și copii, Harta României**. Ocupă aproximativ 270 MB.

Căutarea găsește localități, străzi, multe firme și peste un milion de numere de casă. Unde lipsește numărul, aplicația spune că poziția este aproximativă: apasă **Fixează locul exact** și alege punctul pe hartă; el rămâne salvat în adresă. Distanțele și duratele sunt estimate, fără trafic.

## Etichetele QR din Magazie

Codul de pe etichetă deschide materialul la adresa aleasă când printezi: adresa din rețeaua firmei sau, dacă ai configurat accesul din afară, adresa web. Telefonul trebuie să ajungă la acea adresă. **Dacă adresa se schimbă, etichetele se printează din nou**; de aceea rezervă în router adresa serverului înainte de a le lipi pe rafturi.

## E-mail și verificarea în doi pași

Se află în **Administrare, Securitate și autentificare**.

- **E-mail pentru conturi**: conectezi un cont de e-mail al firmei, urmând pașii afișați. Colegii își verifică apoi adresa cu un cod, din **Contul meu**, și își pot schimba singuri parola uitată.
- **Verificarea în doi pași**: fiecare coleg o pornește din **Contul meu**, cu o aplicație gratuită de coduri de pe telefon. Merge și fără internet. Dacă telefonul s-a pierdut, folosește un cod de rezervă sau administratorul o oprește.
- **Verificarea obligatorie**: administratorul poate cere tuturor e-mail verificat, doi pași sau oricare dintre ele. Contul lui trebuie să respecte regula înainte să o pornească. Colegii care nu o îndeplinesc văd numai pagina **Contul meu** până termină verificarea.

## Produse standardizate

Catalogul ține soluțiile pe care le vinzi des, gata calculate: descriere, poze, consumuri și adaos. Dacă nu apare în meniu, pornește modulul **Produse standardizate** din **Administrare → Module**; cine îl vede și cine îl modifică se alege din **Administrare → Drepturi**.

- Consumurile sunt pentru o cantitate anume, de exemplu 10 bucăți. La altă cantitate se înmulțesc; rândurile bifate „O dată pe lot”, cum e pregătirea, rămân la fel.
- La o cerere nouă apasă **Adaugă din catalog**. Produsele intră direct în Estimare și materiale, iar oferta preia prețul, cantitatea și descrierea. Modificările făcute în cerere nu schimbă produsul din catalog.
- În Estimare și materiale, **Din catalog** adaugă produse la o lucrare existentă, iar **Salvează ca produs** face un produs nou din articolul deschis.

### Produsele clienților

În **Produse standardizate → Produsele clienților** ții produsele primite de la clienți, măsurate și pozate, ca referință pentru lucrările următoare.

- Fiecare produs are brand, lățime, înălțime, adâncime, greutate și orice altă cotă ai nevoie. Pozele vin din fișiere, prin tragere sau din clipboard.
- **Spațiu pe poliță** calculează locul liber dintre polițe, lățimea, adâncimea și greutatea pentru câte bucăți vrei. Jocul de 20 mm sus și de 5 mm între produse este doar un punct de pornire; schimbă-l după produs.
- La o cerere, din **Produse de referință**, alegi produsele pentru care construiești. Cotele lor apar lângă calcule în Estimare și materiale și rămân la comandă. Nu intră în preț.
- Drepturile sunt cele de la Produse standardizate.

## Cotații AI

Asistentul citește cererea, pozele, schițele și PDF-urile, apoi propune materiale, procese, ambalare și încadrări direct în **Estimare și materiale**. Tu alegi ce rânduri intră. Lucrează cu un cont Claude sau ChatGPT, plătit de firmă după consum, sau gratuit, cu un model care rulează pe un calculator al firmei.

1. Pornește modulul **Asistent AI pentru cotații** din **Administrare → Module**. Cine îl folosește se alege din **Administrare → Drepturi**.
2. Creează o cheie pe platform.claude.com sau pe platform.openai.com. Abonamentele obișnuite Claude și ChatGPT nu includ acest acces; contul de platformă se încarcă separat cu credit.
3. Pune cheia în **Administrare → Cotații AI**, alege modelul și limita lunară. Poți conecta ambele servicii și alegi la fiecare cerere.

- Costul estimat apare înainte să trimiți, iar cel real lângă răspuns. O analiză care ar depăși limita lunară nu pleacă.
- **Reguli**: scrie cum lucrați, de exemplu „La casete folosim LED 6500K”. La fiecare răspuns vezi ce reguli au fost aplicate.
- Un fișier poate avea cel mult 25 MB, iar toate împreună 35 MB și 40 de pagini. Pozele se micșorează singure, se pot lipi cu Ctrl+V și se văd în mic; apeși pe una ca să o vezi mare.
- **Documentație** face un model 3D simplu, vederi cotate, lista de piese, PDF, STL și DXF. Verifică întotdeauna cotele înainte de tăiere.
- **Imagini** face simulări de prezentare și are nevoie de cheia ChatGPT sau de generatorul local.
- Fișierele STEP, STL, 3MF sau DXF făcute în Claude 3D Builds se atașează la cerere ca orice fișier. Serviciul nu poate fi legat direct de aplicație.
- În afara firmei pleacă numai ce scrie sub butonul **Trimite**. Numele clientului nu se trimite, decât dacă apare în text sau în fișiere.

### AI local

Modelul rulează pe un calculator cu placă video, al firmei. Nu costă nimic la folosire și nu trimite nimic în afară. Poate fi calculatorul pe care stă Craftelis sau altul din rețea. Recomandarea pentru 16 GB de memorie video este Qwen3.5 9B; Gemma 4 12B merită încercat alături.

1. Instalează Ollama de pe ollama.com/download. Pe Windows cere cel puțin Windows 10 22H2 și un driver NVIDIA recent.
2. Dacă este alt calculator decât serverul, permite accesul din rețea în setările Ollama și acceptă întrebarea firewallului numai pentru rețele private. Ollama nu cere parolă, deci nu îl deschide spre internet.
3. În **Administrare → Cotații AI → AI local** scrie adresa, alege memoria plăcii, descarcă modelul recomandat și apasă **Folosește**, apoi **Verifică**.
4. La **Local sau cloud** alegi **Numai local**, **Întâi local** sau **Numai cloud**. La „Întâi local”, o cerere spre Claude sau ChatGPT pleacă numai după ce colegul confirmă costul.

- Modelul caută singur în Magazie, în procese, în produsele standardizate și în devizele vechi pe care colegul are voie să le vadă. Aplicația calculează colile, ariile și prețurile și îi dă înapoi greșelile pe care le găsește.
- Un model local greșește mai des decât Claude și nu caută prețuri pe internet. Pornește de la **Probează modelele**: îi dai lucrări cu deviz făcut de oameni și vezi cât de aproape ajunge fiecare model.
- Dacă modelul se gândește prea mult sau scrie prea lung, aplicația reia singură pasul, cu mai mult loc și fără gândire. Dacă se întâmplă des, alege „Puțin” la **Cât se gândește** sau o placă cu mai multă memorie.
- Cererile locale se lucrează pe rând, fiindcă placa video este una singură.

### Imagini locale

În aceeași pagină, la **Imagini locale**, apasă **Instalează** și alege dosarul. Craftelis descarcă singur tot ce trebuie (aproximativ 10 GB cu o placă NVIDIA), verifică fișierele și pornește generatorul.

- Dosarul trebuie să fie direct pe un disc al serverului, de exemplu `D:\Craftelis Imagini AI`. Pe Desktop sau în Documente serviciul Craftelis nu are voie să scrie.
- Dacă internetul se întrerupe, descărcarea continuă de unde a rămas.
- **Pornește** și **Oprește** sunt în aceeași pagină. Oprit de tine, rămâne oprit și după repornirea calculatorului. **Fă o imagine de probă** arată că placa video chiar lucrează.
- Dacă nu pornește din aplicație, deschide `porneste-imagini.bat` din dosarul ales, apoi apasă din nou **Pornește**.
- Dacă placa video este în alt calculator, pornește „Placa video este în alt calculator”, descarcă fișierul de instalare și deschide-l acolo.
- **Șterge de pe disc** scoate numai ce a descărcat aplicația.
- Se folosește FLUX.2 klein 4B, cu licență Apache 2.0. Varianta 9B nu este oferită: licența ei nu permite folosirea comercială.

## Notificări

Regulile sunt gata făcute. La prima pornire alegi cât să anunțe aplicația, iar din **Administrare, Notificări** pornești, oprești sau schimbi fiecare regulă și adaugi altele.

| Unde ajunge | De ce are nevoie |
|---|---|
| În aplicație, la clopoțel | Nimic în plus. Merge și fără internet |
| Pe telefon sau calculator, cu aplicația închisă | Internet și adresa `https` (vezi Acces din afara firmei) |
| Pe e-mail | Contul de e-mail al firmei, conectat, și adresa colegului verificată |

Fiecare coleg pornește notificările pe telefonul lui o singură dată: deschide aplicația la adresa `https`, apasă clopoțelul și **Activează**. Pe iPhone și iPad, întâi Partajare, **Adaugă pe ecranul principal**, apoi deschide aplicația de acolo. Dacă muți aplicația pe alt server, fiecare le pornește din nou, la fel.

## Acces din afara firmei

| Variantă | Când o alegi | De ce ai nevoie |
|---|---|---|
| VPN | Câțiva oameni, pe dispozitivele lor | O aplicație VPN pe server și pe fiecare dispozitiv |
| Cloudflare | Vrei o adresă web, fără setări în router | Cont Cloudflare și un domeniu administrat acolo |
| Domeniu direct | Ai IP public și acces la router sau un server închiriat | Domeniu (sau DuckDNS), porturile 80 și 443 |

La „Domeniu direct”, certificatul se obține și se reînnoiește singur, iar conexiunile necriptate din internet sunt trimise pe adresa sigură.

## Pe un server închiriat

Folosește un VPS cu Ubuntu 22.04 sau 24.04, minimum 2 procesoare, 4 GB memorie și 40 GB SSD. Instalează kitul pentru Linux, deschide adresa afișată și alege **Online, cu resursele firmei**. Leagă domeniul **înainte** de a crea contul de administrator.

## Date demonstrative

La ultimul pas poți cere date fictive: clienți, cereri, comenzi și opt conturi cu roluri diferite. Folosește-le numai pe o instalare de probă.

## Copii de siguranță

Se fac automat în fiecare noapte; dacă serverul era oprit, după pornire. Le găsești în aplicație la **Administrare, Instalare și copii**. Alege acolo și un al doilea loc de păstrare, pe alt disc: o copie de pe același disc nu ajută dacă discul se strică.

Copiile conțin toate datele firmei, necriptate. Păstrează-le ca pe orice document confidențial.

## Mutarea pe alt calculator sau pe un server extern

Același kit se folosește pe un calculator mai puternic, pe serverul firmei sau pe unul închiriat:

1. Descarcă o copie de siguranță din instalarea veche și oprește-o.
2. Instalează Craftelis pe noul server.
3. Pe prima pagină de configurare alege **Am o copie de siguranță** și indică fișierul.
4. Comunică noua adresă colegilor.

La un moment dat trebuie să fie folosită o singură instalare; două servere cu aceleași date nu se sincronizează. Pentru acces din afara firmei folosește una dintre variantele de mai sus; nu redirecționa portul aplicației în router fără domeniu și certificat.

## Actualizare

În **Administrare, Instalare și copii**, alege fișierul `.vertex` primit. Aplicația verifică semnătura, face o copie, instalează și repornește. Dacă versiunea nouă nu pornește, revine singură la cea veche, cu datele dinainte.

## Dacă ai instalat aplicația când se numea Vertex

Actualizarea păstrează datele, contul și adresa. Rămân cu numele vechi numai lucrurile din sistem: dosarul programului, dosarul de date, serviciul și scurtătura de pe desktop. În tabelul și comenzile de mai jos, pentru o astfel de instalare înlocuiește „Craftelis” cu „Vertex” și `craftelis` cu `vertex`. Copiile vechi rămân valabile.

## Licență

Primele 60 de zile sunt de evaluare. Licența este un fișier încărcat în aceeași pagină, verificat fără internet. După expirare **aplicația și datele rămân accesibile**; se opresc doar actualizările noi.

## Camera telefonului

Scanarea codurilor cu telefonul cere o conexiune sigură. În **Instalare și copii**, la „Camera telefonului pentru scanare”, găsești certificatul și adresa `https`. Tot prin această adresă se conectează și ruleta SOLA METEC, din Chrome sau Edge pe Android și Windows; pe iPhone valorile se scriu de mână.

## Când ceva nu merge

| | Windows | Linux |
|---|---|---|
| Date, copii, jurnal (dacă nu le-ai mutat) | `C:\ProgramData\Craftelis` | `/var/lib/craftelis` |
| Aplicația | `C:\Program Files\Craftelis` | `/opt/craftelis` |
| Pornire/oprire | Programator de activități, „Craftelis” | `systemctl restart craftelis` |

Parola de administrator uitată se schimbă numai de pe server. Oprește aplicația, apoi, dintr-o fereastră cu drepturi de administrator:

```bash
cd "C:\Program Files\Craftelis"
node.exe porneste.mjs opreste
node.exe porneste.mjs parola nume.utilizator ParolaNoua
```

Comanda oprește și verificarea în doi pași a contului. Pornește apoi din nou calculatorul sau activitatea „Craftelis”. Pe Linux:

```bash
sudo systemctl stop craftelis
sudo -u craftelis /opt/craftelis/node /opt/craftelis/porneste.mjs parola nume.utilizator ParolaNoua
sudo systemctl start craftelis
```

Jurnalul pentru suport se află în `jurnale\craftelis.log`; nu conține parole.

## Dezinstalare

Dezinstalarea obișnuită păstrează datele și copiile, ca să poți reinstala mai târziu.

Bifa **Delete everything** din dezinstalator șterge definitiv baza de date, setările, fișierele încărcate și copiile de pe server, inclusiv datele puse deoparte de „Fresh install”. Nu șterge dosarele comenzilor, al doilea loc pentru copii și nici ce este în Google Drive sau alt cloud. Descarcă întâi o copie de siguranță, dacă ai putea avea nevoie de date. Pe Linux:

```bash
sudo /opt/craftelis/instaleaza.sh --uninstall --delete-everything
```
