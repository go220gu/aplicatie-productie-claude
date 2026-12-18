export const CONFIRMATION_SECTIONS = ['files', 'technical', 'materials'] as const;
export type ConfirmationSection = typeof CONFIRMATION_SECTIONS[number];
export type ConfirmationStatus = 'confirmed' | 'not_required' | 'pending';
export type ConfirmationEvent = {
  section: ConfirmationSection; status: ConfirmationStatus; revision: number;
  signature: string; actorId: string; actorName: string; at: string;
};
export type ConfirmationView = {
  revision: number; signature: string; state: ConfirmationStatus | 'outdated'; event: ConfirmationEvent | null;
};
export type ProductionConfirmationView = {
  orderId: string; canConfirm: boolean; sections: Record<ConfirmationSection, ConfirmationView>; history: ConfirmationEvent[];
};
