import type { ReactNode } from 'react';
import CalendarProductionProvider from '@/context/CalendarProductionProvider';
export default function CalendarLayout({ children }: { children: ReactNode }) { return <CalendarProductionProvider>{children}</CalendarProductionProvider>; }
