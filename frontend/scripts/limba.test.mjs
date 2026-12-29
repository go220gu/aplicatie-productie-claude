import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {activeaza,tr,trPdf,trSelector,traducator,traduce} from '../lib/limba/motor.ts';
const en=JSON.parse(fs.readFileSync(new URL('../lib/limba/en.json',import.meta.url)));
test('în română textele rămân exact cum sunt scrise',()=>{activeaza(null);assert.equal(tr('Cereri și oferte'),'Cereri și oferte');const p={children:'Cereri'};assert.equal(traduce('div',p),p);});
test('texte întregi, tipare, plural, semne și liste',()=>{
  const t=traducator({'Comandă nouă':'New order','{0} comenzi noi':'{0} new {0:order|orders}','Client':'Customer','În lucru':'In progress','Montaj':'Installation','{0} din {1}':'{0} of {1}','Șterge {0}':'Delete {0}'});
  assert.equal(t('Comandă nouă'),'New order');assert.equal(t(' Comandă nouă '),' New order ');assert.equal(t('1 comenzi noi'),'1 new order');assert.equal(t('5 comenzi noi'),'5 new orders');
  assert.equal(t('Client:'),'Customer:');assert.equal(t('Montaj · Client'),'Installation · Customer');assert.equal(t('Montaj: În lucru'),'Installation: In progress');assert.equal(t('3 din 5'),'3 of 5');assert.equal(t('Șterge În lucru'),'Delete In progress');
});
test('notificările: șablonul, titlul completat și mesajul pe rânduri',()=>{const t=traducator(en);assert.equal(t('Cerere nouă {numar}'),'New request {numar}');assert.equal(t('Cerere nouă C-7\nCafeneaua Miraj · Totem din lemn · are termen cerut'),'New request C-7\nCafeneaua Miraj · Totem din lemn · has a requested due date');});
test('textul scris de oameni nu se traduce pe bucăți',()=>{
  const t=traducator({'{0} din {1}':'{0} of {1}','{0} pe {1}':'{0} on {1}','Montaj':'Installation'});
  for(const s of['Panou din alucobond cu litere decupate','Afiș pe hârtie blueback','Montaj: vineri dimineața la client','Andrei, sună la Montaj'])assert.equal(t(s),s);
});
test('dicționarul: fiecare loc liber din română există și în engleză',()=>{for(const[k,v]of Object.entries(en)){const l=s=>[...new Set(s.match(/\{\w+(?=[:}])/g)||[])].sort().join();assert.equal(l(v),l(k),k);assert(v.trim(),k);}});
test('câmpurile completate de om și valorile rămân neatinse',()=>{activeaza(en);
  const p=traduce('input',{value:'Client',placeholder:'Client'});assert.equal(p.value,'Client');assert.equal(p.placeholder,'Customer');
  assert.equal(traduce('option',{children:'Client'}).value,'Client');assert.equal(traduce('p',{translate:'no',children:'Client'}).children,'Client');
  assert.equal(trSelector('input[aria-label="Caută clienți"]'),`input[aria-label="${en['Caută clienți']}"]`);assert.equal(trPdf('Comanda noua'),en['Comandă nouă']);activeaza(null);});
test('asistentul răspunde în limba firmei', async () => {
  const { CERCETARE, inLimba } = await import('../lib/server/asistent/instructiuni.ts');
  assert.match(inLimba(CERCETARE, 'en'), /engleză britanică/); assert.equal(inLimba(CERCETARE, 'ro'), CERCETARE);
});
test('numărul comenzii se recunoaște, iar textul obișnuit nu se traduce pe jumătate', () => {
  activeaza(en); assert.equal(tr('Comanda CMD-2026-0004'), 'Order CMD-2026-0004'); assert.equal(tr('Comanda lui Popescu'), 'Comanda lui Popescu'); activeaza(null);
});
test('textele compuse se traduc întregi, nu pe jumătate', () => {
  activeaza(en); const t = tr;
  assert.equal(t('Pasul 2 din 11'), 'Step 2 of 11'); assert.equal(t('7 din 7 operații programate · Workflow'), '7 of 7 operations scheduled · Workflow'); assert.equal(t('· Rezolvată'), '· Solved');
  activeaza(null);
});
