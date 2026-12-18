import {createStockReservationsHandlers} from '@/lib/server/stockReservationsHttp';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const {GET,POST}=createStockReservationsHandlers();
