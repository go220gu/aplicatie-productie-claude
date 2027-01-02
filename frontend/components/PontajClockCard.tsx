"use client";

import React, { useCallback, useEffect, useState } from "react";
import pb from "@/lib/pocketbase";
import { useLanguage } from "@/context/LanguageContext";
import { getOrCreatePontajDeviceId } from "@/lib/pontajDeviceId";
import { bucharestCalendarDayKey, bucharestDayKeyFromRecordCreated } from "@/lib/pontaj";
import { MapPin, Clock, AlertTriangle, CheckCircle2 } from "lucide-react";

type Props = {
  /** UI mărită pentru ecrane tactile / angajați din hală */
  large?: boolean;
  showTitle?: boolean;
};

export default function PontajClockCard({ large = false, showTitle = true }: Props) {
  const { t } = useLanguage();
  const [deviceId, setDeviceId] = useState("");
  const [exception, setException] = useState("");
  const [geoStatus, setGeoStatus] = useState<string>("");
  const [lat, setLat] = useState<number | undefined>();
  const [lng, setLng] = useState<number | undefined>();
  const [accuracy, setAccuracy] = useState<number | undefined>();
  const [submitting, setSubmitting] = useState<"sosire" | "plecare" | null>(null);
  const [lastMessage, setLastMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [currentStatus, setCurrentStatus] = useState<string>("");

  useEffect(() => {
    setDeviceId(getOrCreatePontajDeviceId());
  }, []);

  const captureGeo = useCallback(() => {
    if (!navigator.geolocation) {
      setGeoStatus(t("pontaj_geo_unavailable"));
      return;
    }
    setGeoStatus(t("pontaj_geo_loading"));
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude);
        setLng(pos.coords.longitude);
        setAccuracy(pos.coords.accuracy);
        setGeoStatus(t("pontaj_geo_ok"));
      },
      () => {
        setGeoStatus(t("pontaj_geo_denied"));
        setLat(undefined);
        setLng(undefined);
        setAccuracy(undefined);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60_000 }
    );
  }, [t]);

  useEffect(() => {
    captureGeo();
  }, [captureGeo]);

  const submittingRef = React.useRef(false);
  const lastRead = React.useRef<AbortController | null>(null);
  const cancelRead = useCallback(() => {
    lastRead.current?.abort();
    lastRead.current = null;
  }, []);
  const baseline = React.useRef<{uid:string;day:string;previous:string} | null>(null);
  const refreshTodayStatus = useCallback(async () => {
    cancelRead();
    const read = new AbortController();
    lastRead.current = read;
    const uid = pb.authStore.model?.id;
    if (!uid) {
      setCurrentStatus("");
      return;
    }
    try {
      const todayKey = bucharestCalendarDayKey();
      const res = await pb.collection("pontaj_entries").getList(1, 1, {
        fields:"id,event_type,created", skipTotal:true, signal:read.signal,
        filter: `user="${uid}"`,
        sort: "-created",
        requestKey: null,
      });
      if (read !== lastRead.current || pb.authStore.model?.id !== uid) return;
      const last = (res?.items || []).find(
        (it) => it?.created && bucharestDayKeyFromRecordCreated(String(it.created)) === todayKey
      );
      baseline.current = {uid,day:todayKey,previous:last?.id ?? ""};
      if (!last) {
        setCurrentStatus("Nu ai pontaj înregistrat azi.");
        return;
      }
      const hhmm = new Date(last.created).toLocaleTimeString("ro-RO", {
        timeZone: "Europe/Bucharest",
        hour: "2-digit",
        minute: "2-digit",
      });
      if (last.event_type === "sosire") {
        setCurrentStatus(`Ai sosit la ora ${hhmm}.`);
      } else if (last.event_type === "plecare") {
        setCurrentStatus(`Ai plecat la ora ${hhmm}.`);
      } else {
        setCurrentStatus(`Ultima înregistrare: ${hhmm}.`);
      }
    } catch {
      if (read === lastRead.current) setCurrentStatus("Ultimul pontaj nu a putut fi verificat.");
    }
  }, [cancelRead]);

  useEffect(() => {
    const refresh = () => { void refreshTodayStatus(); };
    refresh();
    window.addEventListener("online", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      cancelRead();
      window.removeEventListener("online", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [cancelRead,refreshTodayStatus]);

  const submit = async (event_type: "sosire" | "plecare") => {
    if (!pb.authStore.token) {
      setLastMessage({ ok: false, text: t("pontaj_not_logged") });
      return;
    }
    if (submittingRef.current) return;
    submittingRef.current = true;
    const token = pb.authStore.token;
    const saved = baseline.current;
    const day = bucharestCalendarDayKey();
    const previous = saved && saved.uid === pb.authStore.model?.id && saved.day === day ? saved.previous : undefined;
    setSubmitting(event_type);
    setLastMessage(null);
    try {
      const origin = typeof window !== "undefined" ? window.location.origin : "";
      const res = await fetch(`${origin}/api/pontaj/submit`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          event_type,
          expected_day:day, expected_previous:previous,
          exception_note: exception.trim(),
          device_id: deviceId,
          lat,
          lng,
          accuracy_m: accuracy,
          client_ts: new Date().toISOString(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (pb.authStore.token !== token) return;
      if (!res.ok || !data.ok) {
        setLastMessage({ ok: false, text: data.error || t("pontaj_error_generic") });
        return;
      }
      let text = t("pontaj_saved_ok");
      if (data.alert_device_conflict) {
        text += " " + t("pontaj_alert_device_warning");
      }
      if (data.id && pb.authStore.model?.id) baseline.current = {uid:pb.authStore.model.id,day,previous:data.id};
      if (data.alert_failed) text += " Alerta nu s-a salvat. Anunță administratorul.";
      setLastMessage({ ok: true, text });
    } catch (e: unknown) {
      setLastMessage({ ok: false, text: (e as Error).message || t("pontaj_error_generic") });
    } finally {
      void refreshTodayStatus();
      submittingRef.current = false;
      setSubmitting(null);
    }
  };

  const inputPy = large ? "py-4 text-lg" : "py-3 text-sm";
  const btnPy = large ? "py-6 text-xl" : "py-4";
  const labelCls = large
    ? "block text-sm font-bold text-slate-500 uppercase mb-2"
    : "block text-xs font-bold text-slate-400 uppercase mb-2";

  return (
    <div className="space-y-5">
      {showTitle && (
        <div>
          <h1
            className={`font-bold text-slate-800 mb-1 flex items-center gap-2 ${
              large ? "text-3xl" : "text-2xl"
            }`}
          >
            <Clock className="text-indigo-600 shrink-0" size={large ? 32 : 24} />
            {t("pontaj_title")}
          </h1>
          <p className={`text-slate-500 ${large ? "text-base" : "text-sm"}`}>{t("pontaj_subtitle")}</p>
        </div>
      )}

      <div
        className={`bg-white rounded-2xl shadow-sm border border-slate-200/80 space-y-5 ${
          large ? "p-6" : "p-5"
        }`}
      >
        <div>
          <label className={labelCls}>{t("pontaj_exception_label")}</label>
          <input
            type="text"
            className={`w-full border border-slate-200 rounded-xl px-4 focus:ring-2 focus:ring-indigo-500 outline-none ${inputPy}`}
            data-tour="exception" placeholder={t("pontaj_exception_placeholder")}
            value={exception}
            onChange={(e) => setException(e.target.value)}
          />
        </div>

        <div
          className={`flex items-start gap-2 text-slate-600 bg-slate-50 rounded-xl border border-slate-100 ${
            large ? "p-4 text-base" : "p-3 text-sm"
          }`}
        >
          <MapPin size={large ? 22 : 18} className="text-indigo-500 shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <p className="font-medium text-slate-700">{t("pontaj_geo_block_title")}</p>
            <p className={`text-slate-500 mt-1 ${large ? "text-sm" : "text-xs"}`}>{geoStatus || "—"}</p>
            {lat != null && lng != null && (
              <p className="text-[12px] font-mono text-slate-500 mt-1 break-all">
                {lat.toFixed(5)}, {lng.toFixed(5)}
                {accuracy != null && ` (±${Math.round(accuracy)}m)`}
              </p>
            )}
            <button
              type="button"
              data-tour="location" onClick={captureGeo}
              className={`mt-2 font-semibold text-indigo-600 hover:text-indigo-800 ${large ? "text-base" : "text-xs"}`}
            >
              {t("pontaj_geo_refresh")}
            </button>
          </div>
        </div>

        {!large && (
          <div className="text-[11px] text-slate-400 font-mono break-all">
            <span className="text-slate-500 font-sans font-semibold mr-1">{t("pontaj_device_id")}:</span>
            {deviceId || "—"}
          </div>
        )}

        {currentStatus && (
          <div data-tour="state"
            className={`rounded-xl border border-indigo-100 bg-indigo-50 text-indigo-900 px-3 py-2 ${
              large ? "text-base font-medium" : "text-sm"
            }`}
          >
            {currentStatus}
          </div>
        )}

        <div className={`grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 ${large ? "gap-4" : ""}`}>
          <button
            type="button"
            disabled={!!submitting || !deviceId}
            data-tour="arrival" onClick={() => submit("sosire")}
            className={`rounded-2xl font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed shadow-md transition-colors ${btnPy}`}
          >
            {submitting === "sosire" ? "…" : t("pontaj_btn_arrival")}
          </button>
          <button
            type="button"
            disabled={!!submitting || !deviceId}
            data-tour="departure" onClick={() => submit("plecare")}
            className={`rounded-2xl font-bold text-white bg-slate-700 hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed shadow-md transition-colors ${btnPy}`}
          >
            {submitting === "plecare" ? "…" : t("pontaj_btn_departure")}
          </button>
        </div>

        {lastMessage && (
          <div data-tour="result"
            className={`flex items-start gap-2 rounded-xl p-3 ${
              large ? "text-base" : "text-sm"
            } ${
              lastMessage.ok
                ? "bg-emerald-50 text-emerald-800 border border-emerald-100"
                : "bg-red-50 text-red-800 border border-red-100"
            }`}
          >
            {lastMessage.ok ? (
              <CheckCircle2 size={large ? 22 : 18} className="shrink-0" />
            ) : (
              <AlertTriangle size={large ? 22 : 18} className="shrink-0" />
            )}
            <span>{lastMessage.text}</span>
          </div>
        )}
      </div>
    </div>
  );
}
