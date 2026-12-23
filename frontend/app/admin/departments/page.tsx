"use client";

import React, { useCallback, useEffect, useState } from "react";
import Sidebar from "@/components/Sidebar";
import pb from "@/lib/pocketbase";
import { usePermissions } from "@/hooks/usePermissions";
import { useAuth } from "@/context/AuthProvider";
import { useLanguage } from "@/context/LanguageContext";
import type { Department, DepartmentMember, DepartmentSchedule, OvertimeRule, PontajUser } from "@/lib/pontaj";
import { COL_DEPARTMENTS, COL_DEPARTMENT_MEMBERS, COL_DEPARTMENT_SCHEDULES } from "@/lib/pontaj";
import { Plus, Save, Trash2 } from "lucide-react";

const WD = [
  { v: 1, key: "dept_day_mon" as const },
  { v: 2, key: "dept_day_tue" as const },
  { v: 3, key: "dept_day_wed" as const },
  { v: 4, key: "dept_day_thu" as const },
  { v: 5, key: "dept_day_fri" as const },
  { v: 6, key: "dept_day_sat" as const },
  { v: 7, key: "dept_day_sun" as const },
];

type ScheduleRow = Omit<DepartmentSchedule, "id" | "department"> & { id?: string };
type OvertimeRuleRow = Omit<OvertimeRule, "id" | "department"> & { id?: string };

