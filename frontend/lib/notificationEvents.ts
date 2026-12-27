type RecipientsType = 'agent' | 'operators' | 'admins' | 'agent_si_operators' | 'persoane_comanda' | 'persoane_comanda_cu_aprovizionare' | 'toti_userii';
// --- LISTA SLUG-URI (actiuni) - folosite în admin și în cod ---
export const NOTIFICATION_SLUGS = {
    // Comenzi / Fisa comanda
    comanda_noua: { category: 'comenzi', label: 'Comandă nouă creată', recipients: 'agent' as RecipientsType, placeholders: 'titlu, client' },
    comanda_status: { category: 'comenzi', label: 'Status comandă schimbat', recipients: 'agent_si_operators' as RecipientsType, placeholders: 'titlu, client, status' },
    comanda_prioritate: { category: 'comenzi', label: 'Prioritate schimbată', recipients: 'agent_si_operators' as RecipientsType, placeholders: 'titlu, client, prioritate' },
    comanda_in_productie: { category: 'comenzi', label: 'Comandă trimisă în producție', recipients: 'agent_si_operators' as RecipientsType, placeholders: 'titlu, client' },
    comanda_iesit_productie: { category: 'comenzi', label: 'Comandă scoasă din producție', recipients: 'agent' as RecipientsType, placeholders: 'titlu, client' },
    flux_led: { category: 'comenzi', label: 'LED flux schimbat (Grafică/Proiectare/DTP/Aprov.)', recipients: 'agent_si_operators' as RecipientsType, placeholders: 'titlu, operatiune' },
    chat_mesaj: { category: 'comenzi', label: 'Mesaj nou în chat comandă', recipients: 'agent_si_operators' as RecipientsType, placeholders: 'titlu, client, nume_utilizator, mesaj' },
    chat_fisiere: { category: 'comenzi', label: 'Fișiere atașate la chat', recipients: 'agent_si_operators' as RecipientsType, placeholders: 'titlu, client, nume_utilizator' },
    chat_mesaj_rapid: { category: 'comenzi', label: 'Mesaj rapid din meniu contextual', recipients: 'agent_si_operators' as RecipientsType, placeholders: 'titlu, mesaj' },
    // Gantt
    gantt_suplimentare: { category: 'gantt', label: 'Refacere/suplimentare adăugată pe Gantt', recipients: 'agent_si_operators' as RecipientsType, placeholders: 'titlu, client, departament' },
    gantt_perioada_modificata: { category: 'gantt', label: 'Perioadă modificată pe Gantt', recipients: 'operators' as RecipientsType, placeholders: 'titlu, client, departament' },
    gantt_comanda_mutata: { category: 'gantt', label: 'Comandă mutată pe alt departament', recipients: 'operators' as RecipientsType, placeholders: 'titlu, client, departament' },
    // Operator
    operator_activitate: { category: 'operator', label: 'Activitate start/stop pe departament', recipients: 'agent' as RecipientsType, placeholders: 'titlu, client, departament, operator, operatiune' },
    // Estimări
    estimari_modificate: { category: 'comenzi', label: 'Pagina estimări/materiale modificată', recipients: 'agent_si_operators' as RecipientsType, placeholders: 'titlu, client, nume_utilizator' },
    aprovizionare_modificata: { category: 'comenzi', label: 'Centralizator aprovizionare salvat', recipients: 'persoane_comanda_cu_aprovizionare' as RecipientsType, placeholders: 'titlu, client, nume_utilizator' },
    // Gantt - job zi curentă
    gantt_job_zi_curenta: { category: 'gantt', label: 'Job nou adăugat pe ziua curentă (notificare operator departament)', recipients: 'operators' as RecipientsType, placeholders: 'titlu, client, departament' },
    // Tag add/remove
    comanda_tag_modificat: { category: 'comenzi', label: 'Tag adăugat sau scos de la comandă (notificare user asociat tag-ului)', recipients: 'persoane_comanda' as RecipientsType, placeholders: 'titlu, client, tag, actiune' },
    // Logistica / Detalii
    logistica_modificata: { category: 'comenzi', label: 'Logistica modificată', recipients: 'agent_si_operators' as RecipientsType, placeholders: 'titlu, client' },
    detalii_modificate: { category: 'comenzi', label: 'Detalii/descriere modificată', recipients: 'agent_si_operators' as RecipientsType, placeholders: 'titlu, client' },
    // Mention & deadline
    comanda_mention: { category: 'comenzi', label: 'Menționat (@) la comandă', recipients: 'persoane_comanda' as RecipientsType, placeholders: 'titlu, client, nume_utilizator, mesaj' },
    deadline_mutat: { category: 'comenzi', label: 'Deadline comandă mutat', recipients: 'agent_si_operators' as RecipientsType, placeholders: 'titlu, client, data_veche, data_noua' },
} as const;

