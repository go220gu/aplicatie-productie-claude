# Organizarea magaziei și detalii pentru aprovizionare

## Configurare PocketBase înainte de utilizare

Nu este necesară o colecție nouă. Nu șterge și nu reimporta colecțiile existente.

1. Deschide **Collections → materiale → Edit collection → Fields**.
2. Adaugă **Text**, nume exact **`cod_produs`**, opțional (Required dezactivat), lungime maximă **200**. Salvează colecția. Nu îl marca Unique: variantele sau copiile pot avea același cod.
3. Deschide **categorii_materiale → Edit collection → Fields**.
4. Adaugă **Relation**, nume exact **`parent_id`**, către **categorii_materiale**, **Max select = 1**, **Required dezactivat**, **Cascade delete dezactivat**. Salvează colecția.
5. Păstrează regulile de acces existente. **Settings → Application → Batch Web API** trebuie să rămână activat (folosit deja în aplicație). Ștergerea multiplă folosește tranzacții batch, separat pentru fiecare material și formatele/alertele lui.

Materialele existente au implicit cod gol. Categoriile existente, fără părinte, rămân categorii principale. Observațiile și codurile din aprovizionare sunt păstrate în JSON-ul existent `comenzi.necesar_aprovizionare`; nu necesită câmpuri PocketBase suplimentare.

## Utilizare

- **Aprovizionare:** coloana Cod produs este imediat după denumire. Alegerea unui material din magazie preia codul acestuia; codul poate fi modificat manual pentru rândul respectiv, fără modificarea catalogului. Butonul mic de observații este lângă linkuri. Este roșu dacă există text. Enter adaugă rând nou; Ctrl+Enter aplică. Aplicarea actualizează draftul; salvează apoi necesarul cu mecanismul existent. Funcționează și în tabul de aprovizionare al comenzii.
- **Magazie:** codul este disponibil la adăugare și în fișa materialului → Date material. Se salvează cu Actualizează și poate fi găsit în căutarea magaziei. Dialogul comun de adăugare în magazie include și el codul.
- **Subcategorie:** apasă + Categorie și alege Categoria părinte. Fără părinte creează o categorie principală. Poți crea mai multe niveluri. Selectarea unei categorii include materialele din subcategoriile ei. Selectoarele și etichetele arată calea completă. Fișa de inventar a unei categorii include și descendenții ei.
- **Selecție multiplă:** bifează materialele sau apasă Selectează materialele filtrate. Selecția se păstrează între filtre/categorii; contorul include toate materialele selectate, inclusiv cele ascunse de filtrul curent. Deselectează golește selecția.
- **Mută:** alege destinația; ID-ul materialului, stocurile, formatele, istoricul și referințele rămân aceleași.
- **Copiază:** alege destinația. Se creează materiale noi cu sufixul „(copie)”, același cod, UM, preț/monedă, formate și asocieri. Stocul vrac și stocul fiecărui format sunt ZERO. Istoricul, alertele și imaginile nu se copiază. QR-ul pentru copie va folosi noul ID.
- **Șterge:** confirmarea enumeră materialele și avertizează că ștergerea este definitivă. Pentru fiecare material, materialul și formatele/alertele lui sunt șterse împreună într-o tranzacție. Dacă PocketBase refuză o relație sau o permisiune, materialul este păstrat și apare eroarea.

La operațiuni multiple, materialele procesate cu succes ies din selecție. Cele eșuate rămân selectate, cu mesaj individual. Copierea incompletă poate fi reluată fără a crea din nou materialele sau formatele deja create. Destinația rămâne blocată pe durata reluării. Opțiunea de renunțare explică faptul că eventualele copii parțiale rămân în catalog pentru verificare manuală. Nu închide pagina înainte de finalizarea unei copieri incomplete.

## Verificare

Testele folosesc servicii fictive, fără conectare la baza firmei. Punctul de revenire al acestei etape este în `Rollback/2026-11-25-warehouse-organization`. Revenirea codului nu șterge câmpurile sau datele adăugate în PocketBase.
