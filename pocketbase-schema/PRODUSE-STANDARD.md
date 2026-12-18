# Produse standardizate — instalare

Codul frontend este implementat la `/produse-standard`. Baza PikaPods nu a fost modificată.

## Instalarea colecțiilor pe PikaPods

Varianta simplă este importul din interfața PocketBase:

1. Intră în panoul PocketBase ca **superuser**.
2. Deschide **Settings → Import collections** și selectează `pocketbase-schema/produse-standard.json`.
3. Importă cele două colecții noi: `produse_standard` și `oferte_standard`. **Lasă dezactivată opțiunea de ștergere a colecțiilor care lipsesc din import** (`deleteMissing` / „Delete missing collections”). Fișierul conține numai colecțiile noi.
4. În aplicație, la **Administrare → Utilizatori → Roluri**, acordă acces la **Produse standardizate** rolurilor dorite: vizualizare sau editare. Conturile cu rolul `admin`, inclusiv cele cu mai multe roluri, au acces implicit.
5. Reîncarcă aplicația. Noua categorie apare în sidebar și poate fi reordonată, ascunsă sau asociată unei scurtături din personalizarea existentă.

Alternativ, pentru o instalare administrată prin migrații, este pregătit `pb_migrations/1793100000_created_standard_products.js`. Folosește **o singură variantă de instalare**: import sau migrație. Migrația nu trebuie aplicată peste colecții deja create prin import. Nu copia și nu rula automat toate migrațiile istorice ale proiectului pe serverul existent.

Schema folosește colecțiile deja existente `users` (ID `_pb_users_auth_`) și `role_permissions` cu câmpurile `role_id`, `role_name`, `permissions`. Utilizatorii au câmpul multi-select `roluri`. Dreptul nou este `permissions.produse_standard`. Verificarea rolurilor se face și în regulile API, nu numai în interfață. Un cont recunoscut ca administrator numai prin fallback-ul istoric al frontend-ului (de exemplu adresa email) trebuie să primească explicit rolul `admin` pentru accesul API.

## Utilizare

- Definește produsul, categoria, SKU-ul opțional și descrierea comercială.
- Cantitățile din materiale / procese / ambalare se referă la **cantitatea de referință** a produsului.
- Un cost bifat **Fix / lot** se aplică o dată pe poziția din ofertă. Restul se scalează proporțional cu tirajul.
- Materialele și formatele preiau prețurile disponibile din magazie. Un preț explicit pe format are prioritate; altfel se folosește prețul materialului × factorul de conversie. Prețurile salvate în produs sunt păstrate până la o editare explicită.
- Costurile în RON/EUR sunt convertite la cursul introdus. **Adaosul este procent peste cost**, nu marjă din prețul de vânzare. Prețul unitar este rotunjit la două zecimale.
- Încarcă până la 8 imagini JPG / PNG / WebP, maximum 8 MB fiecare. Prima este coperta. Primele trei sunt incluse în ofertă.
- **Ofertează** pregătește oferta cu produsul ales. Poți adăuga și alte produse, alege cantități, edita specificațiile comerciale, prețurile, reducerile, termenul, plata și cota TVA aplicabilă.
- Modificarea cantității recalculează prețul din consum. Ajustează manual prețul după alegerea cantității. Schimbarea monedei convertește prețurile curente; schimbarea cursului poate fi urmată de „Recalculează din consum”.
- **Salvează și exportă PDF** păstrează atât datele comerciale, cât și documentul PDF original în `oferte_standard`. Oferta poate fi descărcată ulterior din „Oferte salvate”.
- Fiecare PDF conține un centralizator și fișe cu imagini și specificații pentru produsele ofertate. **Nu include consumuri, costuri interne sau adaosul.** Imaginile și fonturile sunt încorporate în PDF. Modificarea produsului sau eliminarea unei fotografii nu schimbă documentele deja emise.
- Ofertele emise sunt imuabile. Pentru o revizie, creează o ofertă nouă. PDF-urile salvate sunt fișiere protejate, accesibile utilizatorilor autorizați.
- Produsele se arhivează și se pot reactiva; nu se șterg din interfață. Modulul nu creează comenzi, nu descarcă stocuri și nu modifică estimările existente.

## Verificare

`npm.cmd run test:standard-products` verifică formulele, validările, persistența și generarea unui PDF real cu fonturi locale și imagini. Exemplu generat: `Test_Output/standard-products-preview/oferta-exemplu.pdf`.

`node Test_Output/standard-products-preview/check-pocketbase.cjs` validează noua migrație și regulile pe o bază **temporară separată**, cu executabilul local PocketBase 0.35.0. Testul nu folosește `pb_data`, conturile sau serverul real.

Regulile API și fișierele protejate urmează documentația oficială: https://pocketbase.io/docs/api-rules-and-filters/ și https://pocketbase.io/docs/files-handling/.
