# Documentația produsului · pregătirea versiunii 1.0

**Ediția 0.1 · 27 decembrie 2026 · document de lucru**

Scopul produsului este să ajute firmele de producție publicitară să urmărească cine are următoarea acțiune, ce se poate executa acum și ce informații lipsesc. La Flash Production, criteriul practic este ca directorul de producție să poată coordona departamentele fără să distribuie verbal fiecare sarcină.

## De unde începem

- Pentru a verifica **ce s-a decis**, citește [registrul](13_REGISTRU_DECIZII.md) și [întrebările deschise](12_BACKLOG.md).
- Pentru a urmări **o lucrare completă**, parcurge [comercial](05_FLUX_COMERCIAL.md), [producție](06_FLUX_PRODUCTIE.md) și [costuri](07_MATERIALE_SI_COSTURI.md).
- Pentru a pregăti **dezvoltarea**, compară [auditul codului](14_AUDIT_FUNCTIONAL.md) cu [scenariile de acceptare](11_ROADMAP_1.0.md).

Prima demonstrație recomandată este S2. O cerere ajunge simultan la Proiectare și DTP. Doi colegi încearcă să preia proiectarea. Unul cere o clarificare, agentul răspunde, iar DTP poate continua independent. Această probă verifică rolurile, responsabilitatea, comunicarea și coerența listelor fără a cere încă toate modulele.

## Cuprins

- [01 · Viziunea produsului](01_VIZIUNE_PRODUS.md)
- [02 · Structura aplicației](02_STRUCTURA_APLICATIEI.md)
- [03 · Entități și relații](03_ENTITATI_SI_RELATII.md)
- [04 · Roluri și permisiuni](04_ROLURI_SI_PERMISIUNI.md)
- [05 · De la cerere la comandă fermă](05_FLUX_COMERCIAL.md)
- [06 · Producție, livrare și excepții](06_FLUX_PRODUCTIE.md)
- [07 · Materiale, stocuri și postcalcul](07_MATERIALE_SI_COSTURI.md)
- [08 · Dashboard și responsabilități](08_DASHBOARD_SI_RESPONSABILITATI.md)
- [09 · Notificări și automatizări](09_NOTIFICARI_SI_AUTOMATIZARI.md)
- [10 · Configurare, instalare și comercializare](10_CONFIGURARE_SI_COMERCIALIZARE.md)
- [11 · Traseu propus spre 1.0](11_ROADMAP_1.0.md)
- [12 · Întrebări deschise și dezvoltări ulterioare](12_BACKLOG.md)
- [13 · Registrul deciziilor](13_REGISTRU_DECIZII.md)
- [14 · Audit funcțional static](14_AUDIT_FUNCTIONAL.md)

## Cum interpretăm documentația

| Marcaj | Semnificație |
|---|---|
| Confirmat · D | Cerință sau practică explicită din documentele proprietarului produsului |
| Propus | Soluție de lucru care se validează înainte de implementare |
| Deschis · Q | Decizie amânată până la etapa la care contează |
| Scenariu · S | Probă de acceptare proiectată, fără rezultat implicit |
| Observat în cod | Mecanism local cu referință verificabilă. Poate diferi de instalarea publică |

În caz de neconcordanță, răspunsul explicit mai recent clarifică exemplul anterior. O sugestie a asistentului, un număr dintr-un exemplu și o particularitate a firmei nu devin automat reguli generale.

## Întreținere

La o decizie nouă actualizăm registrul, fluxul afectat și proba aferentă. La implementare adăugăm în audit referința la cod și rezultatul verificării. Instrucțiunile tehnice detaliate rămân în [documentația frontend](../../frontend/docs). Termenii vechi din cod și din ghidurile istorice se interpretează conform [glosarului funcțional](03_ENTITATI_SI_RELATII.md).

Documentația nu autorizează modificări de date, publicare, instalări sau contactarea clienților.
