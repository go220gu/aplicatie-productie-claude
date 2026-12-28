# Audit funcțional static · 27 decembrie 2026

**Perimetru.** Copia locală de lucru, cu baza Git `dfdceab` și modificările locale existente înaintea documentării. Inventarul cuprinde 56 de fișiere `page.tsx` și 50 de fișiere `route.ts` în frontend/app, 93 de fișiere de test `*.test.mjs` în frontend/scripts și 105 fișiere în pb_migrations. Numărul de fișiere nu măsoară acoperirea testelor.

Am urmărit selectiv traseele de date și punctele de integrare relevante pentru deciziile din [registru](13_REGISTRU_DECIZII.md). Constatările sunt despre cod și documentație. Nu am interogat instanța firmei, nu am validat regulile instalate, nu am rulat aplicația și nu am executat testele în această etapă. Un fișier local poate să lipsească din versiunea publicată.

**Legendă.** „Existent” desemnează un mecanism identificat. „Parțial” indică o diferență față de obiectiv. „De demonstrat” indică lipsa unei dovezi suficiente în traseele citite, fără a declara că implementarea lipsește din întregul produs.

## Harta implementării observate

```mermaid
flowchart TD
  UI[Pagini și componente Next.js] --> SDK[Client PocketBase din browser]
  UI --> API[Rute API Next.js]
  API --> Servicii[Servicii și verificări de acces]
  Servicii --> PB[(PocketBase)]
  SDK --> PB
  PB --> Hook[Extensie conturi dacă este instalată]
  PB --> SMTP[SMTP configurat pe instanță]
  Comenzi[Stare comandă] --> Calendar[Bife și culoare în calendar]
  Comenzi --> Dashboard[Liste de atenție]
  Comenzi --> Aprov[Necesar pe comandă]
  Aprov --> Receptii[Recepții]
  Receptii --> Stoc[Transfer în stoc]
```

Primele legături arată componente tehnice. Ultimele arată relații funcționale observate. Nu toate scrierile din browser trec prin API-ul Next.js. O regulă aplicată numai într-o pagină nu dovedește protecția celorlalte căi.

## Inventar și diferențe

