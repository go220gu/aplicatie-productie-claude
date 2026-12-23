import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

function handlers(page, names, context) {
  const file = new URL('../app/' + page + '/page.tsx', import.meta.url);
  const source = ts.createSourceFile(file.pathname, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const statements = [];
  function visit(node) {
    if (ts.isVariableDeclaration(node) && names.includes(node.name.getText(source))) {
      statements.push('const ' + node.getText(source) + ';');
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  assert.equal(statements.length, names.length);
  const code = ts.transpileModule(statements.join('\n') + '\nexports.api = {' + names.join(',') + '};', {
    compilerOptions: { target: ts.ScriptTarget.ES2022 }
  }).outputText;
  const exports = {};
  vm.runInNewContext(code, { exports, useCallback: fn => fn, ...context });
  return exports.api;
}

test('switching departments ignores a delayed response for the previous selection', async () => {
  const old = Promise.withResolvers();
  const state = {};
  const { loadDepartmentDetail } = handlers('admin/departments', ['loadDepartmentDetail'], {
    detailVersion: { current: 0 }, WD: [{ v: 1 }],
    COL_DEPARTMENT_MEMBERS: 'members', COL_DEPARTMENT_SCHEDULES: 'schedule',
    pb: {
      filter: (_, params) => params.id,
      collection: name => ({ getFullList: async ({ filter }) => {
        if (filter === 'old') await old.promise;
        if (name === 'members') return [{ user: filter }];
        if (name === 'schedule') return [{ id: filter, weekday: 1 }];
        return [{ id: filter, label: filter }];
      } }),
    },
    setMemberIds: ids => state.members = [...ids],
    setSchedule: rows => state.schedule = rows[0].id,
    setOvertimeRules: rows => state.rule = rows[0].label,
    setOvertimeRuleIdsLoaded: ids => state.ids = [...ids],
    setDetailState: value => state.status = value,
  });
  const pending = loadDepartmentDetail('old');
  await loadDepartmentDetail('new');
  old.resolve();
  await pending;
  assert.deepEqual(state, { members: ['new'], schedule: 'new', rule: 'new', ids: ['new'], status: 'ready' });
});

test('an old attendance request cannot clear a newer report or its alerts', async () => {
  const old = Promise.withResolvers();
  const state = {};
  let first = true;
  const { load } = handlers('admin/pontaj', ['load'], {
    reportVersion: { current: 0 }, canView: true, from: 'a', to: 'b',
    startOfDayIso: x => x, endOfDayIso: x => x,
    COL_PONTAJ_ENTRIES: 'entries', COL_PONTAJ_ALERTS: 'alerts', COL_DEPARTMENTS: 'deps',
    COL_DEPARTMENT_MEMBERS: 'members', COL_DEPARTMENT_SCHEDULES: 'schedule', COL_PONTAJ_OVERTIME_RULES: 'rules',
    pb: { collection: name => ({ getFullList: async () => {
      if (first) { first = false; return old.promise; }
      return ['entries', 'alerts'].includes(name) ? [{ id: name }] : [];
    } }) },
    setRows: rows => state.rows = rows[0]?.id, setAlerts: rows => state.alert = rows[0]?.id,
    setError: value => state.error = value, setLoading: value => state.loading = value,
    setDepartmentsById() {}, setDepartmentByUserId() {}, setScheduleByDepartment() {}, setOtRulesByDepartment() {},
  });
  const pending = load();
  await load();
  old.reject(Error('offline'));
  await pending;
  assert.deepEqual(state, { rows: 'entries', alert: 'alerts', error: null, loading: false });
});

test('an unavailable stock alert list blocks changes and supports retry', async () => {
  let offline = true;
  const context = {
    alarmVersion: { current: 0 }, isReadOnly: false, savingAlarmId: null,
    pb: { collection: name => ({ getFullList: async () => {
      if (name === 'users') return [];
      if (offline) throw Error('offline');
      return [{ id: 'existing' }];
    } }) },
    setAlarmState: value => context.alarmState = value,
    setStockAlerts: rows => context.stockAlerts = rows, setUsersList() {},
  };
  const { fetchAlertsAndUsers } = handlers('magazie', ['fetchAlertsAndUsers'], context);
  await fetchAlertsAndUsers();
  assert.equal(context.alarmState, 'error');
  const blocked = handlers('magazie', ['saveAlarm', 'deactivateAlarm'], context);
  await blocked.saveAlarm('m', 10, ['user']);
  await blocked.deactivateAlarm('m');
  offline = false;
  await fetchAlertsAndUsers();
  assert.equal(context.alarmState, 'ready');
  assert.equal(context.stockAlerts[0].id, 'existing');
});
