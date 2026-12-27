# Traseu propus spre 1.0

**Spre validare.** Obiectivul propus este ca o firmă pilot să parcurgă o lucrare completă și să își poată recupera datele fără modificări manuale de cod sau structură PocketBase în activitatea curentă. Ordinea de mai jos exprimă dependențe. Nu este un calendar de livrare sau o promisiune contractuală.

| Etapă | Livrabil demonstrabil | Condiție de ieșire |
|---|---|---|
| 0. Referință | Inventarul versiunii locale, al versiunii publicate, extensiilor și schemelor autorizate | Diferențe documentate, teste de bază pe date fictive, restaurare probată separat |
| 1. Identități și acces | Departamente independente, membri, responsabilități și drepturi | Un cont cu două roluri și doi operatori pe schimburi lucrează fără dublări sau acces neautorizat |
| 2. Cerere minimală | Formă scurtă, atribuire, preluare, clarificare, listă filtrată | S1 și S2, inclusiv preluarea concurentă. Prima componentă de dashboard folosește lista reală |
| 3. Ofertare | Variante existente, revizii, acceptare, conversie și asociere iBee | S3. Prețurile istorice se reproduc după schimbarea catalogului |
| 4. Producție | BT pe element, dependențe, program general și organizare locală | S4 și S5. Calendarul și modul Operator își păstrează traseele uzuale |
| 5. Materiale | Necesar, rezervare, recepții comune, consum, retur, costuri | S6 și S7. Totalurile se reconciliază inclusiv la repetarea unei salvări |
| 6. Livrare și analiză | Tranșe, transport, divizare, postcalcul și completări restante | S8 și S9. Nicio dublare de cantități, venituri ori costuri |
| 7. Experiență completă | Dashboard pe rol, notificări, pontaj, tutoriale și interfață comună | S10. Un coleg nou finalizează scenariul rolului lui fără ghidare permanentă |
| 8. Instalare și pilot | Configurare inițială, import, licențiere, actualizare și revenire | S11 și S12. Pentru fiecare mod oferit comercial există probă de instalare și restaurare |

Accesul, trasabilitatea, modularitatea și testele se verifică în fiecare etapă. Începem din etapa 0 probele de instalare izolată. Nu amânăm până la lansare verificarea dependențelor de Flash Production.

## Scenarii de acceptare propuse

| ID | Probă pe date fictive | Rezultat observabil |
|---|---|---|
| S1 | Agentul calculează direct două bannere | Trimite o ofertă fără a inventa un proiectant, un furnizor sau un BT la ofertare |
| S2 | Proiectare + DTP, două persoane preiau simultan proiectarea, lipsește o dimensiune | Un singur titular pe aceeași responsabilitate, DTP independent, răspunsul revine la solicitant |
| S3 | V1 cu 5 articole, V2 cu 3, import iBee, revenire pentru celelalte 2 | O singură comandă inițială, ambele versiuni consultabile, oferta nouă are referință corectă |
| S4 | Două grafici, una aprobată, una în revizie, structură fără BT | Print doar pentru elementul aprobat. Revizia nouă nu folosește aprobarea veche |
| S5 | Operatorul mută o lucrare, apoi solicită depășirea intervalului | Mutarea locală permisă în limite. Excepția ajunge la DP. Termenul cerut de agent nu mută calendarul |
| S6 | Necesar 16, comandat 20, primite întâi 12 și apoi 8 | Priorități alese de aprovizionare, 16 alocate și 4 libere după recepția completă |
| S7 | 12 plăci cumpărate la 110 lei, 10 consumate, 2 returnate | Cost 1.100 lei, stoc 220 lei, diferență de preț 100 lei față de devizul de 1.000 lei |
| S8 | 65 din 100 livrate, apoi divizare | Rest de 35, istoric consultabil, sursa nu dublează totalurile la consolidare |
| S9 | Urgență fără deviz, refacere și livrare | Restanța rămâne vizibilă, rebutul se numără o dată, nu se inventează o marjă |
| S10 | Delegare expirată, lucrare confidențială, destinatar cu rol dublu | Acces respins inclusiv direct, sumar fără date sensibile, notificare unică pentru același eveniment |
| S11 | Firmă cu calendar și operator, fără SMTP, magazie sau ofertare | Poate crea, planifica și închide o comandă fără pași ascunși obligatorii |
| S12 | Instalare curată, actualizare, restaurare pe alt calculator | Firma, drepturile, atașamentele, istoricul și totalurile se regăsesc. Nicio conexiune implicită la firma de referință |

**Prima demonstrație recomandată.** S2 cu un agent, două conturi eligibile și o singură cerere. Verificăm împreună titularul, validarea pe server, răspunsul la clarificare și actualizarea indicatorilor. Acest traseu mic testează cele mai importante relații înainte de a investi în întregul dashboard.

**Dovada fiecărei probe.** Versiune, mediu izolat, rol, date de intrare, rezultat așteptat, rezultat observat și problemă rămasă. Scenariile de mai sus nu au fost executate în această etapă de documentare.
