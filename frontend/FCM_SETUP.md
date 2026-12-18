# Setup FCM (Firebase Cloud Messaging) pentru push

## De ce văd «Niciun token FCM pentru acești useri»?

API-ul trimite doar prin FCM și citește tokenurile din Firestore. Tokenul se salvează **doar** când în browser rulează fluxul FCM la **Permite notificări**. Acel flux pornește **doar** dacă în `frontend/.env.local` ai setat:

- `NEXT_PUBLIC_FIREBASE_API_KEY`
- `NEXT_PUBLIC_FIREBASE_APP_ID`
- `NEXT_PUBLIC_FIREBASE_VAPID_KEY`

(+ restul config-ului web: `AUTH_DOMAIN`, `PROJECT_ID`, `STORAGE_BUCKET`, `MESSAGING_SENDER_ID`).

**Dacă aceste variabile lipsesc sau sunt goale**, `isFCMConfigured()` e false → la Permite notificări se folosește OneSignal (sau alt flux), **niciun token FCM nu se obține și nici nu se salvează** → Test push găsește 0 tokenuri → mesajul de eroare.

**Ce faci:** completezi în `frontend/.env.local` toate `NEXT_PUBLIC_FIREBASE_*` și `NEXT_PUBLIC_FIREBASE_VAPID_KEY` (pașii mai jos), repornești `npm run dev`, apeși **Permite notificări**, aștepți câteva secunde, apoi **Test push**.

---

## 1. Firebase Console

1. Creează un proiect (sau folosește unul existent): https://console.firebase.google.com/
2. **Cloud Messaging**: Project Settings (roata) → Cloud Messaging. La **Web Push certificates** apasă **Generate key pair** și copiază cheia publică (o folosești ca `NEXT_PUBLIC_FIREBASE_VAPID_KEY`).
3. **Firestore**: Build → Firestore Database → Create database (mod test sau production). Colectia `fcm_tokens` se creează automat la primul write.
4. **Service account**: Project Settings → Service accounts → Generate new private key. Deschide JSON-ul descărcat și copiază **întreg conținutul** (un singur obiect JSON) – îl pui în `FIREBASE_SERVICE_ACCOUNT_JSON`.

## 2. Variabile de mediu

### Frontend (build + client)

- `NEXT_PUBLIC_FIREBASE_API_KEY`
- `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` (ex. `proiectul-tau.firebaseapp.com`)
- `NEXT_PUBLIC_FIREBASE_PROJECT_ID`
- `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` (ex. `proiectul-tau.appspot.com`)
- `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` (număr mare)
- `NEXT_PUBLIC_FIREBASE_APP_ID`
- `NEXT_PUBLIC_FIREBASE_VAPID_KEY` – cheia publică din Cloud Messaging → Web Push certificates

Le găsești în Firebase Console → Project Settings → General → Your apps → SDK setup and configuration (config object).

### Server (doar pe Vercel / .env.local, nu trebuie NEXT_PUBLIC_)

- `FIREBASE_SERVICE_ACCOUNT_JSON` – **întregul** JSON al service account-ului (un singur string, fără linii noi). Pe Vercel poți pune variabila pe o linie.

## 3. Comportament

- Când FCM e configurat (toate `NEXT_PUBLIC_FIREBASE_*` + VAPID), la **Permite notificări** se obține un token FCM și se salvează în Firestore la `/api/push-register`.
- **Test push** și trimiterea din aplicație folosesc `/api/push-send`, care citește tokenurile din Firestore și trimite prin FCM.

## 4. OneSignal

Dacă ai și OneSignal în env, FCM are prioritate. Poți scoate variabilele OneSignal dacă folosești doar FCM.