export default function AdminDepartmentsPage() {
  const { t } = useLanguage();
  const { can, loading: permLoading } = usePermissions();
  const { isAdmin } = useAuth();
  const canEdit =
    (isAdmin && can("zona_admin") !== "none") || can("pontaj_admin") !== "none";

  const [departments, setDepartments] = useState<Department[]>([]);
  const [users, setUsers] = useState<PontajUser[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [memberIds, setMemberIds] = useState<Set<string>>(new Set());
  const [schedule, setSchedule] = useState<ScheduleRow[]>(() =>
    WD.map((d) => ({ weekday: d.v, time_start: "09:00", time_end: "17:00" }))
  );
  const [overtimeRules, setOvertimeRules] = useState<OvertimeRuleRow[]>([]);
  const [overtimeRuleIdsLoaded, setOvertimeRuleIdsLoaded] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadDepartments = useCallback(async () => {
    const list = await pb.collection(COL_DEPARTMENTS).getFullList<Department>({ sort: "name", requestKey: null });
    setDepartments(list);
    return list;
  }, []);

  const loadUsers = useCallback(async () => {
    const list = await pb.collection("users").getFullList<PontajUser>({
      sort: "email",
      fields: "id,email,name",
      requestKey: null,
    });
    setUsers(list);
  }, []);

  useEffect(() => {
    if (!canEdit) {
      setLoading(false);
      return;
    }
    (async () => {
      try {
        await Promise.all([loadDepartments(), loadUsers()]);
      } finally {
        setLoading(false);
      }
    })();
  }, [canEdit, loadDepartments, loadUsers]);

  const detailVersion = React.useRef(0);
  const [detailState, setDetailState] = useState<"loading" | "ready" | "error">("ready");

  const loadDepartmentDetail = async (deptId: string) => {
    const version = ++detailVersion.current;
    setDetailState("loading");
    try {
      const [members, rules, otRules] = await Promise.all([
        pb.collection(COL_DEPARTMENT_MEMBERS).getFullList<DepartmentMember>({
          filter: pb.filter("department={:id} && active=true", { id: deptId }), requestKey: null,
        }),
        pb.collection(COL_DEPARTMENT_SCHEDULES).getFullList<DepartmentSchedule>({
          filter: pb.filter("department={:id}", { id: deptId }), requestKey: null,
        }),
        pb.collection("pontaj_overtime_rules").getFullList<OvertimeRule>({
          filter: pb.filter("department={:id}", { id: deptId }),
          sort: "applies_to,threshold_minutes_after_schedule", requestKey: null,
        }),
      ]);
      if (version !== detailVersion.current) return;
      const ids = new Set<string>();
      members.forEach((m) => {
        if (m.user) ids.add(m.user);
      });
      setMemberIds(ids);

      const byWd = new Map<number, { time_start: string; time_end: string; id?: string }>();
      rules.forEach((r) => {
        byWd.set(r.weekday, { time_start: r.time_start || "09:00", time_end: r.time_end || "17:00", id: r.id });
      });
      setSchedule(
        WD.map((d) => {
          const ex = byWd.get(d.v);
          return {
            weekday: d.v,
            time_start: ex?.time_start || "09:00",
            time_end: ex?.time_end || "17:00",
            id: ex?.id,
          };
        })
      );

      const mapped: OvertimeRule[] = otRules.map((r) => ({
        id: r.id,
        label: r.label || "Overtime",
        applies_to: r.applies_to === "weekend" ? "weekend" : "weekday",
        multiplier: Number(r.multiplier ?? 1),
        threshold_minutes_after_schedule: Number(r.threshold_minutes_after_schedule ?? 0),
      }));
      setOvertimeRules(mapped);
      setOvertimeRuleIdsLoaded(mapped.map((r) => r.id).filter(Boolean));
      setDetailState("ready");
    } catch (error) {
      if (version !== detailVersion.current) return;
      setDetailState("error");
      throw error;
    }
  };

  const selectDepartment = async (id: string | null) => {
    setSelectedId(id);
    if (!id) {
      detailVersion.current++;
      setDetailState("ready");
      setName("");
      setCode("");
      setMemberIds(new Set());
      setSchedule(WD.map((d) => ({ weekday: d.v, time_start: "09:00", time_end: "17:00" })));
      setOvertimeRules([]);
      setOvertimeRuleIdsLoaded([]);
      return;
    }
    const d = departments.find((x) => x.id === id);
    setName(d?.name || "");
    setCode(d?.code || "");
    await loadDepartmentDetail(id).catch(error => console.error(error));
  };

  const createDepartment = async () => {
    if (!canEdit) return;
    setSaving(true);
    try {
      const rec = await pb.collection(COL_DEPARTMENTS).create({ name: t("dept_new_name"), code: "", active: true });
      const list = await loadDepartments();
      const d = list.find((x) => x.id === rec.id);
      setSelectedId(rec.id);
      setName(d?.name || t("dept_new_name"));
      setCode("");
      setMemberIds(new Set());
      setSchedule(WD.map((w) => ({ weekday: w.v, time_start: "09:00", time_end: "17:00" })));
      setOvertimeRules([
        {
          label: "Overtime săptămână",
          applies_to: "weekday",
          multiplier: 1.5,
          threshold_minutes_after_schedule: 0,
        },
        {
          label: "Overtime weekend",
          applies_to: "weekend",
          multiplier: 2,
          threshold_minutes_after_schedule: 0,
        },
      ]);
      setOvertimeRuleIdsLoaded([]);
      await loadDepartmentDetail(rec.id);
    } catch (e: unknown) {
      alert((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const saveDepartment = async () => {
    if (!selectedId || !canEdit || detailState !== "ready" || saving) return;
    setSaving(true);
    try {
      await pb.collection(COL_DEPARTMENTS).update(selectedId, { name, code, active: true });

      const existing = await pb.collection(COL_DEPARTMENT_MEMBERS).getFullList<DepartmentMember>({
        filter: `department="${selectedId}"`,
        requestKey: null,
      });
      const existingByUser = new Map(existing.map((m) => [m.user, m]));

      for (const u of users) {
        const want = memberIds.has(u.id);
        const row = existingByUser.get(u.id);
        if (want && !row) {
          await pb.collection(COL_DEPARTMENT_MEMBERS).create({
            department: selectedId,
            user: u.id,
            active: true,
          });
        } else if (!want && row) {
          await pb.collection(COL_DEPARTMENT_MEMBERS).update(row.id, { active: false });
        } else if (want && row && row.active === false) {
          await pb.collection(COL_DEPARTMENT_MEMBERS).update(row.id, { active: true });
        }
      }

      for (const row of schedule) {
        if (row.id) {
          await pb.collection(COL_DEPARTMENT_SCHEDULES).update(row.id, {
            time_start: row.time_start,
            time_end: row.time_end,
          });
        } else {
          await pb.collection(COL_DEPARTMENT_SCHEDULES).create({
            department: selectedId,
            weekday: row.weekday,
            time_start: row.time_start,
            time_end: row.time_end,
          });
        }
      }

      // Overtime rules: upsert + delete removed
      const currentIds = new Set<string>();
      for (const r of overtimeRules) {
        const payload = {
          department: selectedId,
          label: r.label || "Overtime",
          applies_to: r.applies_to,
          multiplier: Number.isFinite(r.multiplier) ? r.multiplier : 1,
          threshold_minutes_after_schedule: Number.isFinite(r.threshold_minutes_after_schedule)
            ? r.threshold_minutes_after_schedule
            : 0,
        };
        if (r.id) {
          await pb.collection("pontaj_overtime_rules").update(r.id, payload);
          currentIds.add(r.id);
        } else {
          const created = await pb.collection("pontaj_overtime_rules").create(payload);
          if (created?.id) currentIds.add(created.id);
        }
      }
      for (const oldId of overtimeRuleIdsLoaded) {
        if (!currentIds.has(oldId)) {
          await pb.collection("pontaj_overtime_rules").delete(oldId).catch(() => {});
        }
      }
      await loadDepartmentDetail(selectedId);
      alert(t("dept_saved_ok"));
      await loadDepartments();
    } catch (e: unknown) {
      alert((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const deleteDepartment = async () => {
    if (!selectedId || !canEdit || detailState !== "ready" || saving) return;
    if (!confirm(t("dept_confirm_delete"))) return;
    setSaving(true);
    try {
      const members = await pb.collection(COL_DEPARTMENT_MEMBERS).getFullList<DepartmentMember>({
        filter: `department="${selectedId}"`,
        requestKey: null,
      });
      for (const m of members) {
        await pb.collection(COL_DEPARTMENT_MEMBERS).delete(m.id);
      }
      const rules = await pb.collection(COL_DEPARTMENT_SCHEDULES).getFullList<DepartmentSchedule>({
        filter: `department="${selectedId}"`,
        requestKey: null,
      });
      for (const r of rules) {
        await pb.collection(COL_DEPARTMENT_SCHEDULES).delete(r.id);
      }
      await pb.collection(COL_DEPARTMENTS).delete(selectedId);
      await loadDepartments();
      await selectDepartment(null);
    } catch (e: unknown) {
      alert((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  if (permLoading) {
    return (
      <div className="flex min-h-screen bg-slate-50">
        <Sidebar />
        <main className="w-full md:ml-64 p-8 text-slate-500">{t("checking_permissions")}</main>
      </div>
    );
  }

  if (!canEdit) {
    return (
      <div className="flex min-h-screen bg-slate-50">
        <Sidebar />
        <main className="w-full md:ml-64 p-8 text-slate-600">{t("dept_no_access")}</main>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-slate-50">
      <Sidebar />
      <main className="w-full md:ml-64 p-6 md:p-8 max-w-5xl">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <h1 className="text-2xl font-bold text-slate-800">{t("dept_page_title")}</h1>
          <button
            type="button"
            onClick={createDepartment}
            disabled={saving || detailState === "loading"}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-50"
          >
            <Plus size={18} /> {t("dept_new")}
          </button>
        </div>

        {loading ? (
          <p className="text-slate-500">{t("loading")}</p>
        ) : (
          <div className="grid md:grid-cols-[220px_1fr] gap-6">
            <div className="bg-white rounded-xl border border-slate-200 p-3 space-y-1 max-h-[70vh] overflow-y-auto">
              {departments.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  disabled={saving}
                  onClick={() => selectDepartment(d.id)}
                  className={`w-full text-left px-3 py-2 rounded-lg text-sm ${
                    selectedId === d.id ? "bg-indigo-100 text-indigo-900 font-semibold" : "hover:bg-slate-50 text-slate-700"
                  }`}
                >
                  {d.name || d.id}
                </button>
              ))}
              {departments.length === 0 && <p className="text-xs text-slate-400 px-2">{t("dept_empty_list")}</p>}
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-6">
              {!selectedId ? (
                <p className="text-slate-500">{t("dept_select_hint")}</p>
              ) : detailState === "loading" ? (
                <p role="status">{t("loading")}</p>
              ) : detailState === "error" ? (
                <p role="alert">Datele departamentului nu au putut fi citite. <button type="button" className="underline" onClick={() => selectDepartment(selectedId)}>Reîncearcă</button></p>
              ) : (
                <>
                  <div className="grid sm:grid-cols-2 gap-4">
                    <label className="block">
                      <span className="text-xs font-bold text-slate-400 uppercase">{t("dept_name")}</span>
                      <input
                        className="mt-1 w-full border rounded-lg px-3 py-2 text-sm"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                      />
                    </label>
                    <label className="block">
                      <span className="text-xs font-bold text-slate-400 uppercase">{t("dept_code")}</span>
                      <input
                        className="mt-1 w-full border rounded-lg px-3 py-2 text-sm"
                        value={code}
                        onChange={(e) => setCode(e.target.value)}
                      />
                    </label>
                  </div>

                  <div>
                    <h3 className="text-sm font-bold text-slate-700 mb-2">{t("dept_members")}</h3>
                    <div className="max-h-48 overflow-y-auto border rounded-lg divide-y divide-slate-100">
                      {users.map((u) => (
                        <label key={u.id} className="flex items-center gap-2 px-3 py-2 text-sm hover:bg-slate-50 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={memberIds.has(u.id)}
                            onChange={(e) => {
                              const next = new Set(memberIds);
                              if (e.target.checked) next.add(u.id);
                              else next.delete(u.id);
                              setMemberIds(next);
                            }}
                          />
                          <span>{u.name || u.email}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  <div>
                    <h3 className="text-sm font-bold text-slate-700 mb-2">{t("dept_schedule")}</h3>
                    <p className="text-xs text-slate-500 mb-3">{t("dept_schedule_hint")}</p>
                    <div className="space-y-2">
                      {schedule.map((row, idx) => {
                        const labelKey = WD.find((w) => w.v === row.weekday)?.key || "dept_day_mon";
                        return (
                          <div key={row.weekday} className="flex flex-wrap items-center gap-2 text-sm">
                            <span className="w-28 font-medium text-slate-600">{t(labelKey)}</span>
                            <input
                              type="time"
                              className="border rounded px-2 py-1"
                              value={row.time_start}
                              onChange={(e) => {
                                const next = [...schedule];
                                next[idx] = { ...row, time_start: e.target.value };
                                setSchedule(next);
                              }}
                            />
                            <span className="text-slate-400">–</span>
                            <input
                              type="time"
                              className="border rounded px-2 py-1"
                              value={row.time_end}
                              onChange={(e) => {
                                const next = [...schedule];
                                next[idx] = { ...row, time_end: e.target.value };
                                setSchedule(next);
                              }}
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <h3 className="text-sm font-bold text-slate-700 mb-2">Tipologii overtime</h3>
                    <div className="space-y-2">
                      {overtimeRules.map((r, idx) => (
                        <div key={r.id || `new-${idx}`} className="grid md:grid-cols-[1fr_120px_120px_140px_40px] gap-2 items-center">
                          <input
                            className="border rounded px-2 py-1 text-sm"
                            value={r.label}
                            onChange={(e) => {
                              const next = [...overtimeRules];
                              next[idx] = { ...r, label: e.target.value };
                              setOvertimeRules(next);
                            }}
                            placeholder="Ex: Overtime weekend"
                          />
                          <select
                            className="border rounded px-2 py-1 text-sm"
                            value={r.applies_to}
                            onChange={(e) => {
                              const next = [...overtimeRules];
                              next[idx] = {
                                ...r,
                                applies_to: e.target.value === "weekend" ? "weekend" : "weekday",
                              };
                              setOvertimeRules(next);
                            }}
                          >
                            <option value="weekday">Săptămână</option>
                            <option value="weekend">Weekend</option>
                          </select>
                          <input
                            type="number"
                            step="0.1"
                            className="border rounded px-2 py-1 text-sm"
                            value={r.multiplier}
                            onChange={(e) => {
                              const next = [...overtimeRules];
                              next[idx] = { ...r, multiplier: Number(e.target.value) || 1 };
                              setOvertimeRules(next);
                            }}
                            placeholder="x1.5"
                            title="Multiplicator"
                          />
                          <input
                            type="number"
                            className="border rounded px-2 py-1 text-sm"
                            value={r.threshold_minutes_after_schedule}
                            onChange={(e) => {
                              const next = [...overtimeRules];
                              next[idx] = { ...r, threshold_minutes_after_schedule: Number(e.target.value) || 0 };
                              setOvertimeRules(next);
                            }}
                            placeholder="Prag minute"
                            title="Prag minim minute overtime"
                          />
                          <button
                            type="button"
                            className="text-red-600 hover:text-red-800 font-bold"
                            onClick={() => {
                              const next = overtimeRules.filter((_, i) => i !== idx);
                              setOvertimeRules(next);
                            }}
                            title="Șterge regulă"
                          >
                            ×
                          </button>
                        </div>
                      ))}
                      <button
                        type="button"
                        className="text-sm font-semibold text-indigo-700 hover:text-indigo-900"
                        onClick={() =>
                          setOvertimeRules((prev) => [
                            ...prev,
                            {
                              label: "Overtime",
                              applies_to: "weekday",
                              multiplier: 1.5,
                              threshold_minutes_after_schedule: 0,
                            },
                          ])
                        }
                      >
                        + Adaugă tip overtime
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-3 pt-2">
                    <button
                      type="button"
                      onClick={saveDepartment}
                      disabled={saving}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-blue-600 text-white font-semibold text-sm hover:bg-blue-700 disabled:opacity-50"
                    >
                      <Save size={18} /> {t("dept_save")}
                    </button>
                    <button
                      type="button"
                      onClick={deleteDepartment}
                      disabled={saving}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-red-50 text-red-700 border border-red-200 font-semibold text-sm hover:bg-red-100"
                    >
                      <Trash2 size={18} /> {t("dept_delete")}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
