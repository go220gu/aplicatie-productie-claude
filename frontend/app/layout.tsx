import type { Metadata, Viewport } from "next";
import { cookies } from 'next/headers';
import { MOBILE_VIEWPORT_COOKIE, parseDesktopViewportCookie } from '@/lib/mobileDesktop';
import { Inter } from "next/font/google";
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

const inter = Inter({ subsets: ["latin"] });
export async function generateViewport(): Promise<Viewport> {
  const preference = parseDesktopViewportCookie((await cookies()).get(MOBILE_VIEWPORT_COOKIE)?.value);
  return preference ? { width: preference.width, initialScale: Math.min(1, preference.screen / preference.width), viewportFit: 'cover' } : { width: 'device-width', initialScale: 1, viewportFit: 'cover' };
}

export const metadata: Metadata = {
  title: "Productie App",
  description: "Aplicatie de management productie",
  manifest: "/manifest.json",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      {/* Am pastrat suppressHydrationWarning */}
      <body className={inter.className} suppressHydrationWarning={true}>
        <AppRecovery />
        <Suspense fallback={null}><MobileDesktopControls /></Suspense>
       <Suspense fallback={null}>
            <ScrollKeeper />
        </Suspense>
        
        <AuthProvider>
          <HealthMonitor />
          <NotificationCenterProvider serverEnabled={process.env.NOTIFICATIONS_V2_ENABLED === 'true'}>
          <LanguageProvider>
          <ActivityProvider>
          <AppFeaturesProvider>
          <UiTypographyProvider>
          <QuickProgressProvider>
          <MaterialAvailabilityProvider>
          <OperationDependenciesProvider>
          <WorkflowProvider>
          <MachineAlertsProvider>
          <UiCustomizationProvider>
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
          </LanguageProvider>
          </NotificationCenterProvider>
        </AuthProvider>
        {/* AICI SE TERMINA WRAPPER-UL */}

      </body>
    </html>
  );
}
