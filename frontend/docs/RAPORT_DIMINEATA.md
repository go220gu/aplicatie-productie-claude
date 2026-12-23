# Raport de verificare locală din 23 decembrie 2026

Lucrul a rămas local, pe ramura `main`. Nu am publicat nimic, nu am făcut push
și nu am modificat bazele existente sau fișierele firmei de pe NAS.
Testele de integrare au folosit baze temporare cu date fictive în `Test_Output`.

## Tutoriale

Cele 16 ghiduri se deschid din **?** dacă funcția globală este activată.
Cele nouă ghiduri noi au în total 69 de pași. Numărul vizibil depinde de
drepturi, de ecran și de comenzile disponibile.

| Modul | Ghiduri noi |
| --- | --- |
| Hală | Ecranul principal, Proiectele mele, detaliile comenzii, pontaj |
| Relevee | Lista, fișa, formularul, cotarea fotografiei, arhiva |

În Calendar, ghidul explică acum sincronizarea livrării cu lista de comenzi
și tragerea în fereastra separată. Ghidurile se închid când apare un alt
dialog, inclusiv formularul nativ pentru semnalarea unei probleme în Hală.

## Reparații de urmărit la folosire

- Am corectat tipuri TypeScript, ordinea și dependențele hook-urilor React,
  gestionarea abonamentelor și încărcarea imaginilor.
- În ofertare, Ctrl sau Cmd plus clic pe un parametru cere confirmare înainte
  să deschidă articolul în Proiectare. Schimbările nesalvate se pot pierde.
- La transformarea în comandă fermă, aplicația verifică drepturile și numele
  folderului înainte de redenumire. Dacă redenumirea eșuează, apare un
  avertisment și comanda salvată rămâne fermă. Drive a fost simulat în teste.
- Pentru notificările din chatul sarcinilor personale, o mențiune precum
  `@Anamaria` nu mai selectează și persoana cu numele `Ana`.

## Verificări

- TypeScript și ESLint au trecut fără erori sau avertismente.
- Buildul local Next.js a trecut. Rămân avertismente pentru convenția
  `middleware` și actualizarea datelor Browserslist.
- Toate cele 733 de teste au trecut, inclusiv cele 12 pentru tutoriale.
- În Chrome izolat am parcurs cele 69 de etape la 390 × 844, 844 × 390
  și 1366 × 768. Am verificat evidențierea, poziția explicațiilor, reluarea
  și închiderea la apariția unui dialog. Niciun buton de lucru simulat
  nu s-a activat. Am folosit componentele reale de ghidare cu elemente de
  pagină și progres simulate. Pozițiile exacte în paginile cu date reale
  și pe dispozitive fizice rămân de confirmat.

Pentru o verificare manuală fără operații de producție, deschide **?** în
Hală și în Relevee, navighează cu săgețile, închide cu Escape și reia ghidul.
Parcurgerea poate salva preferința de tutorial a contului. Detaliile despre
progres și permisiuni sunt în [documentația ghidurilor](GUIDED_TUTORIALS.md).
