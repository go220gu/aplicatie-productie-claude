# Câmp în colecția `comenzi`: path_nas_print

Pentru ca **Adresă NAS fișiere print** (zona Gestionare Fișiere pe fișa de comandă) să se poată salva, trebuie adăugat în PocketBase un câmp nou la colecția **comenzi**.

## Pași în PocketBase Admin

1. Deschide **Collections** → **comenzi**.
2. **New field** (sau Edit schema).
3. Setări:
   - **Name:** `path_nas_print`
   - **Type:** Text
   - **Optional:** da (bifat)

Salvează. După aceasta, atât salvarea automată la ieșirea din câmp (în FileManager), cât și salvarea la butonul „Salvează” vor persista adresa de fișiere print fără eroare 400.
