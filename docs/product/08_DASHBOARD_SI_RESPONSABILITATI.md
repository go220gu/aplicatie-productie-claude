# Dashboard și responsabilități

**Confirmat · D06, D08, D17.** Ecranul de dimineață trebuie să arate ce a rămas de ieri, ce urmează azi, ce întârzie și cine așteaptă un răspuns. Utilizatorii își aleg componentele. Operatorul și personalul din hală își păstrează modurile de lucru dedicate.

## Configurații inițiale după rol

| Rol | Conținut solicitat |
|---|---|
| Administrator | Componente din celelalte roluri, sănătatea instalării și analizele autorizate |
| Vânzări | Comenzile mele active, cererile mele, ofertele trimise, clienți și prețuri proprii, stocuri, prețuri de listă, produse repetabile, postcalcul, sarcini personale |
| Proiectare | Cereri și comenzi disponibile pentru preluare, cereri și comenzi proprii, magazie, prețuri, postcalcul și sarcini |
| DTP | Aceleași selecții pentru DTP. Propun evidențierea aprobărilor BT restante |
| DP | Comenzi în producție, programul editabil al zilei pe departament, pontaj, aprovizionare în curs, transporturi, sarcini |
| Aprovizionare | Necesare active, materiale așteptate și recepții, cereri de preț, magazie, prețuri, sarcini și transporturi |
| Operator | Modul Operator, cu departamentele accesibile |
| Producție hală | Modul Hală și acces rapid la pontaj |

**Propunere.** O bibliotecă comună de componente și selecții salvate. Utilizatorul poate ascunde, ordona și restaura componentele permise. Un filtru poate alimenta un tab și un indicator. Ambele folosesc aceeași selecție și aceleași drepturi.

## Exemplu pentru un cont Proiectare + DTP

Comanda A cere ambele departamente. Mihai a preluat proiectarea. DTP nu are responsabil. Comanda B este atribuită direct lui Mihai la DTP.

| Selecție | Rezultat așteptat |
|---|---|
| Proiectare, ale mele | A |
| DTP, de preluat | A |
| DTP, ale mele | B |
| Toate comenzile mele | A, B |
| După ce Mihai preia și DTP pe A | 2 comenzi distincte, 3 responsabilități |

Fiecare indicator precizează ce numără. Preluarea simultană de către doi colegi produce o singură atribuire pentru aceeași parte de lucru. Celălalt vede titularul actual. Preluarea nu se confundă cu terminarea.

## Acțiunile mele · propunere

O acțiune derivă dintr-o obligație concretă, cum ar fi răspunsul la clarificare, completarea prețului, aprobarea unei excepții sau reconcilierea consumului. Păstrează legătura spre sursă, responsabilul, termenul și starea. Se închide la rezolvarea sursei. Citirea mesajului nu închide obligația. Sarcinile personale create manual rămân independente.

**Cazuri speciale.** Schimbarea titularului scoate acțiunea din coada anterioară. Concediul solicită o decizie de înlocuire. O livrare elimină lucrarea din indicatorii activi, dar lasă vizibile postcalculul solicitat și datele urgente restante. Pontajul individual poate deveni o componentă compactă. Eliminarea paginii separate rămâne de decis.
