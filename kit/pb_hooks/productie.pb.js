/// <reference path="../pb_data/types.d.ts" />
// O comandă este „în producție” cât timp are operații programate în calendar și nu este livrată sau anulată.
onRecordCreateExecute((e) => { e.record.set('in_productie', require(`${__hooks}/ajutor.js`).inProductie(e.record)); e.next(); }, 'comenzi');
onRecordUpdateExecute((e) => { e.record.set('in_productie', require(`${__hooks}/ajutor.js`).inProductie(e.record)); e.next(); }, 'comenzi');
