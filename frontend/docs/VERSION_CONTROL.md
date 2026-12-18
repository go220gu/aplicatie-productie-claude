# Versionarea proiectului

Repository-ul Git se afla in radacina proiectului, deasupra folderului frontend.
Git pastreaza codul, scripturile, documentatia, migrarile si resursele aplicatiei.

## Date excluse

Fisierele .env, cheile private, contul de serviciu Firebase, bazele de date,
fisierele locale din frontend/public/files, backupurile, Rollback, Test_Output,
nas_mock, dependintele si rezultatele compilarii nu sunt incluse.
Acestea trebuie pastrate separat, prin backup securizat.

Fisierul .gitignore nu este un scanner de secrete: verifica modificarile si
fisierele noi inainte de fiecare commit. Un repository privat nu inlocuieste
aceasta verificare. Nu adauga fisiere ignorate cu git add -f.

## Flux de lucru

1. Verifica git status si git diff.
2. Testeaza modificarile relevante.
3. Adauga numai fisierele verificate si creeaza un commit cu o descriere clara.
4. Trimite commiturile in repository-ul privat dupa configurarea acestuia.

Git nu sincronizeaza automat cu GitHub. Este necesar git push.
GitHub nu include datele PocketBase sau setarile secrete Vercel.
Restaurarea codului nu restaureaza baza de date; schimbarile de schema necesita
o strategie separata de backup si compatibilitate.

## Restaurarea mediului

Instaleaza dependintele din frontend folosind npm ci, restaureaza separat
configuratia .env si serviciile necesare. Pentru testele care pornesc PocketBase
local este necesar si executabilul de test asteptat de scripturile respective.
Nu restaura un backup local peste baza de date online fara verificare explicita.
