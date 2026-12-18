# FIX: Gantt Date Alignment

## Problema
Deadline-ul din comandă (26 feb) se afișa în Gantt până pe 28 feb (+2 zile)

## Cauza
- La afișare: se adăuga +1 zi la end
- La salvare: se scădea -1 zi
- Timezone issues cu ora 12:00

## Soluție
1. Folosește `getVisualEndOfDay` (23:59) în loc de `getVisualStartOfDay + 1 zi`
2. Elimină toate `-1 zi` la salvare
3. Bara se termină exact la sfârșitul zilei deadline-ului

## Locații modificate:
- getVisualEndOfDay: nouă funcție
- Afișare: linia ~214
- Salvare parent: linia ~222, 226
- activateMachineTask: linia ~250
- clonare: linia ~261, 274
- tooltip display: linia ~291
