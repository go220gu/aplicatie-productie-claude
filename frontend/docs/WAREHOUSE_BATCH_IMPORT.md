# Import de materiale din Excel

În **Magazie**, lângă adăugarea unui material, utilizatorii cu drept de editare au **Download template** și **Upload template**.

1. Descarcă template-ul și completează foaia **Materiale**, păstrând headerele și ordinea coloanelor.
2. Completează categoria, numele și unitatea de bază. Codul produsului, subcategoria și prețul sunt opționale. Moneda implicită este EUR; este acceptat și RON.
3. Pentru mai multe formate ale aceluiași material, folosește câte un rând pentru fiecare format, repetând identic datele materialului. Formatul necesită un multiplicator pozitiv în unitatea de bază. Exemplu: `1000x2000 mm`, UM `mp`, multiplicator `2`.
4. Subcategoria poate avea mai multe niveluri, separate prin `/`.
5. Încarcă fișierul `.xlsx` și verifică previzualizarea. Încărcarea fișierului nu salvează nimic în PocketBase.
6. Bifează explicit categoriile și subcategoriile lipsă pe care accepți să le creezi. Apoi apasă **Confirmă și creează materialele**.

Materialele existente după nume sau cod sunt omise. Numele sunt comparate fără diferențe de majuscule, diacritice sau spații repetate. Importul creează materiale și formate cu **stoc zero**, fără să modifice stocurile existente. Prețurile goale rămân necompletate în interfața aplicației.

Fișierul acceptă maximum 5 MB și 5000 de rânduri. Template-ul are liste de selecție pentru UM și monedă pe primele 500 de rânduri. Formulele trebuie recalculate și salvate în Excel înainte de încărcare; aplicația citește rezultatul salvat și nu execută formule.

În caz de eroare după o salvare parțială, păstrează pagina deschisă și apasă **Reîncearcă importul**. Se reutilizează identificatorii creați în încercarea curentă, inclusiv dacă răspunsul unei salvări s-a pierdut. Elementele deja create rămân în magazie. Dacă închizi fereastra, butonul **Continuă importul** o redeschide; părăsirea paginii avertizează despre importul incomplet.

Se folosesc colecțiile existente `materiale`, `formate` și `categorii_materiale`, inclusiv câmpurile existente `cod_produs` și `parent_id`. Nu este necesară o colecție nouă. O schemă incompletă produce un mesaj explicit, iar operația poate fi reluată după corectarea schemei.
