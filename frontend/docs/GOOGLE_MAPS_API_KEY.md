# Cum obții cheia Google Maps (pentru Transport)

## 1. Intră în Google Cloud Console

- Deschide: **https://console.cloud.google.com**
- Conectează-te cu contul Google (Gmail).

## 2. Creează sau alege un proiect

- În bara de sus, lângă „Google Cloud”, apasă pe **Select a project** (Selectează un proiect).
- Dacă nu ai proiect: apasă **New Project** (Proiect nou), pune un nume (ex: „Aplicatie Productie”) și **Create**.
- Dacă ai deja un proiect, selectează-l din listă.

## 3. Activează facturarea (obligatoriu, dar ai credit gratuit)

- Din meniul din stânga: **Billing** (Facturare) sau caută „Billing”.
- Leagă un cont de facturare (card). Google dă **~200–300 USD credit gratuit** lunar pentru Maps; pentru o aplicație internă de obicei nu depășești.

## 4. Activează API-urile necesare

- Din meniul din stânga: **APIs & Services** → **Library** (Bibliotecă).
- Caută și **activează** (Enable) pe rând:
  - **Maps JavaScript API** – pentru hartă în browser.
  - **Geocoding API** – pentru transformarea adresei în coordonate (tab Adresa livrare).
  - **Directions API** – pentru traseu și km/timp (tab Traseu).

Sau link direct după ce ai proiectul selectat:
**https://console.cloud.google.com/apis/library**

## 5. Creează cheia API

- Din meniul din stânga: **APIs & Services** → **Credentials** (Credențiale).
- Sus: **+ Create Credentials** → **API key**.
- Se generează cheia (ex: `AIzaSy...`). Copiază-o (butonul de copy lângă cheie).

## 6. (Recomandat) Restricționează cheia

- Din lista de credențiale, apasă pe **numele cheii** (sau pe cheia tocmai creată) ca să o editezi.
- **Application restrictions**:
  - Alege **HTTP referrers**.
  - Adaugă:
    - `localhost:*` (pentru development)
    - `https://domeniul-tau.ro/*` (pentru producție, înlocuiește cu domeniul tău).
- **API restrictions**:
  - Alege **Restrict key**.
  - Bifează doar: **Maps JavaScript API**, **Geocoding API**, **Directions API**.
- Salvează (**Save**).

## 7. Pune cheia în proiect

- În folderul `frontend` ai fișierul **`.env.local`** (dacă nu există, creează-l).
- Adaugă linia (cu cheia ta):

```env
NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=AIzaSy...cheia_ta_completa...
```

- Repornește serverul de development (`npm run dev`) ca Next.js să încarce noua variabilă.

## Rezumat

| Pas | Unde | Ce faci |
|-----|------|--------|
| 1 | console.cloud.google.com | Te loghezi |
| 2 | Select a project | Creezi/selectezi proiect |
| 3 | Billing | Legi card (credit gratuit disponibil) |
| 4 | APIs & Services → Library | Enable: Maps JavaScript API, Geocoding API, Directions API |
| 5 | APIs & Services → Credentials | Create Credentials → API key → copiezi cheia |
| 6 | Edit API key | Restricții HTTP referrers + doar cele 3 API-uri |
| 7 | frontend/.env.local | `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=cheia` |

După acești pași, în aplicație, în Transport, hărțile și statisticile (km, timp) ar trebui să funcționeze.
