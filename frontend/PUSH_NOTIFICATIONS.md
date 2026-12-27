# Notificări push pe telefon (Android + iOS) – ce ai de făcut

Notificările pot ajunge pe ecranul de blocare / în centrul de notificări al telefonului **chiar dacă aplicația nu rulează**, folosind **Web Push** (PWA).

---

## 1. Ce funcționează unde

| Platformă | Comportament |
|-----------|--------------|
| **Android** (Chrome / PWA instalată) | ✅ Push merge foarte bine, inclusiv când app-ul e închis. |
| **iOS 16.4+** (Safari, PWA adăugată pe ecran principal) | ✅ Web Push este suportat; notificările pot apărea și cu app-ul închis. |
| **iOS &lt; 16.4** | ❌ Nu există Web Push în Safari; pentru push „în fundal” e nevoie de app nativă (vezi secțiunea 4). |

Deci: pentru **Android** și **iOS 16.4+** (PWA instalată) este suficient ce e implementat mai jos.

---

## 2. Pași obligatorii (tu faci odată)

### 2.1 Chei VAPID (pentru Web Push)

1. Generează o pereche de chei VAPID (o singură dată):
   ```bash
   npx web-push generate-vapid-keys
   ```
2. În proiect, în fișierul **`.env.local`** (frontend), adaugă:
   ```env
   NEXT_PUBLIC_VAPID_PUBLIC_KEY="<cheia_publica_generata>"
   VAPID_PRIVATE_KEY="<cheia_privata_generata>"
   ```
   - `NEXT_PUBLIC_*` = folosită în browser pentru a te abona la push (e ok să fie publică).
   - `VAPID_PRIVATE_KEY` = folosită doar pe server pentru a trimite notificări; **nu o pune în frontend și nici în git**.

### 2.2 Colectie în PocketBase: `push_subscriptions`

În **PocketBase Admin** → **Collections** → **Create new collection**:

- **Name:** `push_subscriptions`
- **Type:** Base
- **Fields:**
  - `user_id` – Relation, collection `users`, single, obligatoriu (pentru cine e abonarea)
  - `endpoint` – Text, obligatoriu (URL-ul de push de la browser)
  - `keys` – JSON, obligatoriu (obiect cu `p256dh` și `auth`)
  - (opțional) `user_agent` – Text (pentru debug)

**Rules (foarte important):**

- **Create:** `user_id = @request.auth.id` (fiecare user își creează doar abonarea lui)
- **List:** setează la **„Only admins”** (doar admini). Dacă lași `user_id = @request.auth.id`, API-ul care trimite push-urile (autentificat ca admin) va vedea doar abonamentele adminului și nu ale celorlalți useri – de aceea notificările nu ajung pe telefoane.
- **View:** **„Only admins”**
- **Update / Delete:** poți lăsa `user_id = @request.auth.id` sau „Only admins”

Salvează colectia.

### 2.3 PWA instalată pe telefon

- **Android:** Deschizi site-ul în Chrome → Meniu → „Instalează aplicația” / „Adaugă pe ecran principal”.
- **iOS 16.4+:** În Safari → butonul Partajare → „Adaugă pe ecran principal”.

Fără PWA instalată, push-urile nu vor fi livrate când aplicația e închisă.

### 2.4 Variabile de mediu pentru API-ul de trimitere push

Pe server (în **.env.local** sau în variabilele de mediu din hosting), pentru ca ruta **/api/push-send** să poată citi abonările din PocketBase și să trimită push, adaugă:

- `POCKETBASE_ADMIN_EMAIL` – emailul cu care te loghezi în **dashboard-ul PocketBase** (pagina unde gestionezi colecțiile, la `/_/`), nu userul din aplicația ta
- `POCKETBASE_ADMIN_PASSWORD` – parola acelui cont admin PocketBase

(Opțional: `POCKETBASE_URL` dacă vrei să folosești alt URL decât `NEXT_PUBLIC_POCKETBASE_URL` doar pe server.)

Fără acestea, notificările vor fi salvate în aplicație, dar **nu** vor fi trimise pe dispozitive (API-ul va răspunde tot cu 200 și `sent: 0`).

### 2.5 HTTPS

Web Push merge **doar peste HTTPS** (în producție). Local poți folosi `localhost`. Pe server (ex: productie.exemplu.ro) trebuie SSL activ.

---

## 3. Ce face deja codul din proiect

- **Service worker** (`public/sw.js`): ascultă evenimentul `push` și afișează notificarea pe dispozitiv; la click deschide aplicația (sau tab-ul) la `link`-ul notificării.
- **Frontend:** La încărcarea app-ului (utilizator logat), cere permisiunea pentru notificări, se abonează la push și salvează abonarea în PocketBase (`push_subscriptions`).
- **API Next.js:**  
  - `POST /api/push-subscribe` – primește abonarea de la frontend și o salvează în PocketBase.  
  - `POST /api/push-send` – primește lista de notificări (`userId`, `text`, `link`) și trimite Web Push către toate abonările fiecărui user (folosind cheia privată VAPID).
- **Integrare:** Când se creează notificări în app (ex: din regulile din Admin), după ce se scriu în `notificari`, se apelează `/api/push-send` cu același mesaj/link, astfel că utilizatorii primesc și push pe telefon.

După ce ai făcut pașii de la punctul 2 (VAPID, colectie, PWA, HTTPS), acest flux ar trebui să trimită notificări și când aplicația nu merge în fundal (în limita suportului Web Push pe Android / iOS 16.4+).

---

## 4. Dacă vrei push și pe iOS mai vechi sau „ca app nativă”

Pentru:

- iOS &lt; 16.4, sau  
- notificări 100% fiabile pe iOS (inclusiv când Safari e închis),

trebuie **app nativă** (sau hybrid cu Capacitor/React Native) și:

- **Firebase Cloud Messaging (FCM)** pentru Android și iOS (pe iOS FCM folosește Apple Push Notification service).
- Configurare în **Firebase Console** (proiect, Android + iOS, fișiere `google-services.json` / `GoogleService-Info.plist`).
- În app: obții token FCM și îl trimiți la backend; la o notificare nouă, backend-ul trimite push prin FCM (nu prin Web Push).

Asta implică build de app în App Store / Play Store și mentenanță separată față de PWA. Pentru multe cazuri, PWA + Web Push (punctele 1–3) este suficient.

---

## 5. Rezumat

1. Generezi chei VAPID și le pui în `.env.local`.
2. Creezi colectia `push_subscriptions` în PocketBase cu regulile de mai sus.
3. Asiguri HTTPS în producție și PWA instalată pe telefoane.
4. Codul existent se ocupă de abonare, trimitere și afișare push; notificările vor ajunge la OS (Android și iOS 16.4+) chiar dacă aplicația nu merge în fundal.

Dacă vrei, următorul pas poate fi: unde exact în UI să afișezi un buton „Activează notificări pe telefon” și cum să tratezi refuzul permisiunii.
