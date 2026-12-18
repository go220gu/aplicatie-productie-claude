# Navigație compactă

Pe desktop, navigația ocupă implicit o margine de 36 px. Pictogramele respectă ordinea, vizibilitatea și permisiunile existente. La hover sau focus cu Tab, o singură etichetă se extinde peste pagină, fără redimensionarea conținutului. Este evidențiată pagina activă; pentru pagini incluse una în alta se alege ruta cea mai specifică.

În **Administrare → Personalizare → Dimensiunea butoanelor laterale**, fiecare utilizator poate alege o dimensiune între 75% și 200%, cu previzualizare și presetări. Pentru zoom Chrome de 75%, o dimensiune de 135% compensează aproximativ micșorarea. Se scalează butoanele, pictogramele, etichetele și spațiul rezervat la margine. Salvarea folosește preferințele existente per utilizator, fără câmpuri noi în PocketBase; setările vechi primesc implicit 100%. Administratorul poate configura și alt utilizator din selectorul existent.

Simbolul de administrare din stânga jos deschide `/admin`. Pagina grupează setările în „Echipă și producție”, „Aplicație și automatizări” și „Configurarea firmei”, cu o căutare locală. Sunt afișate numai categoriile permise. Personalizarea rămâne accesibilă tuturor; utilizatorii cu acces doar la rapoarte văd rapoartele și departamentele. Paginile și API-urile existente își păstrează verificările de acces.

Pictograma de cont din stânga jos deschide un meniu compact lângă pictogramă, cu contul, limba, notificările, personalizarea, configurarea PC-ului și deconectarea. Meniul nu deschide sidebar-ul mare și nu adaugă un fundal întunecat sau blur. Se închide cu Escape, prin buton, la click în afară sau când focusul părăsește meniul. Poziția se adaptează la spațiul vizibil, inclusiv la redimensionarea ferestrei și la tastatura mobilă. Butonul din stânga sus a fost eliminat. Pe telefoane, în modul standard, meniul include și o secțiune de navigație; în modul desktop mobil sunt disponibile pictogramele laterale.

Poziția de derulare a benzii este memorată per utilizator în sesiunea browserului. Pentru legăturile din meniu, prefetch-ul este dezactivat, pentru a evita încărcarea paginilor de administrare la simpla afișare a navigației.

Nu sunt necesare colecții noi sau schimbări de configurare pe server. Setarea veche `sidebar_is_open` nu mai controlează lățimea paginilor.

Verificare locală: `node --test scripts/sidebar-rail.test.mjs`.
