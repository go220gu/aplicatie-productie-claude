# Data livrării — configurare fără import sau ștergeri

În PocketBase Admin:

1. Collections → **comenzi** → Edit collection (rotița).
2. Adaugă un câmp de tip **Date**, cu numele exact **`livrata_la`**.
3. Lasă **Required** dezactivat, fără valoare implicită. Salvează colecția.

Nu crea o colecție nouă, nu schimba regulile și nu importa o schemă parțială peste colecția existentă.

Data se înregistrează la trecerea unei comenzi din aplicație într-un status complet livrat, în aceeași cerere cu statusul. Editările ulterioare nu schimbă data. Livrarea parțială nu încheie termenul. Dacă o comandă se redeschide și apoi este livrată din nou, se înregistrează noua dată. Modificările făcute direct în PocketBase sau prin aplicații externe nu trec prin acest mecanism.

Comenzile deja livrate nu primesc retroactiv data de azi sau `updated`: data lor rămâne necunoscută (`—`) până la o completare verificată. Fără câmpul necesar, aplicația oprește o nouă marcare ca livrată și explică ce lipsește, pentru a nu pierde data în tăcere.

## Verificare locală

`node --test scripts/order-delivery.test.mjs` din `frontend`. Testele pornesc o bază PocketBase izolată pe 127.0.0.1:8273; nu ating baza găzduită.

## Arhivare

În aceeași colecție **comenzi**, adaugă și un câmp **Date**, cu numele exact **`arhivata_la`**, opțional, fără valoare implicită. Nu este necesară o colecție nouă sau un import. Păstrează regulile existente de acces. **Batch Web API** trebuie să fie activat pentru operațiile în loturi; dacă l-ai activat pentru probleme/notificări, nu trebuie activat din nou.

Nu se arhivează automat nicio comandă. În lista de comenzi:

1. Intră în tabul **Livrate** (taburile personalizate existente pentru livrate rămân păstrate). Bifează comenzile individual sau folosește **Selectează pagina**.
2. Apasă **Arhivează selectate**. Pentru întregul rezultat al filtrării/căutării există acțiunea separată **Arhivează toate rezultatele**. Aplicația cere confirmarea numărului exact înainte de prima modificare.
3. Pentru căutare în ambele categorii, în tabul Livrate bifează **Include arhiva** și caută după număr, client sau titlu. **Căutare avansată** caută și în descriere, articole și căile de fișiere. Căutarea se face în baza de date, nu doar în cele 50 de rezultate vizibile.
4. Tabul **Arhivă** arată doar comenzile arhivate. Poți căuta aici, deschide comenzile și folosi **Restabilește selectate** sau **Restabilește toate rezultatele**. Restabilirea le readuce în Livrate; nu le schimbă statusul în producție.

Acțiunile de arhivare/restabilire sunt vizibile utilizatorilor cu permisiune de editare a listei de comenzi și folosesc sesiunea lor PocketBase, fără privilegii suplimentare. Permisiunile din PocketBase rămân decisive. La o eroare, loturile deja confirmate rămân salvate; lista poate fi actualizată și operația reluată. Rearhivarea unei comenzi deja arhivate nu îi rescrie data.

O comandă complet livrată poate fi arhivată. Livrarea parțială rămâne activă. Dacă o comandă arhivată este redeschisă prin aplicație, marcajul de arhivare se elimină în aceeași cerere cu noul status. Data livrării anterioare se păstrează până la o nouă livrare. Chiar și o redeschidere făcută extern, care lasă marcajul de arhivare vechi, nu ascunde comanda din lista activă.

**Efect asupra performanței:** lista obișnuită descarcă numai comenzile care nu sunt complet livrate. Livrate, Arhivă și taburile personalizate care includ explicit statusuri de livrare sunt paginate pe server, câte 50 de înregistrări. Contoarele pentru taburile active reutilizează datele deja încărcate; cele pentru istoric cer numai totalul și un ID. PDF-ul listei interoghează separat rezultatele necesare exportului, până la limita aleasă, inclusiv dincolo de prima pagină. Reordonarea manuală a rândurilor este rezervată listei active; în istoric se folosesc sortările din bază. Drag-and-drop din lista încorporată în calendar rămâne disponibil.

Arhivarea este logică: nu șterge și nu mută înregistrări, fișiere, facturi, programări sau relații și nu micșorează fizic baza de date. Căutarea universală existentă continuă să poată găsi comenzile arhivate. Nu apar rute Vercel sau cronuri noi pentru arhivare. Fără câmpul `arhivata_la`, istoricul rămâne accesibil, dar acțiunile de arhivare sunt dezactivate și se afișează instrucțiunea de configurare. Fără `livrata_la`, istoricul se sortează implicit după creare; marcarea unei noi livrări necesită totuși câmpul explicat mai sus.

## Teste pentru arhivare

`npm run test:order-history` din `frontend`. Testele pornesc baze PocketBase izolate pe 127.0.0.1:8273 și :8274. Verifică paginarea, căutarea dincolo de prima pagină, accesul nativ, arhivarea/restabilirea, păstrarea căilor și datelor și redeschiderea atomică. Nu citesc `.env` și nu ating baza găzduită.
