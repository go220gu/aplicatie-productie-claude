// Baza izolată a kitului: schema, regulile și verificările reale, într-un dosar temporar, cu date fictive.
import fs from 'node:fs';
import os from 'node:os';
import net from 'node:net';
import path from 'node:path';
import cp from 'node:child_process';
import module from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ts from 'typescript';
import PocketBase from 'pocketbase';

const frontend = path.resolve(import.meta.dirname, '../..'), radacina = path.resolve(frontend, '..');
const gaseste = b => ['', '.ts', '.tsx', '/index.ts'].map(x => b + x).find(f => fs.existsSync(f) && fs.statSync(f).isFile());
module.registerHooks({
  resolve(s, ctx, next) {
    const b = s.startsWith('@/') ? path.join(frontend, s.slice(2)) : /^\.\.?\//.test(s) && ctx.parentURL?.startsWith('file:') ? path.resolve(path.dirname(fileURLToPath(ctx.parentURL)), s) : '';
    const f = b && gaseste(b); return f && /\.tsx?$/.test(f) ? { url: pathToFileURL(f).href, format: 'module', shortCircuit: true } : next(s, ctx);
  },
  load(url, ctx, next) {
    if (!/\.tsx?$/.test(url) || url.includes('node_modules')) return next(url, ctx);
    return { format: 'module', shortCircuit: true, source: ts.transpileModule(fs.readFileSync(fileURLToPath(url), 'utf8'), { fileName: fileURLToPath(url), compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText };
  },
});
export const pocketbase = process.env.WORKFLOW_TEST_POCKETBASE_BINARY || path.join(radacina, 'Test_Output/pocketbase-0.40.6/pocketbase.exe');
const portLiber = () => new Promise(ok => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); }); });
export const PAROLA = 'Fixture-12345';
export async function bazaKit() {
  const dosar = fs.mkdtempSync(path.join(os.tmpdir(), 'vertex-test-')), o = ['--dir', path.join(dosar, 'date'), '--migrationsDir', path.join(radacina, 'kit/pb_migrations')];
  const init = cp.spawnSync(pocketbase, ['superuser', 'upsert', 'server@example.invalid', PAROLA, ...o], { encoding: 'utf8' }); if (init.status) throw Error(init.stderr || init.stdout || String(init.error));
  const port = await portLiber(), url = `http://127.0.0.1:${port}`, p = cp.spawn(pocketbase, ['serve', '--http', `127.0.0.1:${port}`, '--hooksDir', path.join(radacina, 'kit/pb_hooks'), '--automigrate=false', '--hooksWatch=false', ...o], { stdio: 'ignore' });
  for (let i = 0; ; i++) { try { if ((await fetch(`${url}/api/health`)).ok) break; } catch { /* pornește */ } if (i > 150) throw Error('Baza de test nu a pornit.'); await new Promise(r => setTimeout(r, 100)); }
  Object.assign(process.env, { POCKETBASE_URL: url, POCKETBASE_ADMIN_EMAIL: 'server@example.invalid', POCKETBASE_ADMIN_PASSWORD: PAROLA, WORKFLOW_ISSUES_ENABLED: 'true' });
  const client = () => { const c = new PocketBase(url); c.autoCancellation(false); return c; }, db = client(); await db.collection('_superusers').authWithPassword('server@example.invalid', PAROLA);
  const persoana = async (login_name, roluri, extra = {}) => { await db.collection('users').create({ login_name, name: login_name, nume_complet: login_name, roluri, password: PAROLA, passwordConfirm: PAROLA, ...extra }); const c = client(); await c.collection('users').authWithPassword(login_name, PAROLA); return { id: c.authStore.record.id, pb: c, token: c.authStore.token }; };
  return { url, db, client, persoana, inchide: async () => { p.kill(); await new Promise(r => p.once('exit', r)); fs.rmSync(dosar, { recursive: true, force: true }); } };
}
