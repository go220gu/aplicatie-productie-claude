"use client";

import type { Html5QrcodeScanner } from "html5-qrcode";
import { useState, useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import pb from "@/lib/pocketbase";
import { checkMaterialStockAlerts } from "@/lib/notifications";

type Format = { id: string; nume: string; factor_conversie: number; stoc: number };
type Material = {
  id: string;
  nume: string;
  unitate_masura: string;
  stoc_curent?: number;
  expand?: { formate_via_material_id?: Format[] };
};

function extractMaterialIdFromUrl(url: string): string | null {
  try {
    const u = new URL(url);
    return u.searchParams.get("id");
  } catch {
    return null;
  }
}

export default function OperatorScanPage() {
  const searchParams = useSearchParams();
  const orderId = searchParams.get("orderId") || "";
  const [step, setStep] = useState<"scan" | "form" | "done">("scan");
  const [materialId, setMaterialId] = useState<string | null>(null);
  const [material, setMaterial] = useState<Material | null>(null);
  const [formatId, setFormatId] = useState("");
  const [cantitate, setCantitate] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const scannerDivRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (step !== "scan") return;
    let scanner: Html5QrcodeScanner | undefined;
    let active = true;
    import("html5-qrcode").then(({ Html5QrcodeScanner }) => {
      if (!active) return;
      scanner = new Html5QrcodeScanner(
        "qr-reader",
        { fps: 10, qrbox: { width: 250, height: 250 } },
        false
      );
      scanner.render(
        (decodedText: string) => {
          const id = extractMaterialIdFromUrl(decodedText);
          if (id && active) {
            active = false;
            setMaterialId(id);
            setStep("form");
          }
        },
        () => {}
      );
    }).catch(() => {
      if (active) setError("Scannerul nu a putut porni. Reîncarcă pagina.");
    });
    return () => {
      active = false;
      scanner?.clear().catch(() => {});
    };
  }, [step]);

  useEffect(() => {
    if (!materialId || step !== "form") return;
    let cancelled = false;
    (async () => {
      try {
        const m = await pb.collection("materiale").getOne<Material>(materialId, {
          expand: "formate_via_material_id",
        });
        if (!cancelled) {
          setMaterial(m);
          const formate = m.expand?.formate_via_material_id || [];
          if (formate.length === 1) setFormatId(formate[0].id);
        }
      } catch (e) {
        if (!cancelled) setError((e instanceof Error && e.message) || "Material negăsit.");
      }
    })();
    return () => { cancelled = true; };
  }, [materialId, step]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || !material || !formatId || !orderId) return;
    const qty = Number(cantitate);
    if (!Number.isSafeInteger(qty) || qty <= 0) {
      setError("Introdu cantitatea (buc).");
      return;
    }

    const format = material.expand?.formate_via_material_id?.find((f) => f.id === formatId);
    if (!format || format.stoc < qty) {
      setError("Stoc insuficient pentru acest format.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      await pb.collection("formate").update(formatId, { 'stoc+': -qty });
      await pb.collection("stoc_miscari").create({
        tip: "iesire",
        material_id: material.id,
        format_id: formatId,
        cantitate: qty,
        comanda_id: orderId,
        user_id: pb.authStore.model?.id || undefined,
      });
      // Verificare alarmă stoc după scădere – refetch material ca să avem total corect
      try {
        const fresh = await pb.collection("materiale").getOne<Material>(material.id, { expand: "formate_via_material_id", requestKey: null });
        const totalFormate = fresh.expand?.formate_via_material_id?.reduce((acc: number, f: Format) => acc + (f.stoc * f.factor_conversie), 0) || 0;
        const newTotal = Number(fresh.stoc_curent ?? 0) + totalFormate;
        await checkMaterialStockAlerts(material.id, newTotal, fresh.nume, fresh.unitate_masura);
      } catch (e) { console.error("[OperatorScan] checkMaterialStockAlerts", e); }
      setStep("done");
    } catch (err) {
      setError((err instanceof Error && err.message) || "Eroare la scădere stoc.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 pb-24">
      <header className="ui-page-header bg-white border-b border-slate-200 sticky top-0 z-20 shadow-sm">
        <div className="p-4 flex items-center gap-3">
          <Link href={orderId ? `/operator?orderId=${orderId}` : "/operator"} className="text-slate-500 p-1">←</Link>
          <h1 className="text-lg font-bold text-slate-800 flex-1">
            {step === "scan" && "Scanează QR material"}
            {step === "form" && "Câte formate folosești?"}
            {step === "done" && "Gata"}
          </h1>
        </div>
      </header>

      <main className="p-4 max-w-md mx-auto">
        {error && !material && <p role="alert" className="mb-3 text-red-600">{error}</p>}
        {step === "form" && !material && (error ? (
          <button type="button" className="rounded border bg-white p-3" onClick={() => {
            setError(""); setMaterialId(null); setStep("scan");
          }}>Scanează alt cod</button>
        ) : <p role="status">Se încarcă materialul…</p>)}
        {step === "scan" && (
          <div className="bg-white rounded-xl overflow-hidden border border-slate-200 shadow-sm">
            <div id="qr-reader" ref={scannerDivRef} />
            <p className="p-3 text-center text-slate-500 text-sm">
              Poziționează codul QR al materialului în cadru.
            </p>
          </div>
        )}

        {step === "form" && material && (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
              <p className="text-sm text-slate-600 font-medium">{material.nume}</p>
            </div>
            <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
              <label className="block text-xs font-bold text-slate-500 uppercase mb-2">Format</label>
              <select
                value={formatId}
                onChange={(e) => setFormatId(e.target.value)}
                className="w-full border border-slate-300 rounded-lg p-3"
                required
              >
                <option value="">— Alege format —</option>
                {material.expand?.formate_via_material_id?.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.nume} (stoc: {f.stoc} buc)
                  </option>
                ))}
              </select>
            </div>
            <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
              <label className="block text-xs font-bold text-slate-500 uppercase mb-2">Cantitate (buc)</label>
              <input
                type="number"
                min="1"
                value={cantitate}
                onChange={(e) => setCantitate(e.target.value)}
                className="w-full border border-slate-300 rounded-lg p-3 text-lg"
                placeholder="0"
                required
              />
            </div>
            {error ? <p className="text-red-600 text-sm font-medium">{error}</p> : null}
            <button
              type="submit"
              disabled={saving}
              className="w-full py-4 bg-blue-600 text-white font-bold rounded-xl shadow-lg disabled:opacity-50"
            >
              {saving ? "Se salvează..." : "Scade din stoc"}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => { setStep("scan"); setMaterialId(null); setMaterial(null); setFormatId(""); setCantitate(""); setError(""); }}
              className="w-full py-3 border border-slate-300 rounded-xl font-medium text-slate-600"
            >
              Scanează alt cod
            </button>
          </form>
        )}

        {step === "done" && (
          <div className="bg-white rounded-xl p-6 border border-slate-200 shadow-sm text-center">
            <p className="text-green-600 font-bold text-lg mb-2">Stoc actualizat.</p>
            <p className="text-slate-600 text-sm mb-4">Cantitatea a fost scăzută și înregistrată pentru această comandă.</p>
            <Link
              href={orderId ? `/operator` : "/operator"}
              className="inline-block py-3 px-6 bg-blue-600 text-white font-bold rounded-xl"
            >
              Înapoi la operator
            </Link>
          </div>
        )}

        {orderId && step !== "done" && (
          <p className="mt-4 text-center text-slate-500 text-sm">
            Comandă: <Link href={`/comenzi/${orderId}`} className="text-blue-600 underline">{orderId.slice(0, 8)}…</Link>
          </p>
        )}
      </main>
    </div>
  );
}
