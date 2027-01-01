type RecipientsType = 'agent' | 'operators' | 'admins' | 'agent_si_operators' | 'persoane_comanda' | 'persoane_comanda_cu_aprovizionare' | 'toti_userii';
// --- LISTA SLUG-URI (actiuni) - folosite în admin și în cod ---
export const NOTIFICATION_SLUGS = {
    // Comenzi / Fisa comanda
    comanda_noua: { category: 'comenzi', label: 'Comandă nouă creată', recipients: 'agent' as RecipientsType, placeholders: 'titlu, client' },
    comanda_status: { category: 'comenzi', label: 'Status comandă schimbat', recipients: 'agent_si_operators' as RecipientsType, placeholders: 'titlu, client, status' },
    comanda_prioritate: { category: 'comenzi', label: 'Prioritate schimbată', recipients: 'agent_si_operators' as RecipientsType, placeholders: 'titlu, client, prioritate' },
    comanda_in_productie: { category: 'comenzi', label: 'Comandă trimisă în producție', recipients: 'agent_si_operators' as RecipientsType, placeholders: 'titlu, client' },
    comanda_iesit_productie: { category: 'comenzi', label: 'Comandă scoasă din producție', recipients: 'agent' as RecipientsType, placeholders: 'titlu, client' },
    flux_led: { category: 'comenzi', label: 'LED flux schimbat (Client Service/Proiectare/DTP/Aprov.)', recipients: 'agent_si_operators' as RecipientsType, placeholders: 'titlu, operatiune' },
    chat_mesaj: { category: 'comenzi', label: 'Mesaj nou în chat comandă', recipients: 'agent_si_operators' as RecipientsType, placeholders: 'titlu, client, nume_utilizator, mesaj' },
    chat_fisiere: { category: 'comenzi', label: 'Fișiere atașate la chat', recipients: 'agent_si_operators' as RecipientsType, placeholders: 'titlu, client, nume_utilizator' },
    chat_mesaj_rapid: { category: 'comenzi', label: 'Mesaj rapid din meniu contextual', recipients: 'agent_si_operators' as RecipientsType, placeholders: 'titlu, mesaj' },
    // Operator
    operator_activitate: { category: 'operator', label: 'Activitate start/stop pe departament', recipients: 'agent' as RecipientsType, placeholders: 'titlu, client, departament, operator, operatiune' },
    // Estimări
    estimari_modificate: { category: 'comenzi', label: 'Pagina estimări/materiale modificată', recipients: 'agent_si_operators' as RecipientsType, placeholders: 'titlu, client, nume_utilizator' },
    aprovizionare_modificata: { category: 'comenzi', label: 'Centralizator aprovizionare salvat', recipients: 'persoane_comanda_cu_aprovizionare' as RecipientsType, placeholders: 'titlu, client, nume_utilizator' },
    // Tag add/remove
    comanda_tag_modificat: { category: 'comenzi', label: 'Tag adăugat sau scos de la comandă (notificare user asociat tag-ului)', recipients: 'persoane_comanda' as RecipientsType, placeholders: 'titlu, client, tag, actiune' },
    // Logistica / Detalii
    logistica_modificata: { category: 'comenzi', label: 'Logistica modificată', recipients: 'agent_si_operators' as RecipientsType, placeholders: 'titlu, client' },
    detalii_modificate: { category: 'comenzi', label: 'Detalii/descriere modificată', recipients: 'agent_si_operators' as RecipientsType, placeholders: 'titlu, client' },
    // Mention & deadline
    comanda_mention: { category: 'comenzi', label: 'Menționat (@) la comandă', recipients: 'persoane_comanda' as RecipientsType, placeholders: 'titlu, client, nume_utilizator, mesaj' },
    deadline_mutat: { category: 'comenzi', label: 'Deadline comandă mutat', recipients: 'agent_si_operators' as RecipientsType, placeholders: 'titlu, client, data_veche, data_noua' },
} as const;

