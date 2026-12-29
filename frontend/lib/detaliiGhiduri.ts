import type { TourDefinition } from './guidedTours';

/** Amănuntele de sub explicația unui pas: ce poți face acolo și ce se întâmplă mai departe în flux. Cheia este `ghid/pas`. */
export const DETALII_GHID: Record<string, readonly string[]> = {
  'calendar/navigation': ['Poți vedea o săptămână sau două alăturate.', 'O altă săptămână se deschide și într-o fereastră separată, ca să tragi lucrări între ele.'],
  'calendar/grid': ['Coloana este ziua, slotul este ordinea în zi.', 'Aceeași comandă poate sta în mai multe zile.', 'Un slot poate ține și un text liber, de exemplu „Ședință”.'],
  'calendar/entry': ['Din meniu deschizi fișa, schimbi departamentele, semnalezi o problemă sau scoți lucrarea din zi.', '„Schimbă culoarea” se află pe cartonaș. Aplicația nu colorează singură lucrările.', 'La editarea unui task de departament găsești și calea dosarului, cu butonul Explorer.'],
  'calendar/delivery': ['Livrarea pe cantități se face din fișa comenzii sau din Logistică și schimbă singură statusul.'],
  'calendar/progress': ['Vezi fără telefon cine lucrează, cât mai are și unde s-a blocat.'],
  'calendar/machines': ['Ordinea din departament este ordinea pe care o vede operatorul.', 'Clopoțelul anunță operatorii că ai schimbat programul.', 'Rândurile de departamente se pot redenumi, împărți și reordona.'],
  'calendar/waiting': ['O comandă fermă care nu are încă dată este bine să stea aici, nu numai în listă.'],
  'calendar/split': ['Așa planifici o săptămână întreagă fără să schimbi pagina.'],
  'calendar/pdf': ['Bun de lipit în atelier sau de trimis unui colaborator fără cont.'],

  'orders/views': ['Cererile neconfirmate apar în tabul lor și nu se amestecă cu comenzile ferme.', 'O vedere poate păstra numai lucrările tale, numai montajele sau numai ce are termen săptămâna asta.', 'Ordinea și regulile sunt numai pentru contul tău.'],
  'orders/search': ['Căutarea avansată se uită și în articole, detalii și observații.'],
  'orders/create': ['„Comandă nouă” este pentru lucrările deja hotărâte. Dacă trebuie preț, pornește din Cereri.'],
  'orders/row': ['Din meniu schimbi statusul, prioritatea și fluxul fără să deschizi fișa.', 'Tot de acolo pui comanda în Sarcinile mele, semnalezi o problemă sau deschizi dosarul.', '„Fermă” înseamnă că a fost acceptată; „cerere” înseamnă că încă se negociază.'],
  'orders/flux': ['Apasă un punct ca să îi schimbi starea, dacă ai dreptul.', 'Aprovizionarea se face verde când toate materialele au sosit.'],
  'orders/tools': ['Exportul păstrează filtrele și ordinea de pe ecran.'],

  'orderSheet/identity': ['Comenzile venite din ofertă au deja clientul, titlul și agentul.', 'Numărul vine din seria firmei. Numărul iBee, dacă folosiți iBee, se completează separat.'],
  'orderSheet/deadline': ['Statusul „Livrată” se pune și singur, când toate cantitățile au plecat.', 'Termenul cerut de client se acceptă sau se renegociază de directorul de producție.'],
  'orderSheet/sections': ['General: valoare, detalii, etichete, livrări, discuții și istoric.', 'Articole și BT: etapa fiecărui articol și aprobarea clientului pe machetă.', 'Estimare și materiale: calculul cu care s-a făcut prețul.', 'Consumuri și costuri: ce s-a folosit de fapt și marja reală.', 'Fișiere: dosarul comenzii, fișierele și referințele.'],
  'orderSheet/identification': ['„Cer postcalcul” anunță pe cine trebuie să completeze costurile reale.'],
  'orderSheet/articles': ['Dacă scrii prețul pe bucată, cel pe tiraj se calculează singur, și invers.', 'Prețurile le văd numai vânzările, directorul de producție și administratorul.', 'Pentru BT și etape, folosește tabul „Articole și BT”.'],
  'orderSheet/details': ['Imaginile lipite cu Ctrl+V ajung la Referințe vizuale.'],
  'orderSheet/flux': ['Gri înseamnă că nu a început, nu că lipsește ceva.', 'Roșu oprește atenția tuturor: scrie motivul în discuție sau semnalează o problemă.'],
  'orderSheet/estimates': ['Dacă lucrarea a venit din cerere, calculul este deja aici.', 'Necesarul de aprovizionare se face din aceleași rânduri, fără să fie rescris.'],
  'orderSheet/bt': ['DTP încarcă macheta și o marchează trimisă; agentul notează răspunsul clientului.', 'O versiune nouă cere alt acord. Versiunile vechi rămân în istoric.', 'Etapa articolului: De făcut, În lucru, Gata.', '„Scoate din comandă” nu șterge articolul: îl poți pune la loc. Dacă are livrări, le anulezi întâi.'],
  'orderSheet/costs': ['Ridicat, folosit, returnat și pierdut se notează separat pe fiecare material.', 'Costul se poate completa și după livrare, când vine factura.', 'Diferența față de estimare îți arată ce să corectezi la următoarea lucrare asemănătoare.'],
  'orderSheet/tags': ['Departamentele alese aici văd comanda în Hală și o pot primi în calendar.', '„Alege workflow” adaugă dintr-o apăsare tot lanțul unui tip de lucrare.'],
  'orderSheet/logistics': ['„Livrare nouă” alege articolele și cantitățile; poți livra pe rând.', 'Livrarea apare în Logistică, unde primește mașină.', 'Avizul se emite din livrare și primește numărul din serie.', 'O livrare confirmată greșit se anulează numai de producție, cu motiv.'],
  'orderSheet/discussion': ['Cu @ anunți un coleg anume.', 'Istoricul de dedesubt arată cine a schimbat și când.'],
  'orderSheet/files': ['Structura de foldere se creează singură la comandă sau din butonul de aici.', '„Explorer” deschide folderul pe calculatorul tău. Programul se instalează o dată, din Resurse downloadabile.', 'Aceeași cale apare și pe cartonașul operatorului.'],
  'orderSheet/save': ['Aplicația te avertizează dacă pleci cu modificări nesalvate.'],

  'procurement/search': ['Aici ajung automat materialele din Estimare și materiale, după ce comanda devine fermă.'],
  'procurement/common': ['Cumperi o dată pentru mai multe lucrări și împarți transportul.'],
  'procurement/flow': ['Când toate materialele au sosit, cercul se face verde, iar agentul și producția sunt anunțați.'],
  'procurement/material': ['Un material legat de Magazie intră singur în stoc la recepție.', 'Prețul completat aici ajunge în costul estimat al lucrării.'],
  'procurement/material-status': ['Ordinea firească: necomandat, comandat, în stoc.'],
  'procurement/ordered': ['Marfa sosită în tranșe se recepționează pe rând.'],

  'orderedMaterials/pending': ['Lista reunește toate comenzile, ca magazionerul să nu caute în fiecare.'],
  'orderedMaterials/receive': ['Stocul crește, prețul formatului se actualizează, iar comanda vede materialul sosit.'],
  'orderedMaterials/partial': ['Restul rămâne în listă până sosește.'],
  'orderedMaterials/invoice-actions': ['O factură pentru zece materiale se fotografiază o singură dată.'],

  'warehouse/search': ['„Fără preț” arată ce trebuie completat înainte de următoarea ofertă.'],
  'warehouse/list': ['Stocul se ține în unitatea de bază, iar lista arată și câte bucăți din fiecare format sunt.', 'Ce scoți pentru o comandă apare în consumurile ei.', 'Pragul de alertă trimite o notificare și apare pe Acasă.'],
  'warehouse/add': ['Exemplu: Forex 10 mm, pe mp, cu formatul 3050 × 1560.', 'Același material cu altă grosime este alt material.'],

  'operator/date': ['Lucrările neterminate din zilele trecute rămân sus, la restanțe.'],
  'operator/card': ['Roșu înseamnă problemă, verde înseamnă gata.', 'Din Acțiuni deschizi fișa, fișierele sau împingi lucrarea pe a doua zi.'],
  'operator/paths': ['„Explorer” deschide direct folderul lucrării. Programul se instalează o singură dată pe calculator.'],
  'operator/start-pause': ['Colegii din birou văd imediat că ai început.'],
  'operator/finish': ['Gata pe departament nu înseamnă comandă livrată: următorul departament preia lucrarea.'],
  'operator/problem': ['Scrie ce lipsește sau ce este greșit. Lucrarea se colorează și în calendar, iar cei aleși sunt anunțați.'],

  'hall/projects': ['Vezi numai lucrările date ție sau departamentului tău.'],
  'hall/signal': ['O poză explică mai repede decât un text.', 'Mesajul ajunge la cei care pot rezolva, nu la toată firma.'],
  'hallProjects/start': ['Biroul vede imediat că lucrarea a pornit.'],
  'hallProjects/problem': ['Problema rămâne pe lucrare până când cineva o rezolvă.'],
  'hallOrder/references': ['Dacă desenul diferă de text, întreabă în Chat înainte de tăiere.'],
  'surveys/job': ['Cotele și fotografiile se salvează pe server, deci le vede imediat și colegul din birou.'],
  'surveyJob/pdf': ['Raportul conține fotografiile cotate și legenda.'],
  'surveyPhoto/ruler': ['O ruletă cu Bluetooth scrie singură valoarea la litera aleasă.', 'Pe Android și pe calculator se conectează din Chrome sau Edge. Pe iPhone și iPad aplicația îți arată ce browser îți trebuie.', 'Fără ruletă, valorile se scriu de mână, în același loc.'],
  'surveyPhoto/surface': ['Aria se calculează din cote și se poate aduna sau scădea cu altele, de exemplu un gol de ușă.'],
};
/** Pune amănuntele la pașii care nu le au deja. */
export const cuDetalii = (tour: TourDefinition): TourDefinition => ({ ...tour, steps: tour.steps.map(p => p.points ? p : { ...p, points: DETALII_GHID[`${tour.id}/${p.id}`] }) });
