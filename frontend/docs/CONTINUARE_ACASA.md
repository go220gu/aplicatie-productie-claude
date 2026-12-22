# Continuarea lucrului de acasă

Actualizat: 22 decembrie 2026. Document de predare fără parole sau chei.

## Proiect și infrastructură

- Repository privat: https://github.com/go220gu/aplicatie-productie.git
- Ramură curentă: `main`.
- La birou: `E:\Aplicatie Productie`, aplicația Next.js în `frontend`.
- Frontend publicat pe Vercel; PocketBase găzduit separat pe PikaPods.
- Git transportă codul și istoricul commiturilor, nu variabilele locale,
  fișierele private, baza de date găzduită sau conversațiile Codex.
- Nu se publică modificări, nu se face push și nu se schimbă schema ori datele
  găzduite fără cererea utilizatorului. Lucrăm și testăm local mai întâi.
- Cu configurația actuală, frontendul pornit local poate utiliza PocketBase
  al firmei. Localhost NU înseamnă automat bază de date de test.

## Unde am rămas

Înaintea plecării sunt încă necomise modificările recente; utilizatorul va
face commit și push urmând instrucțiunile din conversație. Nu presupune că
starea de pe GitHub le include până nu verifici ultimul commit și `git status`.

Ultima etapă: tutoriale vizuale cu fundal întunecat, evidențiere și săgeți,
inspirate de referința utilizatorului. Se implementează pe rând, apoi utilizatorul
testează local înainte de a continua.

Implementate: Calendar, Lista de comenzi (inclusiv sub calendar), Fișa comenzii,
Aprovizionare, Materiale comandate (pagină și dialog), Magazie, Mod Operator.

Următoarele propuse, încă NEIMPLEMENTATE: Mod Hală, apoi Relevee.
Înainte de următoarea implementare, așteaptă instrucțiunea utilizatorului.

- Pornire/reluare din `?`; invitație inițială neblocantă unde este potrivit.
- Parcurgere separată per utilizator, ghid și versiune.
- Funcție globală `guidedTutorials` în Administrare → Funcții și automatizări.
- Ancore DOM stabile; pașii pentru elementele ascunse sunt omiși.
- Ghidurile nu apasă controale, nu schimbă taburi și nu execută operații de lucru.
- Se utilizează colecția existentă `workflow_issue_commits`, cu `kind=cursor`;
  nu sunt necesare colecții sau variabile de mediu noi pentru tutoriale.
- Nu există polling suplimentar al tutorialelor. Este important să păstrăm
  consumul Vercel redus; s-au făcut anterior optimizări substanțiale.
- În Mod Operator, antetul se rearanjează la lățimi intermediare pentru a evita
  depășirea ecranului în landscape.

Fișiere de pornire pentru agent:

- `frontend/docs/GUIDED_TUTORIALS.md`
- `frontend/lib/guidedTours.ts`
- `frontend/components/GuidedTour.tsx`
- `frontend/components/TutorialLauncher.tsx`
- `frontend/components/OperatorTutorial.tsx` și celelalte componente `*Tutorial.tsx`
- `frontend/scripts/guided-tours.test.mjs`

Modificările recente necomise includ și lucrul anterior la relevee: poziționarea
literelor/liniilor cotelor, aspectul desktop al paginii și corectarea filtrării
releveelor în tabul Toate. Nu elimina aceste modificări când lucrezi la tutoriale.

## Pornire pe calculatorul de acasă

1. Clonează repository-ul privat sau actualizează o clonă existentă curată.
2. Restaurează separat fișierele private din stick, în pozițiile corecte.
3. În `frontend`, instalează dependențele din lockfile:

   ```powershell
   npm.cmd ci --legacy-peer-deps
   npm.cmd run dev
   ```

4. Deschide `http://localhost:3000` și autentifică-te în aplicație.

Nu este necesară instalarea globală a Next.js. Este necesar Node.js cu npm;
versiunile și dependențele aplicației vin din proiect. Dacă instalarea eșuează,
păstrează mesajul și investighează-l; nu șterge sau regenera lockfile-ul ca prim pas.

Nu folosi pentru această pornire vechiul `porneste aplicatia offline.bat`:
lansează un PocketBase local și ngrok și conține căi specifice calculatorului de birou.

## Ce nu vine prin Git

De restaurat din copia privată, fără publicare în repository:

- `frontend/.env.local`
- `.env.local` din rădăcină, păstrat separat de cel din frontend
- `frontend/firebase-service-account.json`
- Orice alte fișiere externe la care fac referire configurațiile locale,
  dacă sunt efectiv utilizate.

Opțional: copia locală `pb_data`, backupuri private și fișiere încărcate local
care nu sunt în Git, dacă utilizatorul are nevoie de ele. Acestea NU sunt automat
o copie actuală a bazei găzduite pe PikaPods.

Pentru testele de integrare actuale este folosit executabilul izolat
`Test_Output/pocketbase-0.40.6/pocketbase.exe`. Folderul `Test_Output` nu este în Git;
executabilul poate fi transferat separat, fără bazele de date de test generate.

Nu copia `node_modules` sau `.next`; se regenerează. Legarea CLI de Vercel se poate
reface pe calculatorul nou; nu este necesară pentru `npm run dev`.

Fișierele de pe NAS și deschiderea Explorer către serverul firmei necesită acces
de rețea la acel server, de exemplu prin soluția VPN existentă a firmei.

## Validare și limite cunoscute

- `npm.cmd run test:tutorials`: 10 teste trecute la ultima verificare.
- Calendar utilaje și acces operator: 111 teste trecute.
- `node --test scripts/progress-milestone-stops.test.mjs`: 5 teste trecute.
- Verificări în Chrome izolat cu API simulat, inclusiv lățimi de telefon și landscape.
  Acestea nu echivalează cu testarea pe toate telefoanele fizice.
- TypeScript are 27 de erori preexistente la ultima verificare; ultima etapă
  nu a adăugat diagnostice noi. Fișierele mari au și probleme ESLint preexistente.
  Nu susține că verificarea completă a proiectului este fără erori.
- Scenariile Chrome locale și capturile au fost generate în `Test_Output`,
  care este ignorat de Git. Se pot recrea dacă este necesar.

## Conversații și continuitate

Istoricul conversațiilor nu se salvează în Git. Păstrează o copie privată a
istoricului local Codex și a atașamentelor înainte de a pleca. Nu pune în Git
directorul personal `.codex` și nu înlocui autentificarea de pe calculatorul nou.
Restaurarea exactă a listei conversațiilor depinde de versiunea clientului și de
indexurile lui locale; o arhivă de sesiuni nu garantează apariția automată în IDE.

Pentru continuare sigură într-un fir nou, cere agentului:

> Citește frontend/docs/CONTINUARE_ACASA.md și frontend/docs/GUIDED_TUTORIALS.md,
> verifică git status și ultimul commit, apoi spune-mi unde am rămas.
> Nu modifica baza de date găzduită și nu publica nimic fără să îți cer.

Documentul oferă contextul de lucru, nu transcrierea integrală a conversației.
