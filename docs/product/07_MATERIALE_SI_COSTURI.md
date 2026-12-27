# Materiale, stocuri și postcalcul

**Confirmat · D12–D14.** Aprovizionarea repartizează achizițiile comune după necesar. Operatorul și aprovizionarea confirmă împreună consumul. Evidența implicită este pe comandă. Pentru stoc se folosește de regulă prețul mediu. Coeficientul de costuri indirecte este opțional.

## Fișa materialului și formatele

Propunem căutare după material, cu destinațiile fizice subordonate. Pentru fiecare material separăm unitatea de bază, forma de cumpărare, forma fizică în stoc și unitatea de utilizare. Conversia trebuie să includă unitățile, factorul și precizia. Păstrăm parametrizarea existentă până la verificarea compatibilității.

**Exemplu.** Forex de 5 mm, 40 lei/m². O placă de 2050 × 3050 mm are 2,05 × 3,05 = 6,2525 m² și costă 250,10 lei. Două resturi cu aceeași suprafață totală nu sunt automat o placă utilizabilă. Pentru debitare contează dimensiunile, orientarea și încadrarea.

## De la estimare la consum

| Pas | Cine | Rezultat |
|---|---|---|
| Devizare | Agent, DTP, proiectant sau DP | Necesar net, unități, pierdere estimată și preț la ofertare |
| Necesar pentru producție | Departamente tehnice | Cantități actualizate după varianta acceptată |
| Verificare și rezervare | Aprovizionare | Stoc acoperitor, lipsuri, formate și materiale de comandat |
| Achiziție comună | Aprovizionare | Linii către furnizor, cu destinații pe lucrări și rezervă |
| Recepție parțială sau totală | Persoana desemnată de firmă | Cantități efectiv primite, factura disponibilă și stocul înregistrat |
| Consum | Operator și aprovizionare | Cantități folosite, rebuturi și retururi. Propun ca operatorul să confirme realitatea fizică, iar aprovizionarea să verifice diferențele |
| Postcalcul | Aprovizionare, la cererea vânzărilor sau DP | Raport al consumului și diferențelor față de oferta acceptată, când aceasta există |

**Reguli propuse pentru reconciliere**

- Rezervarea reduce disponibilul. O singură operațiune contabilizează ieșirea fizică. Dacă recepția este transferată ulterior, repetarea transferului nu dublează stocul.
- Pentru 5 + 8 + 3 plăci necesare și 20 primite, alocarea sugerată este 5, 8, 3 și 4 în stoc general. La recepția a doar 12, aprovizionarea alege prioritatea. Restul necesarului rămâne vizibil.
- Pentru 12 plăci predate, 9 bune, una rebutată și 2 returnate, consumul total imputabil este 10. Dacă rebutul este deja inclus în consum, nu îl adăugăm iar.
- Dacă necesarul provine din încadrare și include resturile, nu aplicăm încă o dată procentul de pierdere. Un supliment cumpărat preventiv rămâne stoc până la utilizare.
- Materialul cumpărat direct pentru comandă poate folosi costul achiziției asociate. Pentru consumul general propunem media ponderată la momentul ieșirii. Alegerea exactă rămâne deschisă, Q06.

## Exemplu de postcalcul verificabil

Ofertă de 10 plăci × 100 lei. Furnizorul livrează 12 × 110 lei. Se folosesc 10, două intră în stoc general.

| Indicator | Valoare |
|---|---:|
| Estimat | 1.000 lei |
| Achiziționat | 1.320 lei |
| Consum efectiv | 1.100 lei |
| Stoc rămas | 220 lei |
| Abatere din preț | +100 lei |
| Abatere din cantitate | 0 lei |

Pentru aceeași unitate și monedă, descompunerea propusă este `Q estimată × (P real − P estimat)` plus `P real × (Q reală − Q estimată)`. Pentru materiale suplimentare, omisiuni și retururi arătăm linii distincte. O factură lipsă lasă costul provizoriu. O factură primită ulterior impune o corecție urmărită.

**Media ponderată propusă.** 10 bucăți la 30 lei plus 20 la 40 lei dau 1.100 / 30 ≈ 36,67 lei pe bucată. Păstrăm precizia internă, rotunjim pentru afișare. O recepție nouă nu rescrie postcalculul deja confirmat.

## Manoperă și rezultat

Procesele pot fi tarifate la operație, m², oră × număr de persoane, sumă fixă sau procent estimat. Separăm tariful facturat de costul intern. Pentru procent documentăm baza. Un coeficient indirect inactiv nu generează costuri.

Fără deviz inițial, raportăm consumul real. Cu date doar despre materiale, afișăm abaterea materialelor. Un calificativ de profitabilitate necesită prețul de vânzare și o bază de cost suficientă. Pragurile și criteriul de completitudine sunt deschise, Q07. La repetarea unui articol dintr-o lucrare mai mare, raportul inițial este explicit la nivel de comandă.
