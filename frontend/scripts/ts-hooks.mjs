// Permite testelor să importe direct modulele TypeScript ale aplicației.
import fs from 'node:fs'; import module from 'node:module'; import { fileURLToPath } from 'node:url';
module.registerHooks({ resolve(s, c, n) { const t = s.startsWith('@/') ? new URL(`../${s.slice(2)}.ts`, import.meta.url) : s.startsWith('.') && !/\.\w+$/.test(s) ? new URL(`${s}.ts`, c.parentURL) : null; return t && fs.existsSync(fileURLToPath(t)) ? { url: t.href, shortCircuit: true } : n(s, c); },
  load(u, c, n) { return u.endsWith('.json') ? { format: 'json', source: fs.readFileSync(fileURLToPath(u)), shortCircuit: true } : n(u, c); } });
