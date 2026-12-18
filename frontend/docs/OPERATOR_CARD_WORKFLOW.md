# Cartonașele din modul operator — punctul 9

- Lucrările active păstrează ordinea, starea, informațiile despre întârziere, detaliile operației și progresul. Start/Pauză, Gata, Problemă și Acțiuni folosesc un singur rând compact.
- QR, vizualizarea comenzii și Împinge sunt grupate în „Acțiuni”. Alertele de problemă sau amânare care necesită retrimitere rămân vizibile direct, inclusiv pe lucrările finalizate.
- Textele lungi au o previzualizare de trei rânduri și „Vezi mai mult”. Textul mențiunilor se afișează o singură dată; pentru taskurile fără comandă, detaliile și mențiunile reprezintă aceeași informație. Editarea rămâne în Acțiuni. Detaliile operației care repetă exact mențiunile nu se mai afișează încă o dată.
- Căile de producție și print, cu butoanele Explorer, sunt afișate direct, fără deschiderea vreunei secțiuni. Sunt vizibile și pe lucrările finalizate compacte. Butonul principal Fișiere și secțiunea Căi și mențiuni au fost eliminate. Gestionarea avansată a fișierelor unei comenzi rămâne în Acțiuni.
- Lucrările finalizate sunt compacte. „Vezi detaliile lucrării” extinde conținutul, iar Redeschide rămâne accesibil pe operațiile încă planificate. Înregistrările numai din istoric păstrează accesul la comanda asociată; nu primesc acțiuni de producție.
- Sliderul din modul operator este compact și nu afișează butoanele de ±10%. Salvarea, gesturile pointer/tastatură și mesajele de eroare rămân identice. Varianta implicită a componentei, folosită în editorul calendarului, nu se schimbă.
- Cartonașele nu mai sunt componente declarate în interiorul componentei paginii. Identitatea lor este păstrată la actualizări, astfel încât progresul și extinderea textului să nu fie resetate de reafișarea paginii.

Funcțiile de selecție, încărcare, salvare a progresului, pornire, pauză, finalizare, redeschidere, semnalare/rezolvare a problemelor, amânare, notificare și istoric rămân neschimbate. Nu sunt necesare colecții sau câmpuri noi.

## Verificări

Test browser izolat pe pagina reală de operator: acțiuni grupate, lucrări finalizate compacte, păstrarea stării la refresh, progres, Start/Pauză, formular Problemă, Gata/Redeschide, Fișiere pentru comenzi și taskuri, alerte vizibile și încadrare pe telefon. Nu se folosesc servicii sau date PocketBase reale.

Comparația structurală confirmă 21 de funcții existente neschimbate; fără erori ESLint suplimentare. Componenta nouă trece ESLint. Cele 11 teste de operații în calendar trec. Verificarea TypeScript raportează cele 27 de erori existente în alte fișiere, fără erori în fișierele acestei etape.

Checkpoint: `Rollback/2026-11-09-operator-compact-cards`.

Ajustările după feedback (căi directe, mențiuni fără dublare, slider și butoane mai mici) au checkpoint separat: `Rollback/2026-11-09-operator-direct-paths`. Restaurarea acestuia revine la prima variantă a punctului 9.
