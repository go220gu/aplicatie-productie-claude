/// <reference path="../pb_data/types.d.ts" />
// O comandă este „în producție” cât timp are operații programate în calendar și nu este livrată sau anulată.
onRecordCreateExecute((e) => { const a = require(`${__hooks}/ajutor.js`); e.record.set('in_productie', a.inProductie(e.record)); a.dataLivrarii(e.app, e.record, ''); e.next(); }, 'comenzi');
onRecordUpdateExecute((e) => { const a = require(`${__hooks}/ajutor.js`); e.record.set('in_productie', a.inProductie(e.record)); a.dataLivrarii(e.app, e.record, e.record.original().getString('status')); e.next(); }, 'comenzi');
