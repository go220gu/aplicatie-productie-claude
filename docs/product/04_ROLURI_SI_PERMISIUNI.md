# Roluri și permisiuni

**Confirmat · D05–D09, D15–D16.** Un cont poate cumula roluri. Fiecare departament poate avea mai mulți responsabili, inclusiv pe schimburi. O persoană poate răspunde de mai multe departamente.

## Matrice funcțională

| Operație | Cine o efectuează | Limită sau întrebare |
|---|---|---|
| Alege metoda de preț și marchează oferta trimisă | Vânzări | Accesul colaboratorului se aplică lucrării la care participă |
| Transformă oferta în comandă | Agent principal sau colaborator | Aceeași transformare nu trebuie să creeze două comenzi |
| Preia partea de lucru | Membru al departamentului solicitat | Verificare la preluare. Atribuirea directă ocolește coada liberă |
| Cere clarificări | Persoana care pregătește soluția | Agentul răspunde sau obține răspunsul clientului |
| Completează prețuri și repartizează achiziții | Aprovizionare | Repartizarea urmează necesarul comenzilor |
| Modifică planificarea generală | DP | Înlocuitor temporar în limitele delegării |
| Reordonează și distribuie local | Operator responsabil de departament | În intervalul DP. Distribuirea individuală în aplicație este opțională |
| Confirmă consumul efectiv | Operator împreună cu aprovizionarea | Împărțirea exactă a pașilor este propusă în [Materiale](07_MATERIALE_SI_COSTURI.md) |
| Consultă prețuri și marje ale altor agenți | Agenți de vânzări | De decis prioritatea restricției la campanii confidențiale |
| Consultă valoarea comenzii | Vânzări și DP | Accesul DP la toate componentele marjei rămâne deschis |
| Administrează conturi și recuperează acces | Administrator principal | Accesul financiar se acordă separat |
| Configurează identitatea mesajelor | Administratorul firmei | Setările tehnice SMTP au protecție separată în implementarea locală |

## Cazuri de verificat înainte de pilot

**Propuneri de implementare și testare**

- Un utilizator Proiectare + DTP preia proiectarea. DTP rămâne disponibil până la preluarea distinctă. Schimbarea vizualizării nu schimbă drepturile.
- Un operator Print + CNC poate organiza ambele departamente. Un operator doar Print nu poate schimba CNC printr-o cerere directă la API.
- O delegare precizează titularul, înlocuitorul, drepturile, perioada și cine a autorizat-o. Expirarea și revocarea opresc operațiile ulterioare inclusiv într-o sesiune deschisă. Istoricul păstrează executantul real.
- Administratorul tehnic recuperează accesul conducerii fără a primi automat drept de raportare financiară. Se decide separat cine poate acorda acel drept și cum prevenim autoatribuirea.
- O campanie restricționată nu divulgă imagini, client sau prețuri prin căutare, totaluri, notificări, exporturi, acces direct la fișiere ori dispozitive comune din hală.

**Limită de încredere.** Rolurile aplicației nu garantează izolarea față de persoana care controlează infrastructura PocketBase. La instalare se documentează separat accesul la server, copii de siguranță și conturile tehnice.

**Deschis · Q04.** Documentul inițial cere vizibilitate largă a cererilor și protecția simulărilor și campaniilor. Propun vizibilitate pe lucrare, apoi pe resursă sensibilă. Până la validare nu presupunem că dreptul de a vedea o sumă permite și descărcarea graficii.
