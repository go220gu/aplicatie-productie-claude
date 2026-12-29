"use client";
import pb from '@/lib/pocketbase';
import { operatorAlertRecipientIds, withOperatorAlertRecipients } from '@/lib/operatorAlertSettings';
import AccesColegi, { type ListaAcces } from '@/components/admin/AccesColegi';
import PaginaAdmin from '@/components/admin/PaginaAdmin';

const setari = async () => (await pb.collection('app_settings').getList(1, 1, { fields: 'id,comenzi_defaults', requestKey: null })).items[0];
const citeste = async (): Promise<ListaAcces> => { const [u, s] = await Promise.all([pb.collection('users').getFullList({ fields: 'id,name,nume_complet,dezactivat', sort: 'name', requestKey: null }), setari()]); return { users: u.filter(x => !x.dezactivat).map(x => ({ id: x.id, name: x.nume_complet || x.name || x.id })), ids: operatorAlertRecipientIds(s?.comenzi_defaults) }; };
// Se citesc din nou setările înainte de scriere, ca dosarele de print și valorile comenzii noi să rămână.
const salveaza = async (ids: string[], l: ListaAcces) => { const s = await setari(), corp = { comenzi_defaults: withOperatorAlertRecipients(s?.comenzi_defaults, ids) }; if (s) await pb.collection('app_settings').update(s.id, corp, { requestKey: null }); else await pb.collection('app_settings').create(corp, { requestKey: null }); return { ...l, ids }; };
export default function AlerteOperatori() {
  return <PaginaAdmin numaiAdmin titlu="Alerte de la operatori" subtitlu="Fereastra care cere confirmare când un operator raportează o problemă sau împinge o lucrare pe a doua zi."><AccesColegi titlu="Cine primește alertele" descriere="Alerta rămâne pe ecran până o confirmă unul dintre ei." gol="Nu ai ales pe nimeni. Fără destinatari, operatorii nu pot trimite alerte și nu pot folosi „Împinge”." citeste={citeste} salveaza={salveaza}/></PaginaAdmin>;
}
