import type {ReactNode} from 'react';
import StockReservationsProvider from '@/context/StockReservationsProvider';
export default function WarehouseLayout({children}:{children:ReactNode}){return <StockReservationsProvider>{children}</StockReservationsProvider>;}
