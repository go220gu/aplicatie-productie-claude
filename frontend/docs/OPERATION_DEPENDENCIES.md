# Dependențe între operații — etapa informativă

> Actualizare 18 noiembrie 2026: interfața „Etape” a fost înlocuită cu editorul vizual **Workflow**, inclusiv pentru lucrări fără comandă. Pentru utilizare și implementarea actuală vezi [VISUAL_WORKFLOWS.md](VISUAL_WORKFLOWS.md). Documentul de mai jos descrie etapa anterioară; legăturile ei sunt preluate de noul editor.

O comandă poate avea operații care trebuie executate într-o anumită ordine, de exemplu **Epson → Zund → Ambalare**. Această etapă configurează legăturile și comunică disponibilitatea operației. Nu mută programările, nu calculează capacități și nu blochează definitiv pornirea.

## Utilizare

În fereastra sau calendarul utilajului, butonul mic **Etape**, lângă Detalii, deschide selecția operațiilor anterioare. Același buton este disponibil în editorul de progres/stare din calendar. Se pot selecta până la 16 operații anterioare pentru o operație, din aceeași comandă.

Butonul de salvare este explicit. Debifarea tuturor etapelor elimină condiționarea. Modificările nesalvate și salvările eșuate sunt păstrate în formular. Dacă alt coleg modifică legăturile sau lista de operații, formularul cere reîncărcare și nu suprascrie automat modificările locale.

Operațiile au un indicator discret în fereastra/calendarul utilajului și în modul operator. Pe barele de progres din calendarul principal este un simbol mic, fără modificarea culorii sau înălțimii cartonașului. Indicatorul poate fi apăsat pentru detalii. Fereastra utilajului rămâne deschisă cât se consultă etapele.

- **Așteaptă: …**: cel puțin o etapă anterioară este neterminată.
- **Etapele anterioare sunt gata**: toate etapele anterioare, inclusiv cele indirecte, au `status="finished"`.
- **Etape de verificat**: o etapă a dispărut, operația asociată unui task convertit a fost înlocuită ori evidența conține un circuit.
- **Etape neverificate**: cererea a eșuat sau rezultatul încă nu este disponibil.

Fără dependențe configurate nu apare un indicator permanent suplimentar. Progresul 100% nu este echivalent cu butonul Gata. Redeschiderea unei etape anterioare readuce avertizarea pe operațiile care depind de ea. Se verifică întregul lanț, chiar dacă o operație intermediară fusese pornită sau terminată anticipat.

Legăturile directe cu propria operație și circuitele indirecte sunt refuzate pe server. Două persoane nu pot salva simultan legături opuse și crea un circuit: o gardă atomică serializează modificările întregului graf al comenzii.

## Pornirea din modul operator

Înainte de Start, aplicația cere situația actuală de pe server. Dacă etapele nu sunt gata sau necesită verificare, operatorul primește o confirmare **„Pornești totuși această operație?”**.

Renunțarea nu modifică operația și nu pune pe pauză altă lucrare. Confirmarea permite fluxul existent de pornire și adaugă mențiunea avertizării în jurnalul de activitate existent al comenzii. Dacă verificarea este indisponibilă, este cerută explicit confirmarea pornirii cu etape neverificate. Aceasta este o avertizare operațională, nu un mecanism de securitate sau o garanție tranzacțională între două utilaje: starea unei etape poate fi schimbată de un coleg după verificare.

Jurnalizarea începe în fluxul existent al operatorului; nu reprezintă o tranzacție atomică nouă împreună cu pornirea. Istoricul **configurării legăturilor** este separat, privat, cu autorul și data determinate de server, și se salvează atomic împreună cu configurația.

## Permisiuni, date și configurare

