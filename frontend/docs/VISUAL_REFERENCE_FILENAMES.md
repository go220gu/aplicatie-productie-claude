# Denumirile referințelor vizuale

PocketBase folosește un nume tehnic unic pentru fișierul stocat. Numele ales de utilizator se păstrează separat în `comenzi_simulari.nume_original` și este folosit în listă, previzualizare, export și descărcare.

În schema existentă în backup-urile proiectului acest câmp lipsește. Pentru o instanță cu aceeași schemă:

1. În PocketBase, deschide **Collections → comenzi_simulari** și editarea colecției.
2. Adaugă un câmp de tip **Text**, numit exact `nume_original`.
3. Lasă **Required** dezactivat și limita maximă goală (fără limită) sau minimum 1024 de caractere.
4. Salvează colecția. Nu schimba regulile API sau câmpul `imagine` și nu șterge date.

Uploadurile viitoare completează automat câmpul. Pentru fișierele vechi fără acest câmp, aplicația poate elimina sufixul tehnic cunoscut, dar nu poate reconstrui exact caracterele schimbate de server. Pentru acestea se poate completa manual `nume_original` sau reîncărca fișierul original.

Descărcarea din previzualizare folosește un URL temporar local de tip blob, astfel încât browserul să respecte denumirea originală chiar dacă PocketBase este pe alt domeniu. Nu se introduc chei sau drepturi suplimentare de acces.
