import pb from '@/lib/pocketbase';
import { moduleActive } from '@/lib/module';

/** Modulele alese de firmă, citite o singură dată pe sesiune și împărțite de toate ecranele. */
type Stare = { sesiune: string; active: Set<string> | null; gata: boolean };
const GOL: Stare = { sesiune: '', active: null, gata: false };
let stare = GOL, inCurs = '';
const ascultatori = new Set<() => void>();
const anunta = () => ascultatori.forEach(f => f());
export const citesteModule = () => stare;
export const citesteModuleServer = () => GOL;
export function asculta(f: () => void) { ascultatori.add(f); return () => { ascultatori.delete(f); }; }
export async function incarcaModule(sesiune: string, fortat = false) {
  if (!sesiune || (!fortat && (stare.sesiune === sesiune && stare.gata || inCurs === sesiune))) return;
  inCurs = sesiune;
  try {
    const s = (await pb.collection('app_settings').getList(1, 1, { fields: 'id,module', requestKey: null })).items[0];
    if (inCurs === sesiune) stare = { sesiune, active: moduleActive(s?.module), gata: true };
  } catch { if (inCurs === sesiune && !stare.gata) stare = { sesiune, active: null, gata: true }; }
  finally { if (inCurs === sesiune) inCurs = ''; anunta(); }
}
