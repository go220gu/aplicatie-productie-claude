import { TUTORIAL_VERSIONS, type TourDefinition, type TourStep } from './guidedTours';

type FieldId = 'hall'|'hallProjects'|'hallOrder'|'hallClock'|'surveys'|'surveyJob'|'surveyForm'|'surveyPhoto'|'surveyArchive';
type Lesson = [anchor: string, title: string, description: string, tip?: string];
function guide(id: FieldId, title: string, lessons: Lesson[]): TourDefinition {
  const steps: TourStep[] = lessons.map(([anchor,title,description,tip]) => ({
    id: anchor, title, description, tip,
    selectors: ['[data-guide="'+id+'"] [data-tour="'+anchor+'"]'],
  }));
  return {id,title,steps,version:TUTORIAL_VERSIONS[id]};
}

export const fieldTours = {
  hall: guide('hall','Ghidul modului Hală',[
    ['projects','Începe cu proiectele tale','Aici găsești lucrările asociate persoanei tale sau departamentelor tale. Deschide proiectul ca să verifici cerințele și termenul înainte de lucru.'],
    ['clock','Înregistrează prezența','Intră în Pontaj la sosire și la plecare. Verifică ultima înregistrare înainte să apeși un buton.'],
    ['surveys','Pregătește vizita pe teren','Releveele mele reunește lucrările atribuite, fotografiile și cotele. Găsești un ghid separat în modul foto.'],
    ['montaje','Montajele tale','Aici sunt montajele la care ești în echipă: adresa, lista de lucrări, pozele și semnătura clientului.'],
    ['machines','Lucrează pe departament','Alege departamentul pentru a vedea operațiile, progresul și comenzile de lucru. În ecranul Operator poți relua explicațiile din ?.'],
    ['signal','Trimite o observație','Intră aici dacă ai nevoie de ajutor. Identifică lucrarea și descrie ce ai observat, unde și ce te împiedică să continui.'],
    ['recent','Revino la o comandă','Proiectele deschise recent apar aici. Dacă lipsește o lucrare, caut-o în Proiectele mele.'],
  ]),
  hallProjects: guide('hallProjects','Ghidul proiectelor mele',[
    ['search','Caută o lucrare','Scrie numărul comenzii, clientul sau o parte din titlu. Șterge căutarea ca să vezi din nou toate rezultatele.'],
    ['sort','Schimbă ordinea','Sortează după data creării. Termenul de livrare este afișat separat pe fiecare cartonaș.'],
    ['active','Ce ai în lucru','Verifică aici proiectele active. Dacă o lucrare lipsește, verifică și secțiunea Terminate.'],
    ['order','Deschide fișa','Compară numărul și termenul, apoi deschide cartonașul pentru detalii, referințe vizuale și conversație.'],
    ['responsibilities','Verifică operațiile tale','Urmărește starea fiecărei operații și departamentul responsabil. Verifică dacă sunt probleme înainte de a porni lucrul.'],
    ['start','Pornește sau reia operația','Folosește Start pe rândul potrivit. Pauză întrerupe operația și îți permite să revii la ea.'],
    ['finish','Confirmă operația terminată','Folosește Terminat după verificarea operației. Livrarea întregii comenzi se confirmă separat.'],
    ['problem','Anunță un blocaj','Descrie problema pe rândul afectat. Dacă există deja un blocaj, verifică ce înseamnă confirmarea înainte de a-l închide.'],
    ['finished','Găsește lucrările terminate','Extinde secțiunea pentru a vedea proiectele cu sarcina personală încheiată sau cu toate operațiile tale finalizate.'],
    ['reopen','Reia o sarcină','Redeschide schimbă starea sarcinii personale. Livrarea comenzii se gestionează separat.'],
  ]),
  hallOrder: guide('hallOrder','Ghidul comenzii din Hală',[
    ['summary','Verifică lucrarea','Compară numărul comenzii și clientul cu lucrarea primită. Verifică termenul înainte de a începe.'],
    ['details','Citește cerințele','Extinde detaliile pentru a consulta articolele, cantitățile și observațiile disponibile.'],
    ['references','Consultă referințele','Aici găsești materialele vizuale ale comenzii. Deschide o referință ca să verifici detaliile înainte de execuție.'],
    ['chat','Discută cu echipa','În Chat poți urmări discuția comenzii. Menționează articolul și problema concretă când ceri o clarificare.'],
    ['task','Încheie partea ta de lucru','Terminat închide sarcina personală. Redeschide îți permite să revii la ea. Aceste acțiuni nu marchează comanda livrată.'],
    ['back','Înapoi la proiecte','Revino la lista de proiecte pentru a alege următoarea lucrare.'],
  ]),
  hallClock: guide('hallClock','Ghidul pontajului',[
    ['state','Înainte de pontare','Verifică starea pentru ziua curentă și ultima oră afișată. Dacă ai dubii, verifică înregistrarea înainte de a repeta acțiunea.'],
    ['exception','Explică o excepție','Completează motivul doar când există o situație de explicat. Notează pe scurt împrejurările.'],
    ['location','Verifică localizarea','Verifică mesajul despre poziție și permisiunea browserului. Reîmprospătează poziția dacă este necesar.'],
    ['arrival','Începutul programului','La sosire folosește acest buton o singură dată. Așteaptă mesajul care confirmă înregistrarea.'],
    ['departure','Sfârșitul programului','Folosește Plecare când termini programul. Dacă primești o eroare, citește mesajul înainte să încerci din nou.'],
    ['result','Verifică rezultatul','Aici vezi dacă cererea a fost acceptată sau ce trebuie corectat.'],
  ]),
  surveys: guide('surveys','Ghidul releveelor',[
    ['list','Releveele mele','Aici vezi lucrările atribuite ție sau departamentelor tale. Verifică denumirea și clientul înainte să alegi o lucrare.'],
    ['new','Pregătește un releveu','Deschide formularul pentru a alege clientul, termenul și echipa. Butonul ? din formular explică fiecare grup de câmpuri.'],
    ['job','Continuă o măsurătoare','Deschide cartonașul pentru detaliile vizitei, fotografii, cote și exportul PDF.'],
    ['more','Vezi și alte lucrări','Încarcă următorul grup de relevee dacă lucrarea căutată nu apare încă.'],
    ['archive','Consultă arhiva','Releveele din formatul vechi sunt disponibile separat, numai pentru consultare.'],
    ['home','Revino în hală','Aici poți reveni la proiectele și instrumentele din Mod Hală.'],
  ]),
  surveyJob: guide('surveyJob','Ghidul fișei de releveu',[
    ['info','Confirmă datele vizitei','Verifică locul, termenul, responsabilul și observațiile. Compară datele cu cererea clientului.'],
    ['parent','Consultă comanda mamă','Deschide comanda asociată dacă ai nevoie de specificațiile lucrării inițiale.'],
    ['edit','Corectează datele','Poți actualiza detaliile releveului. Verifică persoanele și departamentele selectate înainte de salvare.'],
    ['refs','Verifică referințele','Consultă imaginile și documentele primite pentru a identifica zonele care trebuie măsurate.'],
    ['camera','Fotografiază zona','Alege Mod photo și încadrează întreaga zonă. Lasă spațiu în jurul marginilor pentru repere și cote.'],
    ['gallery','Folosește o fotografie existentă','Alege din galerie o imagine clară. Verifică orientarea înainte de a începe cotarea.'],
    ['photos','Adaugă sau verifică măsurători','Deschide fotografia pentru a marca punctele, valorile și observațiile. Ghidul foto este disponibil din ?.'],
    ['pdf','Pregătește raportul','Verifică titlurile și unitățile, apoi exportă PDF-ul. Consultă rezultatul înainte să îl trimiți mai departe.'],
    ['back','Schimbă lucrarea','Revino la lista de relevee pentru a alege altă lucrare.'],
  ]),
  surveyForm: guide('surveyForm','Ghidul formularului de releveu',[
    ['client','Selectează clientul','Scrie o parte din nume și alege înregistrarea din sugestii. Verifică alegerea dacă numele sunt asemănătoare.'],
    ['title','Identifică zona','Folosește o denumire precisă, de exemplu „Vitrină intrare, etaj 1”.'],
    ['agent','Stabilește responsabilul','Selectează agentul și verifică prioritatea lucrării.'],
    ['deadline','Planifică vizita','Alege tipul termenului, apoi completează datele afișate. Pentru interval, verifică ambele capete.'],
    ['team','Atribuie lucrarea','Adaugă departamentele și persoanele care trebuie să găsească releveul în listă.'],
    ['address','Precizează locația','Verifică adresa de lucru. În detalii poți preciza intrarea și persoana de contact.'],
    ['details','Descrie măsurătorile','Precizează ce zone trebuie fotografiate și ce dimensiuni așteaptă echipa.'],
    ['parent','Leagă de o comandă','Dacă există o comandă mamă, caut-o după număr sau client și alege rezultatul potrivit. Legătura este opțională.'],
    ['files','Atașează referințe','Adaugă imaginile sau documentele utile vizitei. Poți lipi o captură în zona dedicată.'],
    ['save','Verifică și salvează','Verifică datele și fișierele înainte de a salva. Dacă apare o eroare de încărcare, citește mesajul înainte de reîncercare.'],
  ]),
  surveyPhoto: guide('surveyPhoto','Ghidul cotării pe fotografie',[
    ['canvas','Orientează-te în fotografie','Mărește zona cu două degete și deplasează imaginea pentru a vedea precis capetele măsurătorii.'],
    ['title','Identifică fotografia','Dă fotografiei un titlu scurt, de exemplu „Fațadă nord”. Salvează titlul înainte să treci la altă imagine.'],
    ['dimension','Marchează o cotă','Alege cele două capete ale măsurătorii. Urmărește lupa pentru poziționare, apoi completează în fereastră dimensiunea în milimetri, denumirea și observațiile.','Introdu valoarea măsurată pe teren. Dimensiunea în pixeli a fotografiei nu indică lungimea reală.'],
    ['ruler','Mod ruletă','Trage toate liniile de cotă una după alta. Dacă un punct a ieșit greșit, folosește Undo sau Puncte. Apoi apasă pe rând literele și măsoară. Denumirea și observațiile sunt opționale și se adaugă cu „+”.'],
    ['adjust','Corectează o măsurătoare','Apasă litera de pe fotografie pentru a muta cota sau punctele ei. De aici alegi din listă cota ori suprafața ale cărei puncte vrei să le reglezi.'],
    ['surface','Delimitează o suprafață','Ai nevoie de cel puțin două cote. Alege dimensiunile, denumește suprafața, apoi trasează și închide conturul.'],
    ['calculations','Compară suprafețele','Aici poți verifica suprafețele, operațiile dintre ele și elementele incluse în legendă.'],
    ['callout','Adaugă o observație','Indică locul pe fotografie, trasează direcția și completează explicația sau simbolul.'],
    ['detail','Arată un detaliu','Indică pe imagine zona de interes, apoi alege fotografia de aproape și ajustează încadrarea.'],
    ['legend','Verifică legenda','Compară literele de pe imagine cu valorile din legendă. Creionul din dreapta rândului deschide dimensiunea, denumirea și observațiile.'],
    ['undo','Corectează ultimul pas','Folosește Undo pentru a reveni un pas atunci când butonul este activ.'],
    ['finish','Încheie cotarea','Verifică marcajele și încadrarea. Termină cotarea și așteaptă confirmarea salvării.'],
  ]),
  surveyArchive: guide('surveyArchive','Ghidul arhivei de relevee',[
    ['archive','Relevee din formatul vechi','Arhiva permite consultarea lucrărilor vechi. Pentru o lucrare nouă revino la Releveele mele.'],
    ['order','Găsește comanda asociată','Folosește legătura pentru a consulta fișa comenzii din care provine releveul.'],
    ['pdf','Consultă raportul','Alege raportul PDF al lucrării și așteaptă pregătirea documentului.'],
    ['more','Încarcă următoarele rezultate','Continuă lista pentru a găsi lucrările mai vechi.'],
    ['back','Înapoi la releveele curente','Revino la lucrările atribuite în formatul actual.'],
  ]),
} satisfies Record<FieldId,TourDefinition>;
export type FieldGuide = keyof typeof fieldTours;
