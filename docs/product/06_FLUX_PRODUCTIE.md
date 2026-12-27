# Producție, livrare și excepții

**Confirmat · D06–D11.** DP deține calendarul general. Workflow-ul fiecărei lucrări stabilește succesiunea departamentelor independente. Operatorul își organizează execuția în intervalul acordat.

## Lansare și planificare

- Agentul adaugă informațiile noi, numărul, termenul sau TBD, zilele lucrătoare ofertate, informațiile despre grafică, ștanțe, BT și solicitarea de postcalcul. Necesitatea BT este bifată implicit în viziunea inițială. Crearea folderelor pe server este o acțiune explicită.
- Proiectarea și DTP preiau separat. Proiectarea completează necesarul tehnic, DTP gestionează grafica, BT-ul și materialele de print. Aprovizionarea comunică acoperirea necesarului.
- Schimbarea în fișă a termenului cerut de agent nu mută automat programul. Când DP își asumă actualizarea termenului prin acțiunea dedicată, agentul primește notificare. Se păstrează istoricul.
- DP poate porni părți pregătite din lucrare. Operatorii pot reordona local și distribui verbal sau în aplicație către oamenii din hală. Propun ca depășirea intervalului ori afectarea unei dependențe să întoarcă decizia la DP.

## BT parțial

| Element | Stare | Ce poate face producția |
|---|---|---|
| Header, V3 | Aprobat | Print pentru header |
| Laterale, V2 | În revizie | Așteaptă grafica validată |
| Structură metalică | BT neaplicabil | Poate începe dacă sunt pregătite proiectul și materialele |

**Propunere.** Asociem decizia cu versiunea elementului, autorul, data, canalul și dovada. Versiunea nouă nu moștenește aprobarea veche. DP și operatorul văd exact ce este executabil. Un rezumat „1 din 2 aprobate” exclude elementele fără BT. O schimbare după lansare avertizează și persoanele care au început deja execuția. Nu tratăm confirmarea citirii ca aprobare a graficii.

## Livrare și facturare

Articolele pot fi simultan livrate, în lucru și în așteptare. De regulă, facturarea așteaptă toate livrările. Dacă intervalul este foarte mare, agentul discută cu clientul și, în practica unei firme de referință, anulează comanda inițială și o împarte în comenzi mai mici.

**Propunere pentru aplicație.** Păstrăm motivul „divizare” separat de anularea fără continuare. Agentul alege articolele și cantitățile, asociază manual identificatorii externi și verifică totalurile înainte de confirmare. Exemplarul sursă rămâne consultabil și este exclus din totalurile active. Livrările deja efectuate nu se repetă. Dacă alocarea costurilor comune nu este rezolvată, marcăm analiza incompletă. Nu declanșăm facturare externă.

**Test critic.** Din 100 produse, 65 livrate lasă 35 active. O bifă globală din calendar nu trebuie să le închidă accidental. După divizare în două comenzi de 65 și 35, raportul consolidat însumează 100. Prima păstrează livrarea, a doua păstrează operațiile rămase. Regula exactă pentru bifa globală este deschisă, Q05.

## Excepții

| Situație confirmată | Comportament propus pentru verificare |
|---|---|
| Urgență cu pași omiși | Se păstrează motivul, titularul și lista de completări restante după livrare |
| Suspendare sau anulare | Iese din programul activ. Se verifică rezervările, comenzile către furnizori și costurile suportate |
| Modificare după începere | Se înregistrează cine, când și ce a schimbat. Departamentele afectate văd noua versiune |
| Material insuficient ori resursă defectă | Incident legat de lucrare și responsabil. DP vede impactul pe termen |
| Refacere sau rebut | Cost înregistrat o singură dată, cu motiv și eventuală recuperare de la client |
| Absență sau schimb de prioritate | Responsabilul vede lucrările afectate și decide redistribuirea |
| Retur sau reclamație | Raport cu fotografii legat de comanda inițială, chiar dacă lucrarea e livrată |

[Materiale și costuri](07_MATERIALE_SI_COSTURI.md) · [Reguli de notificare](09_NOTIFICARI_SI_AUTOMATIZARI.md)
