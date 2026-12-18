import type { ReactNode } from 'react';
import CalendarProductionProvider from '@/context/CalendarProductionProvider';
export default function OperatorLayout({children}:{children:ReactNode}) {return <CalendarProductionProvider>{children}</CalendarProductionProvider>;}
