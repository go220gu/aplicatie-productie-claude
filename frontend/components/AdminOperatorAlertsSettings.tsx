"use client";

import { useEffect, useState } from "react";
import pb from "@/lib/pocketbase";
import { usePermissions } from "@/hooks/usePermissions";
import { operatorAlertRecipientIds, withOperatorAlertRecipients } from "@/lib/operatorAlertSettings";

type Recipient = { id: string; name?: string; nume_complet?: string; email?: string };

export default function AdminOperatorAlertsSettings() {
  const { can } = usePermissions();
  const readOnly = can("zona_admin") !== "edit";
  const [users, setUsers] = useState<Recipient[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [query, setQuery] = useState("");
  const [reload, setReload] = useState(0);
  useEffect(() => {
    let disposed = false;
    setLoading(true); setError("");
    Promise.all([
      pb.collection("users").getFullList({ fields: "id,name,nume_complet,email", sort: "name", requestKey: null }),
      pb.collection("app_settings").getList(1, 1, { fields: "id,comenzi_defaults", requestKey: null }),
    ]).then(([people, settings]) => {
      if (disposed) return;
      setUsers(people as unknown as Recipient[]);
      setSelected(operatorAlertRecipientIds(settings.items[0]?.comenzi_defaults));
    }).catch(() => { if (!disposed) setError("Lista nu a putut fi încărcată. Verifică conexiunea și reîncearcă."); })
      .finally(() => { if (!disposed) setLoading(false); });
    return () => { disposed = true; };
  }, [reload]);
  const filtered = users.filter((user) => `${user.nume_complet || ""} ${user.name || ""} ${user.email || ""}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  return <section aria-label="Destinatari alerte operatori" className="max-w-3xl space-y-4 rounded-xl border bg-white p-4 shadow-sm sm:p-6">
    <h2 className="text-xl font-bold text-slate-800">Alerte de la operatori</h2>
    <p className="text-sm text-slate-600">Bifează utilizatorii care vor primi o fereastră cu confirmare când un operator raportează o problemă sau împinge un job în ziua următoare. Pot fi aleși utilizatori cu orice combinație de roluri.</p>
    <label className="block text-sm">Caută utilizator<input type="search" value={query} onChange={(event) => setQuery(event.target.value)} className="mt-1 w-full rounded border px-3 py-2" /></label>
    {loading ? <p>Se încarcă utilizatorii…</p> : <div className="max-h-96 space-y-1 overflow-auto rounded border p-2">
      {filtered.map((user) => <label key={user.id} className="flex cursor-pointer items-center gap-3 rounded px-2 py-3 hover:bg-slate-50">
        <input type="checkbox" checked={selected.includes(user.id)} disabled={readOnly || saving || !!error && !users.length} onChange={(event) => { setSaved(false); setSelected((ids) => event.target.checked ? [...ids, user.id] : ids.filter((id) => id !== user.id)); }} className="h-4 w-4 accent-indigo-600" />
        <span><span className="block text-sm font-semibold">{user.nume_complet || user.name || user.email || user.id}</span>{user.email && <span className="block text-xs text-slate-500">{user.email}</span>}</span>
      </label>)}
      {!filtered.length && <p className="p-3 text-sm text-slate-500">Niciun utilizator găsit.</p>}
    </div>}
    {!loading && !selected.length && <p className="text-sm text-amber-700">Nu ai ales destinatari. Alege cel puțin un utilizator pentru a putea trimite alertele și folosi „Împinge”.</p>}
    {error && <p role="alert" className="text-sm text-red-700">{error} <button type="button" onClick={() => setReload((value) => value + 1)} className="underline">Reîncarcă</button></p>}
    {saved && <p role="status" className="text-sm text-green-700">Destinatarii au fost salvați.</p>}
    <button type="button" disabled={readOnly || loading || saving || !users.length} className="rounded-lg bg-indigo-600 px-4 py-2 font-bold text-white disabled:opacity-50" onClick={async () => {
      setSaving(true); setError(""); setSaved(false);
      try {
        // Always merge with fresh settings so print roots, Gantt access and order defaults survive.
        const settings = await pb.collection("app_settings").getList(1, 1, { fields: "id,comenzi_defaults", requestKey: null });
        const current = settings.items[0];
        const payload = { comenzi_defaults: withOperatorAlertRecipients(current?.comenzi_defaults, selected.filter((id) => users.some((user) => user.id === id))) };
        if (current) await pb.collection("app_settings").update(current.id, payload, { requestKey: null });
        else await pb.collection("app_settings").create(payload, { requestKey: null });
        setSaved(true);
      } catch { setError("Destinatarii nu au putut fi salvați. Încearcă din nou."); }
      finally { setSaving(false); }
    }}>{saving ? "Se salvează…" : "Salvează destinatarii"}</button>
  </section>;
}
