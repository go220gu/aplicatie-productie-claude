export type StockAlert = {
  id: string;
  material_id: string | { id: string };
  active: boolean | string;
  prag_min: number;
  notify_user_ids: string[];
};

export function alertMaterialId(alert: StockAlert) {
  return typeof alert.material_id === 'string' ? alert.material_id : alert.material_id?.id;
}

export type StockUser = { id: string; nume_complet?: string; email: string };
export type StockMovement = {
  id: string; created: string; tip: 'intrare' | 'iesire'; cantitate: number;
  format_id?: string; lucrare?: string;
  expand?: {
    format_id?: { nume: string };
    user_id?: { name?: string; nume_complet?: string };
    comanda_id?: { ibee_id?: string; numar?: string; client?: string; titlu?: string };
  };
};
export type StockLog = { intrari: StockMovement[]; iesiri: StockMovement[]; error?: boolean };