| Zonă | Dovezi locale | Situație și următoarea probă |
|---|---|---|
| Conturi și e-mail | [Cont](../../frontend/app/cont/page.tsx), [serviciu](../../frontend/lib/server/accountMail.ts), [hook](../../frontend/deploy/pocketbase/account_mail.pb.js) | Existent. Șabloanele și expeditorul sunt comune instanței. Verificarea istorică a fluxului real nu dovedește instalarea ultimei variante a extensiei pentru confidențialitate |
| Roluri | [Permisiuni](../../frontend/hooks/usePermissions.ts), [recepții](../../frontend/lib/server/procurementReceiptsService.ts) | Parțial. În interfață, administratorul primește editare. În serviciul de recepții există o verificare proprie. Trebuie probată separarea accesului financiar în fiecare cale, S10 |
| Departamente | [Echipă](../../frontend/lib/teamMachines.ts), [pontaj](../../frontend/app/admin/departments/page.tsx), [etichete](../../frontend/lib/quickTags.ts) | Parțial. Alocări directe și etichete asociate, separat de apartenența la echipe și programe. Inventariem corespondențele înainte de migrare, Q10 |
| Cereri și preluare | [Probleme](../../frontend/lib/server/workflowIssuesService.ts), [lista de comenzi](../../frontend/lib/orderListModel.ts) | De demonstrat. Preluarea unei probleme are titular și moment. Pentru S2 trebuie preluări independente pe departament și lucrare |
| Articole și variante | [Editor](../../frontend/app/comenzi/%5Bid%5D/estimari/page.tsx), [tipuri](../../frontend/lib/estimateTypes.ts) | Existent pentru estimări. Citește estimari_articole, estimari, materiale, formate și procese_definitii. Verificăm dacă o ofertă transmisă rămâne reproductibilă în S3 |
| Ofertare și import | [Transfer cotație](../../frontend/lib/quickQuoteOrder.ts), [extensie](../../frontend/public/downloads/ibee-extension/citire.js), [PDF](../../frontend/components/pdf/StandardQuotePDF.tsx) | Parțial. Există transfer de ciornă, identificare iBee și export. Legătura manuală cu revizia acceptată și prevenirea dublării trebuie probate |
| Comenzi și tranșe | [Fișă](../../frontend/app/comenzi/%5Bid%5D/page.tsx), [stări](../../frontend/lib/orderDelivery.ts) | Parțial. Fișa păstrează tranșe. O dată ori un termen în tranșe nu demonstrează soldul pe articole și conservarea valorilor la divizare, S8 |
| Calendar | [Sincronizare](../../frontend/lib/calendarDelivery.ts), [schimbare de stare](../../frontend/lib/calendarOrderStatus.ts) | Existent. Starea comenzii influențează intrările legate, inclusiv în alte săptămâni. Releveele și sarcinile independente sunt excluse. Verificăm livrarea parțială și revenirea după scrieri incomplete |
| Workflow | [Editor vizual](../../frontend/docs/VISUAL_WORKFLOWS.md), [serviciu](../../frontend/lib/server/workflowsService.ts) | Existent pentru operații și dependențe. Probăm limitele reordonării locale și repetarea unui departament, S5 |
| BT și revizii | [Repere](../../frontend/lib/progressMilestones.ts), [confirmări](../../frontend/lib/server/productionConfirmationsService.ts), [revizii](../../frontend/lib/server/productionRevisionsService.ts) | Parțial. Reperul DTP „Primit BT” și confirmările de producție nu dovedesc singure aprobarea unei versiuni grafice. S4 cere asociere la element |
| Operator și Hală | [Operator](../../frontend/app/operator/page.tsx), [operații Hală](../../frontend/lib/server/halaOperationsService.ts) | Existent. Păstrăm modul verbal și testăm atribuirea individuală opțională, inclusiv schimbul de responsabil |
| Aprovizionare | [Salvare](../../frontend/lib/server/aprovizionareSave.ts), [facturi](../../frontend/lib/server/procurementInvoicesService.ts), [transfer](../../frontend/lib/server/procurementStockTransfer.ts) | Parțial. Există componente pentru recepții și stoc. Urmărim o singură achiziție prin necesare multiple și recepții parțiale, S6 |
| Magazie | [Formate](../../frontend/lib/magazieFormate.ts), [prețuri](../../frontend/lib/aprovizionareFormatPrice.ts), [rezervări](../../frontend/lib/server/stockReservationsService.ts) | Existent pentru normalizare, conversie și rezervare. Testăm diferența dintre cantitatea disponibilă și forma fizică utilizabilă |
| Postcalcul | [Estimări](../../frontend/docs/ESTIMATE_WORKSPACE.md), [transfer recepții](../../frontend/docs/RECEIPTS_TO_STOCK.md) | De demonstrat. Legătura dintre estimarea acceptată, costul ieșirii, retururi, refaceri și raportul final este proba S7 |
| Dashboard | [Clasificări](../../frontend/lib/dashboardAttention.ts), [interfață](../../frontend/components/DashboardAttention.tsx) | Parțial. Liste comune pentru întârzieri, probleme, prețuri și aprovizionare. Funcția distinge comenzi și linii de necesar. Verificăm unitatea fiecărui indicator |
| Notificări | [Centru](../../frontend/lib/server/notificationCenterService.ts), [reguli vechi](../../frontend/lib/server/legacyNotificationRule.ts), [documentație](../../frontend/docs/NOTIFICATION_CENTER.md) | Existent. Coexistența mecanismelor cere testarea dublurilor și a diferenței între citire, confirmare și rezolvare |
| Transport și teren | [Program](../../frontend/lib/transportProgram.ts), [relevee](../../frontend/lib/server/surveyJobsService.ts), [transport](../../frontend/docs/TRANSPORT_WORKFLOW.md) | Existent pentru program zilnic, hartă și relevee. De probat legătura dintre destinație, articolele livrate și cantitățile rămase |
| Funcții opționale | [Dependențe](../../frontend/lib/appFeatures.ts), [persistență](../../frontend/lib/server/appFeaturesService.ts) | Existent. Funcțiile declară dependențe. Serviciul folosește workflow_issue_commits pentru stare. Verificăm ce rămâne necesar când un modul este ascuns, S11 |
| Instalare | [Setup](../../frontend/app/setup/page.tsx), [conexiune](../../frontend/lib/pocketbase.ts) | Parțial. Pagina curentă deservește stația de lucru. Clientul are o destinație de rezervă specifică instalării existente. Înaintea unui pilot extern trebuie eliminată dependența implicită și probată izolarea, S12 |

## Riscuri de tratat în ordine

1. **Înaintea instalării la altă firmă.** O configurație lipsă poate selecta serverul implicit. Într-un mediu izolat, lipsa adresei trebuie să solicite configurare, fără trafic către firma originară. Verificăm și furnizorii de fișiere, SMTP și integrările.
2. **Înaintea expunerii datelor sensibile.** Inventariem separat drepturile din interfață, rutele Next.js, serviciile cu acces tehnic și regulile PocketBase. Verificăm cu roluri limitate fișiere, extinderi de relații, exporturi și notificări. Nu deducem accesul efectiv din numele rolului.
3. **Înainte de unificarea departamentelor.** Comparăm identificatorii și denumirile din global_tags, users, relațiile de pontaj și planificare. Raportăm coliziunile fără corecții automate.
4. **Înainte de livrare parțială.** Sincronizarea actuală poate salva statusul, dar raporta bife neactualizate. Definim cum se recalculează starea și cum se reia sincronizarea la eroare.
5. **Înainte de rating financiar.** Reconstituim exemplele S6–S9 și deosebim costul documentat de cel provizoriu. Nu evaluăm profitabilitatea pe baza exclusivă a recepțiilor.

## Dovezi necesare pentru următorul audit

- Compararea unui export autorizat și curățat de date sensibile cu [migrările](../../pb_migrations), [schemele pe module](../../pocketbase) și [schema de produse](../../pocketbase-schema). Aceste foldere nu constituie o copie verificată a configurației active.
- Reproducerea în mediu izolat a traseelor din [roadmap](11_ROADMAP_1.0.md), cu date fictive, capturi și rezultate. Puncte de pornire în [testele existente](../../frontend/scripts) sunt calendar-status-sync, order-delivery, procurement-receipts, receipt-stock-transfers, stock-reservations, account-mail și app-features.
- Separarea rezultatelor validate de utilizator în activitatea curentă de rezultatele automatizate. Conform V4, calendarul, lista de comenzi, operatorul și aprovizionarea sunt deja utilizate în lucru real.
