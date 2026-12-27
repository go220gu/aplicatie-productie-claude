# Entități și relații

Model funcțional propus. Denumirile sunt concepte de produs, fără a prescrie o migrare sau câte o colecție pentru fiecare.

| Entitate | Ce identifică | Sursa și relațiile |
|---|---|---|
| Client | Beneficiarul comercial | Poate avea agenți, contacte, locații și istoric |
| Cerere | O solicitare de la client | Are unul sau mai multe tipuri de serviciu, articole și responsabilități |
| Articol | Produs sau serviciu cerut | Poate avea alternative, cantități, elemente grafice și tranșe de livrare |
| Variantă | O soluție tehnică alternativă | Aparține articolului. Două variante simultane pot avea costuri diferite |
| Estimare | Calcul pentru o soluție | Păstrează materiale, procese, unități, curs, ipoteze și eventuale pierderi |
| Revizie de ofertă | Conținutul comercial transmis la un moment dat | Selectează articole și variante. Păstrează prețuri, termen ofertat și documentul trimis |
| Comandă fermă | Angajamentul executat | Poate exista fără ofertă locală. Cheia internă rămâne distinctă de numărul iBee |
| Responsabilitate | Partea de lucru preluată | Leagă lucrare, departament, persoană și stare. Aceeași persoană poate avea două responsabilități |
| Operație | Un pas executabil | Are departament și eventual dependențe. Același departament poate reveni în alt pas |
| Element BT | O aprobare de bun de tipar | Leagă elementul grafic, versiunea și decizia |
| Necesar / alocare | Cantitatea cerută și partea destinată unei lucrări | O achiziție deservește mai multe necesare. Un necesar poate fi acoperit din mai multe surse |
| Mișcare de stoc | Intrare, ieșire, retur sau corecție | Identifică materialul, cantitatea, unitatea, sursa și momentul |
| Livrare | Cantitatea predată | Poate cuprinde părți din mai multe articole și o destinație |
| Postcalcul | Comparația dintre estimat și realizat | Implicit pe comandă. Specifică sursele de cost și ce lipsește |

## Distincții confirmate

- **Alternativă, revizie, repetare.** Alternativele coexistă. După acceptare parțială, agentul revizuiește oferta. O revenire ulterioară a clientului deschide o ofertă nouă pe baza istoricului.
- **Departamente independente.** Relația persoană–departament admite mai mulți responsabili în ambele direcții. Ordinea de execuție se definește prin operații, fără o ierarhie fixă de departamente.
- **Atribuire versus execuție.** Preluarea de către departament și distribuirea către un executant din hală sunt operații distincte.
- **Valori istorice.** Prețul utilizat la ofertare și costul din producție au surse și date diferite.

## Reguli propuse de integritate

1. Păstrăm identități stabile la redenumire. Numărul extern se interpretează în contextul firmei și sistemului sursă.
2. O revizie transmisă rămâne reproductibilă după modificarea catalogului. O comandă importată se poate asocia manual cu revizia corectă.
3. O reluare a aceleiași operații după o eroare de rețea nu dublează comanda, recepția sau confirmarea.
4. La divizare, cantitățile transferate pe articol se conservă. Fiecare livrare și fiecare cost contează o singură dată în totalurile consolidate.
5. Fiecare schimbare importantă păstrează autorul, momentul, obiectul, valorile relevante anterioare și noi, plus motivul unei excepții.
6. Rapoartele financiare arată baza calculului. Un consum urmărit exclusiv pe comandă nu permite prezentarea unei marje certe pe articol.

**Deschis.** Granularitatea minimă a responsabilităților când același departament intervine de două ori, politica de repartizare a costurilor comune și legătura cu echipele de pontaj. O campanie părinte este o opțiune viitoare, nu o cerință pentru comanda simplă.
