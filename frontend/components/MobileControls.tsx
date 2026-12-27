"use client";
import { ArrowLeft, House } from 'lucide-react';
import { allowAppNavigation } from '@/lib/saveFeedback';
import { useRouter, usePathname } from "next/navigation";
import NotificariBell from "./NotificariBell";
import { usePermissions } from "@/hooks/usePermissions";
import { useUiCustomization } from "@/context/UiCustomizationProvider";
import { shortcutLabel } from "@/lib/uiCustomization";

export default function MobileControls() {
  const router = useRouter();
  const pathname = usePathname();
  const { homePage } = usePermissions();
  const { preferences } = useUiCustomization();

  // Nu arătăm butoanele pe login
  if (pathname === "/login" || pathname === "/instalare" || pathname.endsWith("/tipar")) return null;

  return (
    // AM SCOS "md:hidden" -> Acum apare si pe PC, si pe Mobil
    <div className="ui-quick-actions fixed bottom-2 right-2 sm:bottom-6 sm:right-4 z-[9999] flex sm:flex-col items-center gap-1 sm:gap-3 opacity-100">
      
      {/* 1. Clopoțel Notificări (Sus) */}
      <div className="shadow-xl rounded-full bg-white relative">
        {/* Pe PC vrem meniul "top" (sau left), pe mobil "top" e ok că suntem jos */}
        <NotificariBell placement="top" /> 
      </div>

      {/* 2. Buton HOME (Mijloc) */}
      <button 
        onClick={() => { if (allowAppNavigation()) router.push(homePage); }} 
        className="ui-home-control w-12 h-12 bg-blue-600 text-white rounded-full shadow-xl border-2 border-blue-500 flex items-center justify-center text-xl active:scale-95 transition-transform hover:scale-100 hover:bg-blue-700"
        title={`Pagina de start${preferences.shortcuts.home ? ` · ${shortcutLabel(preferences.shortcuts.home)}` : ''}`}
      >
        <House size={16} aria-hidden="true"/>
      </button>

      {/* 3. Buton BACK (Jos) */}
      <button 
        onClick={() => { if (allowAppNavigation()) router.back(); }} 
        className="ui-back-control w-12 h-12 bg-slate-700 text-white rounded-full shadow-xl border-2 border-slate-600 flex items-center justify-center text-xl active:scale-95 transition-transform hover:scale-100 hover:bg-slate-800"
        title={`Înapoi${preferences.shortcuts.back ? ` · ${shortcutLabel(preferences.shortcuts.back)}` : ''}`}
      >
        <ArrowLeft size={16} aria-hidden="true"/>
      </button>

    </div>
  );
}