- Configurarea cere drept de editare în calendar sau în fișa comenzii. Comenzile livrate/anulate nu mai pot fi configurate.
- Citirea păstrează regulile PocketBase ale comenzii. Utilizatorii cu drept de calendar/fișă pot consulta etapele; operatorii fără aceste drepturi pot consulta numai comenzile pentru care se verifică asocierea la utilaj, inclusiv asocierea prin taguri de persoană.
- Dreptul de operare nu acordă automat drept de schimbare a dependențelor. Operatorul poate deschide detaliile în regim de citire.
- Setările sunt globale activabile din **Administrare → Funcții și automatizări → Dependențe între operații**. Oprirea ascunde comenzile și indicatoarele, suspendă verificările automate și avertizarea Start; datele salvate rămân intacte.

Configurația este păstrată în colecția privată existentă `workflow_issue_commits`: `operation-dependency:state` pentru fiecare operație, `operation-dependency:revision` și gărzi pentru comandă, `operation-dependency:event` pentru istoricul modificărilor. `POST /api/operation-dependencies` verifică autentificarea, originea, activarea funcției, permisiunile, versiunea și identitatea listei de operații.

Salvarea legăturilor nu scrie `comenzi.planificare_resurse`, deci nu suprascrie progresul, datele sau ordinea programărilor. Modificările concomitente ale progresului nu invalidează formularul; adăugarea/ștergerea ori înlocuirea unei operații cere reîncărcare. Nicio colecție, câmp, variabilă Vercel sau extensie PocketBase nouă nu este necesară față de etapele precedente.

## Limitele primei etape

Dependențele sunt între operațiile **aceleiași comenzi**. Pentru taskurile independente este necesară mai întâi legarea de o comandă. Clonarea unei operații nu copiază automat dependențele; noua operație se configurează explicit.

Identitatea este cheia operației din planificare, suplimentată cu `source_task_id` pentru operațiile provenite din taskuri. Nu sunt introduse câmpuri suplimentare în planificarea existentă. Un task înlocuit, cu alt identificator de sursă, cere reverificare; salvarea explicită poate confirma noua legătură. Pentru operațiile clasice fără identificator de sursă, cheia reprezintă operația curentă: ștergerea și recrearea sub exact aceeași cheie nu pot fi detectate retrospectiv ca două instanțe distincte. Verifică legăturile când refaci o astfel de operație. Legăturile către chei care lipsesc sunt semnalate și pot fi eliminate din editor.

Citirile sunt deduplicate pe comenzi și grupate în loturi de maximum 50. Actualizările comenzilor și tagurilor, evenimentele locale și `storage`, revenirea/focusul și verificarea la 15 secunde cât pagina este vizibilă țin indicatorii la zi. Pe alte calculatoare, modificările jurnalelor private sunt preluate prin verificarea periodică. Nu sunt expuse date financiare sau comenzile altor clienți.

Au trecut 17 teste automate selectate, inclusiv regresiile etapelor precedente. PocketBase 0.40.6 rulează local izolat: persistarea grafului, circuite, porniri anticipate, etape redeschise/lipsă/înlocuite, păstrarea planificării, roluri multiple și operatori asociați prin taguri, salvări simultane și rollback atomic la eșecul ultimei scrieri din batch. Verificările HTTP includ originea și activarea funcției. Confirmarea client acoperă renunțarea, acceptarea, indisponibilitatea, pierderea drepturilor și dezactivarea funcției.

Chrome folosește componentele reale cu servicii fictive și verifică configurarea, recuperarea după salvare eșuată, actualizarea după finalizare, păstrarea sertarului, înălțimea/culoarea calendarului, comutatorul global, renunțarea înainte de pauza automată, pornirea anticipată și jurnalul, accesul operatorului în citire și telefonul. Comparația ESLint nu introduce mesaje noi; TypeScript păstrează cele 27 de erori preexistente.

Nu s-au efectuat operațiuni în baza găzduită și nu s-a făcut deploy. Punct de revenire al codului: `Rollback/2026-11-18-operation-dependencies`; retragerea codului nu șterge legăturile, istoricul ori progresul deja salvat.
