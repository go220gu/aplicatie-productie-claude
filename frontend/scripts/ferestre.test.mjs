// Regula din 1.21: la 1366×768, o fereastră arată tot ce are, fără scroll. Fac excepție listele care cresc oricât.
// Are nevoie de o instalare pornită, cu date de probă:
//   FERESTRE_URL=http://localhost:3100 FERESTRE_UTILIZATOR=… FERESTRE_PAROLA=… node --test scripts/ferestre.test.mjs
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { FERESTRE_URL: adresa, FERESTRE_UTILIZATOR: utilizator, FERESTRE_PAROLA: parola } = process.env;
let chromium; try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch { try { ({ chromium } = createRequire('/opt/')('playwright')); } catch { /* fără browser */ } }
const skip = !adresa || !utilizator || !parola ? 'fără instalare de probă' : !chromium ? 'fără browser' : false;
const buton = (p, nume) => p.getByRole('button', { name: nume }).first().click();

/** pagina, numele ferestrei, cum se deschide; `liste` = zonele care au voie să crească. */
export const FERESTRE = [
  ['/', 'Personalizează Acasă', p => buton(p, 'Personalizează')],
  ['/', 'Activitate colegi', p => buton(p, 'Activitate colegi')],
  ['/comenzi', 'Opțiunile tabului', p => p.locator('button[title^="Opțiunile tabului"], button[title^="Opțiuni tab"], button[title^="Setări"]').first().click()],
  ['/comenzi', 'Meniul comenzii', p => p.locator('[data-orders-table] tbody tr').nth(2).click({ button: 'right', position: { x: 300, y: 12 } })],
  ['/calendar', 'Cartonașul din calendar', p => p.locator('.cartonas').first().click()],
  ['/admin/users', 'Cont nou', p => buton(p, 'Cont nou')],
  ['/admin/users', 'Modifică un cont', p => p.getByRole('button', { name: /^Modifică Dan/ }).click()],
  ['/magazie', 'Material nou', p => buton(p, 'Material nou')],
  ['/magazie', 'Categorii', p => buton(p, 'Categorii'), 'ul'],
  ['/admin/notificari', 'Regulă nouă', p => buton(p, /Regulă nouă/)],
  ['/logistica', 'Confirmă livrarea', p => buton(p, 'Confirmă livrarea')],
  ['/panou', 'Card nou', p => buton(p, /Card nou/i)],
  ['/probleme', 'Semnalează problemă', p => buton(p, /Semnalează/)],
  ['/campanii', 'Campanie nouă', p => buton(p, 'Campanie nouă')],
];
/** Cât conținut rămâne ascuns în fereastra deschisă și cât iese ea din ecran. */
export const masoara = lista => {
  const f = [...document.querySelectorAll('dialog[open], [role=dialog], [data-fereastra]')].filter(e => e.getClientRects().length).at(-1);
  if (!f) return null;
  const ascuns = [f, ...f.querySelectorAll('*')].filter(e => /auto|scroll/.test(getComputedStyle(e).overflowY) && e.tagName !== 'TEXTAREA' && !(lista && (e.matches(lista) || e.closest(lista) || e.querySelector(lista)))).map(e => e.scrollHeight - e.clientHeight);
  const r = f.getBoundingClientRect(); return { ascuns: Math.max(0, ...ascuns), iese: Math.round(Math.max(0, -r.top, r.bottom - innerHeight, -r.left, r.right - innerWidth)) };
};

let browser, context; after(() => browser?.close());
test('ferestrele încap la 1366×768', { skip, timeout: 120_000 }, async t => {
  browser = await chromium.launch(); context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const intrare = await context.newPage(); await intrare.goto(`${adresa}/login`);
  await intrare.locator('input').first().fill(utilizator); await intrare.locator('input[type=password]').fill(parola); await intrare.keyboard.press('Enter');
  await intrare.waitForURL(u => !u.pathname.startsWith('/login'), { timeout: 30_000 });
  const rest = [...FERESTRE], lucrator = async () => { for (let x; (x = rest.shift());) { const [cale, nume, deschide, lista] = x; await t.test(nume, async () => {
    const p = await context.newPage(); p.setDefaultTimeout(15_000);
    try { await p.goto(adresa + cale); await p.waitForTimeout(1500); await deschide(p); await p.waitForTimeout(1500); const m = await p.evaluate(masoara, lista || ''); assert.ok(m, 'fereastra nu s-a deschis'); assert.deepEqual(m, { ascuns: m.ascuns <= 2 ? m.ascuns : 0, iese: 0 }, nume); }
    finally { if (process.env.FERESTRE_POZE) await p.screenshot({ path: `${process.env.FERESTRE_POZE}/${nume.replace(/\W+/g, '-')}.png` }); await p.close(); }
  }); } };
  await Promise.all([lucrator(), lucrator(), lucrator()]);
});
