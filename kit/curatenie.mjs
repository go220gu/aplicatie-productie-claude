// „Fresh install”: datele unei instalări anterioare sunt puse deoparte, fără să fie șterse.
// Este apelat de instalatoare, după oprirea aplicației: node curatenie.mjs pune-deoparte. Mesajele se văd în instalator, care este în engleză.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const baze = () => ['Craftelis', 'Vertex'].map(n => process.platform === 'win32' ? path.join(process.env.ProgramData || 'C:\\ProgramData', n) : path.join('/var/lib', n.toLowerCase()));
export function puneDeoparte(lista = baze(), acum = new Date()) {
  const s = acum.toISOString().replace(/[-:T]/g, '').slice(0, 14), puse = [];
  for (const d of lista) if (fs.existsSync(d) && fs.readdirSync(d).length) { let nou = `${d}-old-${s}`; for (let i = 2; fs.existsSync(nou); i++) nou = `${d}-old-${s}-${i}`; fs.renameSync(d, nou); puse.push(nou); }
  return puse;
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) try {
  if (process.argv[2] !== 'pune-deoparte') throw Error('Unknown command.');
  const p = puneDeoparte(); console.log(p.length ? `Earlier data was kept in: ${p.join(', ')}` : 'No earlier data found.');
} catch (e) { console.error(e.message); process.exit(1); }
