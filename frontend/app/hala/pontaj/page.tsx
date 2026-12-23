"use client";

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import HalaShell from "@/components/HalaShell";
import PontajClockCard from "@/components/PontajClockCard";
import { usePermissions } from "@/hooks/usePermissions";

export default function HalaPontajPage() {
  const router = useRouter();
  const { can, loading: permLoading, homePage } = usePermissions();
  const canHala = can("mod_hala") !== "none" || can("pontaj") !== "none";

  useEffect(() => {
    if (permLoading) return;
    if (!canHala) router.replace(homePage || "/hala");
  }, [permLoading, canHala, homePage, router]);

  if (permLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100 text-slate-500 text-lg">
        Se încarcă...
      </div>
    );
  }
  if (!canHala) return null;

  return (
    <HalaShell guide="hallClock" title="Pontaj" backHref="/hala" showHome>
      <PontajClockCard large showTitle={false} />
    </HalaShell>
  );
}
