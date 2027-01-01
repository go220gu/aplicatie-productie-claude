import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { cautareMentiune, puneMentiunea, tastaMentiuni } from '../lib/mentiuni.ts';

test('căutarea colegului după @, cu diacritice', () => {
  assert.equal(cautareMentiune('salut @Șt'), 'șt');
  assert.equal(cautareMentiune('salut @'), '');
  assert.equal(cautareMentiune('salut @Ana '), null);
  assert.equal(puneMentiunea('salut @Șt', 'Ștefan Pop'), 'salut @Ștefan Pop ');
  assert.equal(puneMentiunea('@a', 'A$& B'), '@A$& B ');
});
test('Enter alege colegul, nu trimite mesajul neterminat', () => {
  const n = ['Ana Popa', 'Ioana Dinu'];
  assert.deepEqual(tastaMentiuni('Enter', false, n, 1, 'ana'), { fel: 'alege', la: 1 });
  assert.deepEqual(tastaMentiuni('Tab', false, n, 0, 'ana'), { fel: 'alege', la: 0 });
  assert.equal(tastaMentiuni('Enter', false, n, 0, 'ana popa'), null);
  assert.equal(tastaMentiuni('Enter', true, n, 0, 'ana'), null);
  assert.equal(tastaMentiuni('Enter', false, [], 0, 'zz'), null);
  assert.deepEqual(tastaMentiuni('ArrowUp', false, n, 0, ''), { fel: 'muta', la: 1 });
  assert.deepEqual(tastaMentiuni('ArrowDown', false, n, 1, ''), { fel: 'muta', la: 0 });
  assert.deepEqual(tastaMentiuni('Escape', false, n, 0, ''), { fel: 'inchide' });
  assert.deepEqual(tastaMentiuni('Enter', false, n, 9, 'a'), { fel: 'alege', la: 1 });
});
test('ferestrele peste pagină se anunță ca ferestre, altfel Escape părăsește pagina', () => {
  // Fără închidere proprie: paznicii de acces și anunțurile de așteptare.
  const fara = ['GardaHala.tsx', 'GardaVerificare.tsx', 'SurveyJobsWorkspace.tsx'], gresite = [];
  const mergi = d => { for (const n of readdirSync(d)) { const f = `${d}/${n}`; if (statSync(f).isDirectory()) { mergi(f); continue; }
    if (!n.endsWith('.tsx') || fara.includes(n)) continue;
    const s = readFileSync(f, 'utf8'), nr = r => (s.match(r) || []).length;
    if (/fixed inset-0/.test(s) && nr(/fixed inset-0/g) > nr(/role="(dialog|alertdialog|menu|status)"|aria-modal|-z-10|<dialog/g)) gresite.push(f); } };
  mergi('app'); mergi('components');
  assert.deepEqual(gresite, []);
});
