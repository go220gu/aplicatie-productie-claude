"use client";

import FieldTutorial from '@/components/FieldTutorial';
import React from "react";
import Sidebar from "@/components/Sidebar";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Home, LogOut } from "lucide-react";
import pb from "@/lib/pocketbase";

type Props = {
  guide?: "hallProjects" | "hallOrder" | "hallClock";
  title: string;
  /** Dacă e setat, butonul Back duce aici; altfel router.back() */
  backHref?: string;
  showHome?: boolean;
  showLogout?: boolean;
  /** Clase extra pe <main> (ex. padding redus pe Chat) */
  contentClassName?: string;
  wide?: boolean;
  children: React.ReactNode;
};

export default function HalaShell({
  title,
  guide,
  backHref,
  showHome = true,
  showLogout = false,
  contentClassName,
  wide = false,
  children,
}: Props) {
  const router = useRouter();

  const handleBack = () => {
    if (backHref) router.push(backHref);
    else router.back();
  };

  const handleLogout = () => {
    pb.authStore.clear();
    document.cookie = "pb_auth=; Path=/; Max-Age=0";
    router.push("/login");
  };

  return (
    <div data-guide={guide} className="ui-hall-shell min-h-screen bg-slate-100 flex flex-col">
      <Sidebar />
      <header className="ui-page-header ui-hall-header sticky top-0 z-40 border-b border-slate-200 bg-white text-slate-900 safe-area-top">
        <div className="mx-auto flex min-h-16 w-full max-w-[1500px] items-center gap-2 px-3 py-2 md:px-6">
          <button
            type="button"
            data-tour="back" onClick={handleBack}
            className="shrink-0 w-11 h-11 flex items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-slate-50 active:scale-95 transition"
            aria-label="Înapoi"
            title="Înapoi"
          >
            <ArrowLeft size={26} />
          </button>

          <h1 className="flex-1 text-left text-lg sm:text-xl font-semibold truncate px-2">{title}</h1>

          <div className="flex items-center gap-1.5 shrink-0">
            {guide && <FieldTutorial guide={guide}/>}
            {showHome && (
              <Link
                href="/hala"
                className="w-11 h-11 flex items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-slate-50 active:scale-95 transition"
                aria-label="Acasă"
                title="Acasă"
              >
                <Home size={24} />
              </Link>
            )}
            {showLogout && (
              <button
                type="button"
                onClick={handleLogout}
                className="w-11 h-11 flex items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-red-50 hover:text-red-600 active:scale-95 transition"
                aria-label="Deconectare"
                title="Deconectare"
              >
                <LogOut size={22} />
              </button>
            )}
          </div>
        </div>
      </header>

      <main
        className={
          `flex-1 w-full ${wide ? 'max-w-[1500px] md:px-6 lg:px-8' : 'max-w-2xl'} mx-auto px-4 ${contentClassName || 'py-5 pb-28'}`
        }
      >
        {children}
      </main>
    </div>
  );
}
