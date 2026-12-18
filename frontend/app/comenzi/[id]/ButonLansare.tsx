"use client";

import { useState } from "react";
import pb from "@/lib/pocketbase";
import { useRouter } from "next/navigation";

export default function ButonLansare({ comandaId, titlu }: { comandaId: string, titlu: string }) {
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const lanseaza = async () => {
    if (!confirm("Ești sigur că vrei să trimiți această lucrare în producție?")) return;
    
    setLoading(true);
    try {
      // START: Maine la 09:00
      const start = new Date();
      start.setDate(start.getDate() + 1);
      start.setHours(9, 0, 0, 0);
      
      // FINAL: Poimaine la 17:00 (O durata de lucru sanatoasa pentru vizibilitate)
      const end = new Date(start);
      end.setDate(end.getDate() + 1); // +1 zi
      end.setHours(17, 0, 0, 0);

      await pb.collection('sarcini_productie').create({
        nume: titlu,
        start_date: start.toISOString(),
        end_date: end.toISOString(),
        progres: 0,
        comanda_id: comandaId,
        utilaj: "General"
      });

      alert("Sarcina a fost creată în Gantt!");
      router.push("/productie");
    } catch (error) {
      alert("Eroare: " + error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <button 
      onClick={lanseaza}
      disabled={loading}
      className="bg-green-600 text-white px-4 py-2 rounded shadow hover:bg-green-700 transition flex items-center gap-2"
    >
      {loading ? "Se procesează..." : "🚀 Lansează în Producție"}
    </button>
  );
}