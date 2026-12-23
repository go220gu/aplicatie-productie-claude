"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Sidebar from "@/components/Sidebar";
import pb from "@/lib/pocketbase";
import { usePermissions } from "@/hooks/usePermissions";
import { useAuth } from "@/context/AuthProvider";
import { useLanguage } from "@/context/LanguageContext";
import {
  COL_DEPARTMENT_MEMBERS,
  COL_DEPARTMENT_SCHEDULES,
  COL_DEPARTMENTS,
  type PontajEntry, type PontajAlert, type Department, type DepartmentMember, type DepartmentSchedule, type OvertimeRule,
  COL_PONTAJ_ALERTS,
  COL_PONTAJ_ENTRIES,
  COL_PONTAJ_OVERTIME_RULES,
} from "@/lib/pontaj";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { FileDown, RefreshCw, Bell } from "lucide-react";

function toLocalDateStr(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function startOfDayIso(dateStr: string) {
  const d = new Date(dateStr + "T00:00:00");
  return d.toISOString();
}

function endOfDayIso(dateStr: string) {
  const d = new Date(dateStr + "T23:59:59.999");
  return d.toISOString();
}

function userLabel(u: { email?: string; name?: string; id?: string } | string | undefined) {
  if (!u) return "—";
  if (typeof u === "string") return u;
  return u.name || u.email || u.id || "—";
}

function minutesBetween(startIso?: string, endIso?: string) {
  if (!startIso || !endIso) return 0;
  const s = new Date(startIso).getTime();
  const e = new Date(endIso).getTime();
  if (!Number.isFinite(s) || !Number.isFinite(e) || e <= s) return 0;
  return Math.round((e - s) / 60000);
}

function hmToMinutes(hm?: string) {
  if (!hm || !hm.includes(":")) return 0;
  const [h, m] = hm.split(":").map((x) => Number(x));
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return h * 60 + m;
}

function formatMinutesHuman(mins: number) {
  const m = Math.max(0, Math.round(mins || 0));
  const h = Math.floor(m / 60);
  const r = m % 60;
  return `${h}h ${String(r).padStart(2, "0")}m`;
}

export default function AdminPontajPage() {
  const { t } = useLanguage();
  const { can, loading: permLoading } = usePermissions();
  const { isAdmin } = useAuth();
  const [from, setFrom] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 7);
    return toLocalDateStr(d);
  });
  const [to, setTo] = useState(() => toLocalDateStr(new Date()));
  const [rows, setRows] = useState<PontajEntry[]>([]);
  const [alerts, setAlerts] = useState<PontajAlert[]>([]);
  const [selectedDepartmentId, setSelectedDepartmentId] = useState<string>("all");
  const [selectedUserId, setSelectedUserId] = useState<string>("all");
  const [departmentsById, setDepartmentsById] = useState<Record<string, string>>({});
  const [departmentByUserId, setDepartmentByUserId] = useState<Record<string, string>>({});
  const [scheduleByDepartment, setScheduleByDepartment] = useState<Record<string, Record<number, { start: string; end: string }>>>({});
  const [otRulesByDepartment, setOtRulesByDepartment] = useState<
    Record<string, Array<{ label: string; applies_to: "weekday" | "weekend"; multiplier: number; threshold: number }>>
  >({});
  const [expandedPairRows, setExpandedPairRows] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const canView =
    (isAdmin && can("zona_admin") !== "none") || can("pontaj_admin") !== "none";

  const reportVersion = React.useRef(0);
  const load = useCallback(async () => {
    const version = ++reportVersion.current;
    if (!canView) return;
    setLoading(true);
    setError(null);
    try {
      const start = startOfDayIso(from);
      const end = endOfDayIso(to);
      const filter = `created >= "${start}" && created <= "${end}"`;
      const list = await pb.collection(COL_PONTAJ_ENTRIES).getFullList<PontajEntry>({
        filter,
        sort: "-created",
        expand: "user",
        requestKey: null,
      });
      if (version !== reportVersion.current) return;

      const [deps, members, schedules, otRules] = await Promise.all([
        pb.collection(COL_DEPARTMENTS).getFullList<Department>({ fields: "id,name", requestKey: null }).catch(() => []),
        pb
          .collection(COL_DEPARTMENT_MEMBERS)
          .getFullList<DepartmentMember>({ filter: "active=true", fields: "id,user,department", requestKey: null })
          .catch(() => []),
        pb
          .collection(COL_DEPARTMENT_SCHEDULES)
          .getFullList<DepartmentSchedule>({ fields: "id,department,weekday,time_start,time_end", requestKey: null })
          .catch(() => []),
        pb
          .collection(COL_PONTAJ_OVERTIME_RULES)
          .getFullList<OvertimeRule>({ fields: "id,department,label,applies_to,multiplier,threshold_minutes_after_schedule", requestKey: null })
          .catch(() => []),
      ]);

      if (version !== reportVersion.current) return;
      setRows(list);
      const depMap: Record<string, string> = {};
      deps.forEach((d) => {
        if (d?.id) depMap[d.id] = d?.name || d.id;
      });
      setDepartmentsById(depMap);

      const memberMap: Record<string, string> = {};
      members.forEach((m) => {
        if (m?.user && m?.department) memberMap[String(m.user)] = String(m.department);
      });
      setDepartmentByUserId(memberMap);

      const schedMap: Record<string, Record<number, { start: string; end: string }>> = {};
      schedules.forEach((s) => {
        const dep = String(s.department || "");
        if (!dep) return;
        if (!schedMap[dep]) schedMap[dep] = {};
        const wd = Number(s.weekday);
        schedMap[dep][wd] = { start: s.time_start || "09:00", end: s.time_end || "17:00" };
      });
      setScheduleByDepartment(schedMap);

      const rulesMap: Record<string, Array<{ label: string; applies_to: "weekday" | "weekend"; multiplier: number; threshold: number }>> = {};
      otRules.forEach((r) => {
        const dep = String(r.department || "");
        if (!dep) return;
        if (!rulesMap[dep]) rulesMap[dep] = [];
        rulesMap[dep].push({
          label: r.label || "Overtime",
          applies_to: r.applies_to === "weekend" ? "weekend" : "weekday",
          multiplier: Number(r.multiplier ?? 1),
          threshold: Number(r.threshold_minutes_after_schedule ?? 0),
        });
      });
      Object.keys(rulesMap).forEach((k) => {
        rulesMap[k].sort((a, b) => a.threshold - b.threshold);
      });
      setOtRulesByDepartment(rulesMap);

      const al = await pb.collection(COL_PONTAJ_ALERTS).getFullList<PontajAlert>({
        filter: "resolved=false",
        sort: "-created",
        expand: "user,other_user",
        requestKey: null,
      });
      if (version === reportVersion.current) setAlerts(al);
    } catch (e: unknown) {
      if (version !== reportVersion.current) return;
      setError(e instanceof Error ? e.message : String(e));
      setRows([]);
      setAlerts([]);
    } finally {
      if (version === reportVersion.current) setLoading(false);
    }
  }, [canView, from, to]);

  useEffect(() => {
    load();
  }, [load]);

  const byDay = useMemo(() => {
    type Summary = {
      userId: string;
      userName: string;
      departmentId: string;
      departmentName: string;
      pairs: Array<{ in: string; out: string }>;
      pairsText: string;
      pairsCount: number;
      inTime: string;
      inLoc: string;
      inDevice: string;
      outTime: string;
      outLoc: string;
      outDevice: string;
      exceptions: string;
      workedMin: number;
      overtimeText: string;
      overtimeByType: Record<string, number>;
    };

    const grouped = new Map<string, PontajEntry[]>();
    for (const r of rows) {
      const d = new Date(r.created);
      const dateKey = toLocalDateStr(d);
      const userId = String(r.user || r.expand?.user?.id || "");
      const key = `${dateKey}__${userId}`;
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key)!.push(r);
    }

    const byDate = new Map<string, Summary[]>();
    for (const [k, items] of grouped.entries()) {
      const [dateKey, userId] = k.split("__");
      const sorted = [...items].sort(
        (a, b) => new Date(a.created).getTime() - new Date(b.created).getTime()
      );
      // Construim explicit perechile sosire-plecare ca să fie vizibile în raport.
      const pairSegments: string[] = [];
      const pairRows: Array<{ in: string; out: string }> = [];
      let pendingIn: PontajEntry | null = null;
      for (const ev of sorted) {
        const tm = new Date(ev.created).toLocaleTimeString("ro-RO", { hour: "2-digit", minute: "2-digit" });
        if (ev.event_type === "sosire") {
          if (pendingIn) {
            const prevTm = new Date(pendingIn.created).toLocaleTimeString("ro-RO", { hour: "2-digit", minute: "2-digit" });
            pairSegments.push(`${prevTm} - —`);
            pairRows.push({ in: prevTm, out: "—" });
          }
          pendingIn = ev;
        } else if (ev.event_type === "plecare") {
          if (pendingIn) {
            const inTm = new Date(pendingIn.created).toLocaleTimeString("ro-RO", { hour: "2-digit", minute: "2-digit" });
            pairSegments.push(`${inTm} - ${tm}`);
            pairRows.push({ in: inTm, out: tm });
            pendingIn = null;
          } else {
            pairSegments.push(`— - ${tm}`);
            pairRows.push({ in: "—", out: tm });
          }
        }
      }
      if (pendingIn) {
        const inTm = new Date(pendingIn.created).toLocaleTimeString("ro-RO", { hour: "2-digit", minute: "2-digit" });
        pairSegments.push(`${inTm} - —`);
        pairRows.push({ in: inTm, out: "—" });
      }

      const firstIn = sorted.find((x) => x.event_type === "sosire") || sorted[0];
      const lastOut =
        [...sorted].reverse().find((x) => x.event_type === "plecare") ||
        sorted[sorted.length - 1];
      const exceptions = Array.from(
        new Set(
          sorted
            .map((x) => (x.exception_note || "").trim())
            .filter(Boolean)
        )
      ).join(" | ");

      const userName = userLabel(firstIn?.expand?.user || userId);
      const depId = departmentByUserId[userId] || "";
      const departmentName = depId ? departmentsById[depId] || depId : "—";

      const inLoc =
        firstIn?.lat != null && firstIn?.lng != null
          ? `${Number(firstIn.lat).toFixed(4)}, ${Number(firstIn.lng).toFixed(4)}`
          : "—";
      const outLoc =
        lastOut?.lat != null && lastOut?.lng != null
          ? `${Number(lastOut.lat).toFixed(4)}, ${Number(lastOut.lng).toFixed(4)}`
          : "—";
      const inTime = firstIn?.created ? new Date(firstIn.created).toLocaleTimeString("ro-RO", { hour: "2-digit", minute: "2-digit" }) : "—";
      const outTime = lastOut?.created ? new Date(lastOut.created).toLocaleTimeString("ro-RO", { hour: "2-digit", minute: "2-digit" }) : "—";
      const workedMin = minutesBetween(firstIn?.created, lastOut?.created);

      const d = new Date(dateKey + "T00:00:00");
      const wd = d.getDay() === 0 ? 7 : d.getDay();
      const isWeekend = wd === 6 || wd === 7;

      const schedule = depId ? scheduleByDepartment?.[depId]?.[wd] : undefined;
      const scheduleMin = schedule
        ? Math.max(0, hmToMinutes(schedule.end) - hmToMinutes(schedule.start))
        : 0;
      const overtimeCandidate = isWeekend
        ? workedMin
        : Math.max(0, workedMin - scheduleMin);

      let overtimeText = "—";
      const overtimeByType: Record<string, number> = {};
      if (overtimeCandidate > 0) {
        const rules = (depId ? otRulesByDepartment?.[depId] : []) || [];
        const appliesTo = isWeekend ? "weekend" : "weekday";
        const applicable = rules
          .filter((r) => r.applies_to === appliesTo && overtimeCandidate >= (r.threshold || 0))
          .sort((a, b) => b.threshold - a.threshold);
        if (applicable.length > 0) {
          const rule = applicable[0];
          overtimeText = `${formatMinutesHuman(overtimeCandidate)} (${rule.label} x${rule.multiplier})`;
          overtimeByType[rule.label || "Overtime"] = overtimeCandidate;
        } else {
          overtimeText = formatMinutesHuman(overtimeCandidate);
          overtimeByType["Overtime"] = overtimeCandidate;
        }
      }

      const row: Summary = {
        userId,
        userName,
        departmentId: depId,
        departmentName,
        pairs: pairRows,
        pairsText: pairSegments.join(" | "),
        pairsCount: pairSegments.length,
        inTime,
        inLoc,
        inDevice: firstIn?.device_id || "—",
        outTime,
        outLoc,
        outDevice: lastOut?.device_id || "—",
        exceptions: exceptions || "—",
        workedMin,
        overtimeText,
        overtimeByType,
      };

      if (!byDate.has(dateKey)) byDate.set(dateKey, []);
      byDate.get(dateKey)!.push(row);
    }

    const keys = Array.from(byDate.keys()).sort((a, b) => b.localeCompare(a));
    const list = keys.map((date) => ({ date, items: byDate.get(date)! }));
    return list
      .map((g) => ({
        date: g.date,
        items: g.items.filter((x) => {
          if (selectedDepartmentId !== "all" && x.departmentId !== selectedDepartmentId) return false;
          if (selectedUserId !== "all" && x.userId !== selectedUserId) return false;
          return true;
        }),
      }))
      .filter((g) => g.items.length > 0);
  }, [
    rows,
    departmentByUserId,
    departmentsById,
    scheduleByDepartment,
    otRulesByDepartment,
    selectedDepartmentId,
    selectedUserId,
  ]);

  const availableUsers = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of rows) {
      const uid = String(r.user || r.expand?.user?.id || "");
      if (!uid) continue;
      if (!map.has(uid)) {
        map.set(uid, userLabel(r.expand?.user || uid));
      }
    }
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [rows]);

  const overtimeTotals = useMemo(() => {
    const totals: Record<string, number> = {};
    for (const day of byDay) {
      for (const item of day.items) {
        const ot = item.overtimeByType || {};
        Object.entries(ot).forEach(([label, mins]) => {
          const m = Number(mins || 0);
          if (m <= 0) return;
          totals[label] = (totals[label] || 0) + m;
        });
      }
    }
    return Object.entries(totals)
      .sort((a, b) => b[1] - a[1])
      .map(([label, mins]) => ({ label, mins }));
  }, [byDay]);

  const exportPdf = () => {
    const doc = new jsPDF({ orientation: "landscape" });
    doc.setFontSize(14);
    doc.text(t("pontaj_admin_pdf_title"), 14, 16);
    doc.setFontSize(10);
    doc.text(`${from} – ${to}`, 14, 24);
    const filterParts: string[] = [];
    if (selectedDepartmentId !== "all") {
      filterParts.push(`Echipa: ${departmentsById[selectedDepartmentId] || selectedDepartmentId}`);
    }
    if (selectedUserId !== "all") {
      filterParts.push(`Utilizator: ${availableUsers.find((u) => u.id === selectedUserId)?.name || selectedUserId}`);
    }
    if (filterParts.length > 0) {
      doc.text(filterParts.join(" | "), 14, 29);
    }

    const body: string[][] = [];
    for (const d of byDay) {
      for (const r of d.items) {
        body.push([
          d.date,
          r.userName || "—",
          r.departmentName || "—",
          r.pairsText || "—",
          `${r.inTime} | ${r.inLoc} | ${r.inDevice}`,
          `${r.outTime} | ${r.outLoc} | ${r.outDevice}`,
          r.exceptions || "—",
          r.overtimeText || "—",
        ]);
      }
    }

    autoTable(doc, {
      startY: filterParts.length > 0 ? 35 : 30,
      head: [[
        t("pontaj_col_date"),
        t("pontaj_col_user"),
        "Echipă",
        "Perechi SOSIRE-PLECARE",
        "Intrare (ora | locatie | device)",
        "Iesire (ora | locatie | device)",
        t("pontaj_col_exception"),
        "Overtime",
      ]],
      body,
      styles: { fontSize: 8 },
      headStyles: { fillColor: [37, 99, 235] },
    });

    const finalY = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || (filterParts.length > 0 ? 35 : 30);
    doc.setFontSize(10);
    doc.text("Total overtime pe interval:", 14, finalY + 8);
    if (overtimeTotals.length === 0) {
      doc.setFontSize(9);
      doc.text("—", 14, finalY + 14);
    } else {
      doc.setFontSize(9);
      overtimeTotals.forEach((ot, idx) => {
        doc.text(`${ot.label}: ${formatMinutesHuman(ot.mins)}`, 14, finalY + 14 + idx * 5);
      });
    }

    doc.save(`pontaj_${from}_${to}.pdf`);
  };

  if (permLoading) {
    return (
      <div className="flex min-h-screen bg-slate-50">
        <Sidebar />
        <main className="w-full md:ml-64 p-8 text-slate-500">{t("checking_permissions")}</main>
      </div>
    );
  }

  if (!canView) {
    return (
      <div className="flex min-h-screen bg-slate-50">
        <Sidebar />
        <main className="w-full md:ml-64 p-8 text-slate-600">{t("pontaj_admin_no_access")}</main>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-slate-50">
      <Sidebar />
      <main className="w-full md:ml-64 p-6 md:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <h1 className="text-2xl font-bold text-slate-800">{t("pontaj_admin_title")}</h1>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => load()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw size={16} /> {t("pontaj_admin_refresh")}
            </button>
            <button
              type="button"
              onClick={exportPdf}
              disabled={loading || !rows.length}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 disabled:opacity-40"
            >
              <FileDown size={16} /> {t("pontaj_admin_export_pdf")}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-4 mb-6 bg-white p-4 rounded-xl border border-slate-200">
          <label className="flex flex-col text-xs font-bold text-slate-400 uppercase">
            {t("pontaj_admin_from")}
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className="mt-1 border rounded-lg px-3 py-2 text-sm font-normal text-slate-800"
            />
          </label>
          <label className="flex flex-col text-xs font-bold text-slate-400 uppercase">
            {t("pontaj_admin_to")}
            <input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className="mt-1 border rounded-lg px-3 py-2 text-sm font-normal text-slate-800"
            />
          </label>
          <label className="flex flex-col text-xs font-bold text-slate-400 uppercase min-w-[220px]">
            Echipă / departament
            <select
              value={selectedDepartmentId}
              onChange={(e) => setSelectedDepartmentId(e.target.value)}
              className="mt-1 border rounded-lg px-3 py-2 text-sm font-normal text-slate-800 bg-white"
            >
              <option value="all">Toate echipele</option>
              {Object.entries(departmentsById)
                .sort((a, b) => a[1].localeCompare(b[1]))
                .map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
            </select>
          </label>
          <label className="flex flex-col text-xs font-bold text-slate-400 uppercase min-w-[260px]">
            Utilizator
            <select
              value={selectedUserId}
              onChange={(e) => setSelectedUserId(e.target.value)}
              className="mt-1 border rounded-lg px-3 py-2 text-sm font-normal text-slate-800 bg-white"
            >
              <option value="all">Toți utilizatorii</option>
              {availableUsers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="mb-6 flex flex-wrap gap-3">
          {overtimeTotals.length === 0 ? (
            <div className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm text-slate-500">
              Total overtime: —
            </div>
          ) : (
            overtimeTotals.map((ot) => (
              <div key={ot.label} className="px-3 py-2 rounded-lg border border-blue-200 bg-blue-50 text-sm text-blue-900">
                <span className="font-semibold">{ot.label}</span>: {formatMinutesHuman(ot.mins)}
              </div>
            ))
          )}
        </div>

        {alerts.length > 0 && (
          <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 p-4">
            <h2 className="text-sm font-bold text-amber-900 flex items-center gap-2 mb-3">
              <Bell size={18} /> {t("pontaj_admin_alerts_title")}
            </h2>
            <ul className="space-y-2 text-sm text-amber-950">
              {alerts.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 bg-white/60 rounded-lg px-3 py-2">
                  <span>{a.message}</span>
                  <span className="text-xs font-mono text-amber-800">{a.device_id}</span>
                  <button
                    type="button"
                    className="text-xs font-semibold text-blue-700 hover:underline"
                    onClick={async () => {
                      try {
                        await pb.collection(COL_PONTAJ_ALERTS).update(a.id, { resolved: true });
                        load();
                      } catch (err: unknown) {
                        alert((err as Error).message);
                      }
                    }}
                  >
                    {t("pontaj_admin_resolve_alert")}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {error && <p className="text-red-600 text-sm mb-4">{error}</p>}
        {loading && <p className="text-slate-500">{t("loading")}</p>}

        {!loading && !byDay.length && !error && (
          <p className="text-slate-500">{t("pontaj_admin_empty")}</p>
        )}

        <div className="space-y-8">
          {byDay.map(({ date, items }) => (
            <section key={date}>
              <h2 className="text-lg font-bold text-slate-700 mb-3 border-b border-slate-200 pb-2">{date}</h2>
              <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
                <table className="min-w-full text-sm">
                  <thead className="bg-slate-100 text-left text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2">{t("pontaj_col_user")}</th>
                      <th className="px-3 py-2">Echipă</th>
                      <th className="px-3 py-2">Perechi</th>
                      <th className="px-3 py-2">Intrare</th>
                      <th className="px-3 py-2">Ieșire</th>
                      <th className="px-3 py-2">{t("pontaj_col_exception")}</th>
                      <th className="px-3 py-2">Lucrat</th>
                      <th className="px-3 py-2">Overtime</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((r) => {
                      const rowKey = `${date}-${r.userId}`;
                      const expanded = !!expandedPairRows[rowKey];
                      return (
                        <React.Fragment key={rowKey}>
                          <tr className="border-t border-slate-100 hover:bg-slate-50/80">
                            <td className="px-3 py-2 whitespace-nowrap">{r.userName}</td>
                            <td className="px-3 py-2 whitespace-nowrap">{r.departmentName}</td>
                            <td className="px-3 py-2 text-xs max-w-[220px]">
                              <div className="flex items-center gap-2">
                                {r.pairsCount > 1 && (
                                  <button
                                    type="button"
                                    className="text-[10px] px-1.5 py-0.5 rounded border border-slate-300 bg-white hover:bg-slate-50"
                                    onClick={() =>
                                      setExpandedPairRows((prev) => ({
                                        ...prev,
                                        [rowKey]: !prev[rowKey],
                                      }))
                                    }
                                    title={expanded ? "Ascunde perechile" : "Arată perechile"}
                                  >
                                    {expanded ? "−" : "+"}
                                  </button>
                                )}
                                <div className="font-mono truncate" title={r.pairsText || "—"}>
                                  {r.pairsText || "—"}
                                </div>
                              </div>
                              <div className="text-[10px] text-slate-500 mt-0.5">
                                {r.pairsCount || 0} {r.pairsCount === 1 ? "pereche" : "perechi"}
                              </div>
                            </td>
                            <td className="px-3 py-2 text-xs">
                              <div className="font-mono">{r.inTime}</div>
                              <div className="text-slate-500">{r.inLoc}</div>
                              <div className="text-slate-500 font-mono truncate max-w-[180px]" title={r.inDevice}>
                                {r.inDevice}
                              </div>
                            </td>
                            <td className="px-3 py-2 text-xs">
                              <div className="font-mono">{r.outTime}</div>
                              <div className="text-slate-500">{r.outLoc}</div>
                              <div className="text-slate-500 font-mono truncate max-w-[180px]" title={r.outDevice}>
                                {r.outDevice}
                              </div>
                            </td>
                            <td className="px-3 py-2 max-w-[180px] truncate" title={r.exceptions}>
                              {r.exceptions || "—"}
                            </td>
                            <td className="px-3 py-2 whitespace-nowrap">{formatMinutesHuman(r.workedMin || 0)}</td>
                            <td className="px-3 py-2 whitespace-nowrap">{r.overtimeText || "—"}</td>
                          </tr>
                          {expanded && r.pairsCount > 1 && (
                            <tr className="border-t border-slate-100 bg-slate-50/60">
                              <td className="px-3 py-2" colSpan={8}>
                                <div className="text-[11px] text-slate-500 mb-2">Perechi individuale</div>
                                <div className="space-y-1">
                                  {r.pairs.map((p, idx) => (
                                    <div
                                      key={`${rowKey}-pair-${idx}`}
                                      className="grid grid-cols-[40px_1fr_1fr] gap-2 text-xs font-mono bg-white border border-slate-200 rounded px-2 py-1"
                                    >
                                      <div className="text-slate-400">#{idx + 1}</div>
                                      <div>Sosire: {p.in}</div>
                                      <div>Plecare: {p.out}</div>
                                    </div>
                                  ))}
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          ))}
        </div>
      </main>
    </div>
  );
}
