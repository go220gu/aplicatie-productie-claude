# Categorii și subcategorii în magazie

Categoriile sunt afișate ca arbore, în navigația din stânga și în lista principală. O categorie părinte este inițial închisă. Apăsarea săgeții sau a numelui o extinde, iar subcategoriile apar în interior, cu indent și linie verticală de ghidaj. Fiecare nivel poate fi extins separat.

În navigație, alegerea unei categorii o selectează și o deschide. Apăsarea din nou a categoriei părinte selectate o închide. Butonul „Toate categoriile” revine la categoriile principale. Pe telefon, același arbore este disponibil în zona pliabilă de categorii.

Căutarea deschide ramurile care conțin rezultate, inclusiv părinții. „Deschide toate” și „Închide toate” păstrează funcțiile existente. Ultima stare de afișare se păstrează în sesiune. Paginarea se aplică rădăcinilor afișate; subcategoriile nu sunt separate de părinții lor pe pagini diferite.

Materialele atribuite direct unui părinte apar separat de materialele din subcategoriile sale. Numărul de lângă categorie include întreaga ramură. Selecția multiplă, editarea, exportul de inventar și selectoarele de destinație rămân disponibile. În formularele de adăugare, mutare și inventar, selectoarele păstrează căile complete ale categoriilor.

Nu sunt necesare câmpuri PocketBase suplimentare. Se folosește relația `categorii_materiale.parent_id` adăugată în etapa anterioară. Nu se modifică materialele, stocurile sau relațiile din baza de date.

Punct de revenire: `Rollback/2026-11-25-warehouse-category-tree`.
