import assert from 'node:assert/strict';
import test from 'node:test';
import * as u from '../lib/uiCustomization.ts';
test('ordinea firmei se vede la toți, mai puțin la cine și-a făcut propria ordine', () => {
  const baza = u.normalizeCustomization().order, noua = [...baza].reverse();
  // „vechi” a schimbat până la 1.19 numai dimensiunea; „ales” a mutat butoanele.
  const vechi = { ui_preferences: { customization_users: { vechi: { order: baza.slice(0, 8), sidebarScale: 130 }, ales: { order: ['calendar', 'orders'], sidebarScale: 100 } } }, altceva: 1 };
  const f = u.cuOrdineFirma(vechi, noua); assert.equal(f.altceva, 1); assert.deepEqual(u.ordineFirma(f), noua);
  assert.deepEqual(u.userCustomization(f, 'nou').order, noua); assert.deepEqual(u.userCustomization(f, 'vechi').order, noua); assert.equal(u.userCustomization(f, 'vechi').sidebarScale, 130);
  assert.deepEqual(u.userCustomization(f, 'ales').order.slice(0, 2), ['calendar', 'orders']);
  assert.deepEqual(u.userCustomization(u.cuOrdineFirma(f, noua, true), 'ales').order, noua);
  // Cine salvează numai scurtături rămâne legat de ordinea firmei; cine alege ordinea inițială o păstrează.
  const s = u.withUserCustomization(f, 'x', u.userCustomization(f, 'x')); assert.deepEqual(u.userCustomization(u.cuOrdineFirma(s, baza), 'x').order, baza);
  const p = u.withUserCustomization(f, 'y', { ...u.userCustomization(f, 'y'), order: baza }); assert.deepEqual(u.userCustomization(p, 'y').order, baza);
});
test('butonul tras ajunge exact pe locul celui atins, în ambele sensuri', () => {
  assert.deepEqual(u.mutaInOrdine(['a', 'b', 'c', 'd'], 'a', 'c'), ['b', 'c', 'a', 'd']); assert.deepEqual(u.mutaInOrdine(['a', 'b', 'c', 'd'], 'd', 'b'), ['a', 'd', 'b', 'c']); assert.deepEqual(u.mutaInOrdine(['a', 'b'], 'a', 'x'), ['a', 'b']);
});
