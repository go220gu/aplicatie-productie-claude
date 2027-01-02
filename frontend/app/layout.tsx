import type { Metadata, Viewport } from "next";
import { cookies } from 'next/headers';
import { MOBILE_VIEWPORT_COOKIE, parseDesktopViewportCookie } from '@/lib/mobileDesktop';
import "./clean.css";
import UiCustomizationProvider from "@/context/UiCustomizationProvider";
import UiTypographyProvider from "@/context/UiTypographyProvider";
import MobileControls from "@/components/MobileControls";
import HealthMonitor from '@/components/HealthMonitor';
import { AuthProvider } from "@/context/AuthProvider";
import { LanguageProvider } from "@/context/LanguageContext";
import { ActivityProvider } from "@/context/ActivityContext";
import ScrollKeeper from "@/components/ScrollKeeper";
import { Suspense } from "react";
import GlobalShortcuts from "@/components/GlobalShortcuts";
import CommandPalette from "@/components/CommandPalette";
import PushSubscriptionManager from "@/components/PushSubscriptionManager";
import PersonalTaskQuickCreateModal from "@/components/PersonalTaskQuickCreateModal";
import PersonalTasksQuickViewModal from "@/components/PersonalTasksQuickViewModal";
import MachineAlertsProvider from "@/context/MachineAlertsProvider";
import WorkflowIssueLauncher from '@/components/WorkflowIssueLauncher';
import WorkflowProvider from '@/context/WorkflowProvider';
import QuickProgressProvider from '@/context/QuickProgressProvider';
import OperationDependenciesProvider from '@/context/OperationDependenciesProvider';
import MaterialAvailabilityProvider from '@/context/MaterialAvailabilityProvider';
import AppFeaturesProvider from '@/context/AppFeaturesProvider';
import ProductionRevisionCenter from '@/components/ProductionRevisionCenter';
import AppRecovery from '@/components/AppRecovery';
import NotificationCenterProvider from '@/components/NotificationCenterProvider';
import MobileDesktopControls from '@/components/MobileDesktopControls';
import GardaVerificare from '@/components/GardaVerificare';
import GardaFerestre from "@/components/GardaFerestre";
import Anunturi from "@/components/ui/Anulare";
import GardaHala from "@/components/GardaHala";

export async function generateViewport(): Promise<Viewport> {
  const preference = parseDesktopViewportCookie((await cookies()).get(MOBILE_VIEWPORT_COOKIE)?.value);
  return preference ? { width: preference.width, initialScale: Math.min(1, preference.screen / preference.width), viewportFit: 'cover' } : { width: 'device-width', initialScale: 1, viewportFit: 'cover' };
}

export const metadata: Metadata = {
  title: "Craftelis",
  description: "Managementul producției publicitare",
  manifest: "/manifest.json",
};

// Dacă interfața nu pornește (browser deschis chiar când serverul se instalează sau un fișier lipsă), pagina se reia singură, de cel mult trei ori.
const PORNIRE = `(function(){var k='craftelis-reluari',n=0;try{n=+sessionStorage.getItem(k)||0}catch(e){}function reia(){if(window.__craftelis||n>2)return;try{sessionStorage.setItem(k,n+1)}catch(e){return}location.reload()}addEventListener('error',function(e){var t=e.target;if(t&&t.tagName==='SCRIPT'&&t.src)setTimeout(reia,1500)},true);setTimeout(reia,15000)})()`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ro">
      {/* Am pastrat suppressHydrationWarning */}
      <body suppressHydrationWarning={true}>
        <script dangerouslySetInnerHTML={{ __html: PORNIRE }}/>
        <LanguageProvider>
        <AppRecovery />
        <GardaFerestre />
        <Anunturi />
        <Suspense fallback={null}><MobileDesktopControls /></Suspense>
       <Suspense fallback={null}>
            <ScrollKeeper />
        </Suspense>
        
        <AuthProvider>
          <HealthMonitor />
          <NotificationCenterProvider serverEnabled={process.env.NOTIFICATIONS_V2_ENABLED === 'true'}>
          <ActivityProvider>
          <AppFeaturesProvider>
          <UiTypographyProvider>
          <QuickProgressProvider>
          <MaterialAvailabilityProvider>
          <OperationDependenciesProvider>
          <WorkflowProvider>
          <MachineAlertsProvider>
          <UiCustomizationProvider>
          <GardaHala />
          <GardaVerificare />
          <GlobalShortcuts />
          <CommandPalette />
          <WorkflowIssueLauncher />
          <Suspense fallback={null}><ProductionRevisionCenter /></Suspense>
          <PersonalTaskQuickCreateModal />
          <PersonalTasksQuickViewModal />
          <PushSubscriptionManager />
            <div data-application-content style={{ display: 'contents' }}>{children}</div>
            <MobileControls />
          </UiCustomizationProvider>
          </MachineAlertsProvider>
          </WorkflowProvider>
          </OperationDependenciesProvider>
          </MaterialAvailabilityProvider>
          </QuickProgressProvider>
          </UiTypographyProvider>
          </AppFeaturesProvider>
          </ActivityProvider>
          </NotificationCenterProvider>
        </AuthProvider>
        </LanguageProvider>
        {/* AICI SE TERMINA WRAPPER-UL */}

      </body>
    </html>
  );
}
