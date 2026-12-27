# Structura aplicației

**Propunere de organizare**, bazată pe D01–D03, D09, D17–D20. Denumirile grupurilor sunt de lucru. Rutele din tabel sunt puncte de pornire existente.

| Zonă | Unde lucrează utilizatorul azi | Ce trebuie să poată face în produs |
|---|---|---|
| Ziua mea | `/`, `/personal-tasks`, `/pontaj` | Vede priorități, blocaje, cereri de preluat și pontaj |
| Comercial | `/clienti`, `/comenzi`, `/produse-standard`, `/cotatii-rapide` | Urmărește clientul, cererile și oferta acceptată, inclusiv comenzile importate |
| Dosarul lucrării | `/comenzi/[id]`, `/comenzi/[id]/estimari` | Consultă articole, documente, versiuni, responsabilități și decizii |
| Planificare | `/calendar`, `/productie` | DP stabilește intervalele și vede dependențele |
| Execuție | `/operator`, `/hala`, `/probleme` | Organizează execuția, raportează progres și incidente |
| Materiale | `/aprovizionare`, `/magazie` | Urmărește cantitățile de la necesar la consum |
| Teren | `/relevee`, `/transport` | Organizează măsurători, deplasări, livrări și montaj |
| Analiză | Estimări, comenzi, informații operaționale | Compară oferta și realizatul, cu acces controlat |
| Configurare | `/admin`, `/cont`, `/setup` | Separă setările firmei, preferințele personale și administrarea instalării |

## Relațiile dintre zone

```mermaid
flowchart LR
  Client --> Cerere --> Estimare --> Oferta[Ofertă revizuită]
  Oferta --> Comanda[Comandă fermă]
  Import[Import iBee sau introducere directă] --> Comanda
  Comanda --> DTP[Fișiere și BT]
  Comanda --> Proiectare
  Proiectare --> Necesar
  DTP --> Necesar
  Necesar --> Stoc[Stoc și achiziții]
  Stoc --> Executie[Execuție pe departamente]
  DTP --> Executie
  Comanda --> Calendar --> Executie
  Executie --> Livrare --> Postcalcul
  Oferta --> Postcalcul
  Stoc --> Postcalcul
```

Săgețile arată circulația informației. O comandă fără grafică poate sări peste DTP. Un releveu poate preceda oferta. Calendarul poate conține lucrări independente.

## Reguli de navigare propuse

- Lista de comenzi este punctul comun de căutare. Tipul înregistrării separă cererile, comenzile și releveele. Fiecare tip își păstrează propriile stări.
- Un clic pe un total deschide aceeași selecție, cu filtrele vizibile. Revenirea păstrează contextul.
- Dintr-o ofertă se ajunge la estimare și versiunea acceptată. Din comandă se poate reveni la sursă, când există.
- Meniul contextual oferă acțiuni scurte. Același drept este verificat la salvare, indiferent de ecran.
- Accesul la un modul, vizibilitatea lui în meniu și preferința de pornire se configurează separat.

## Terminologie

**Departament** este denumirea folosită în producție. Chei precum `utilaj`, `tags_utilaje` și `assigned_machines` sunt încă folosite de datele existente. **Echipe și program** deservește organizarea personalului. Nu presupunem că două înregistrări cu același nume reprezintă aceeași entitate. Vezi [auditul](14_AUDIT_FUNCTIONAL.md).
