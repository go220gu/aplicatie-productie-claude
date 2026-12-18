"use client";

import React from "react";
import Sidebar from "@/components/Sidebar";
import PontajClockCard from "@/components/PontajClockCard";
import { usePermissions } from "@/hooks/usePermissions";
import { useAuth } from "@/context/AuthProvider";
import { useLanguage } from "@/context/LanguageContext";

export default function PontajPage() {
  const { t } = useLanguage();
  const { can, loading: permLoading } = usePermissions();
  const { isAdmin } = useAuth();
  const canUse = isAdmin || can("pontaj") !== "none";

  if (permLoading) {
    return (
      <div className="flex min-h-screen bg-slate-100">
        <Sidebar />
        <main className="w-full md:ml-64 p-6 text-slate-500">{t("checking_permissions")}</main>
      </div>
    );
  }

  if (!canUse) {
    return (
      <div className="flex min-h-screen bg-slate-100">
        <Sidebar />
        <main className="w-full md:ml-64 p-6">
          <p className="text-slate-600">{t("pontaj_no_access")}</p>
        </main>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-gradient-to-b from-slate-100 to-slate-200">
      <Sidebar />
      <main className="w-full md:ml-64 p-4 md:p-8 max-w-lg mx-auto">
        <PontajClockCard />
      </main>
    </div>
  );
}