/** Anunțurile scrise de server. „natural” spune pe cine privește evenimentul; destinatarii exacți vin odată cu el. */
export const NOTICE_SLUGS = {
  cerere_noua: { category: 'cereri', label: 'Cerere nouă', placeholders: 'mesaj, numar, titlu, client', natural: 'departamentele cerute' },
  cerere_modificata: { category: 'cereri', label: 'Cerere modificată', placeholders: 'mesaj, numar, titlu, client', natural: 'cei care lucrează la ea' },
  cerere_departament: { category: 'cereri', label: 'Cerere preluată sau eliberată', placeholders: 'mesaj, numar, titlu, client', natural: 'agentul și colaboratorii cererii' },
  cerere_intrebare: { category: 'cereri', label: 'Întrebare la o cerere', placeholders: 'mesaj, numar, titlu, client', natural: 'agentul și colaboratorii cererii' },
  cerere_raspuns: { category: 'cereri', label: 'Răspuns la o întrebare', placeholders: 'mesaj, numar, titlu, client', natural: 'colegul care a întrebat' },
  cerere_mesaj: { category: 'cereri', label: 'Mesaj la o cerere', placeholders: 'mesaj, numar, titlu, client', natural: 'agentul, colaboratorii și departamentele care lucrează la cerere' },
  cerere_stare: { category: 'cereri', label: 'Status cerere schimbat', placeholders: 'mesaj, numar, titlu, client', natural: 'agentul, colaboratorii și departamentele cererii; Aprovizionarea, la „Așteaptă prețuri”' },
  cerere_inchisa: { category: 'cereri', label: 'Cerere refuzată sau anulată', placeholders: 'mesaj, numar, titlu, client', natural: 'departamentele care au lucrat la ea' },
  comanda_ferma: { category: 'comenzi', label: 'Cerere transformată în comandă fermă', placeholders: 'mesaj, numar, titlu, client', natural: 'directorul de producție, agentul și colaboratorii' },
  termen_cerut: { category: 'comenzi', label: 'Termen cerut de vânzări', placeholders: 'mesaj, numar, titlu, client', natural: 'directorul de producție' },
  termen_raspuns: { category: 'comenzi', label: 'Termen stabilit sau refuzat', placeholders: 'mesaj, numar, titlu, client', natural: 'agentul și colaboratorii' },
  postcalcul_cerut: { category: 'comenzi', label: 'Postcalcul cerut', placeholders: 'mesaj, numar, titlu, client', natural: 'directorul de producție' },
  bt_trimis: { category: 'bt', label: 'BT trimis', placeholders: 'mesaj, numar, titlu, client', natural: 'agentul și colaboratorii' },
  bt_aprobat: { category: 'bt', label: 'BT aprobat de client', placeholders: 'mesaj, numar, titlu, client', natural: 'autorul BT-ului și directorul de producție' },
  bt_respins: { category: 'bt', label: 'BT cu modificări', placeholders: 'mesaj, numar, titlu, client', natural: 'autorul BT-ului și DTP' },
  livrare_efectuata: { category: 'livrari', label: 'Livrare efectuată', placeholders: 'mesaj, numar, titlu, client', natural: 'agentul și colaboratorii' },
  montaj_atribuit: { category: 'livrari', label: 'Montaj nou pentru tine', placeholders: 'mesaj, titlu, client', natural: 'echipa montajului' },
  montaj_modificat: { category: 'livrari', label: 'Montaj mutat', placeholders: 'mesaj, titlu, client', natural: 'echipa montajului' },
  montaj_terminat: { category: 'livrari', label: 'Montaj terminat', placeholders: 'mesaj, titlu, client', natural: 'cine l-a programat și agentul' },
  campanie_problema: { category: 'livrari', label: 'Problemă într-o campanie', placeholders: 'mesaj', natural: 'cine a făcut campania' },
  campanie_terminata: { category: 'livrari', label: 'Traseu de campanie terminat', placeholders: 'mesaj', natural: 'cine a făcut campania' },
  delegare: { category: 'personal', label: 'Rol delegat', placeholders: 'mesaj', natural: 'colegul care primește rolul' },
} as const;
export type NoticeEvent = keyof typeof NOTICE_SLUGS;
