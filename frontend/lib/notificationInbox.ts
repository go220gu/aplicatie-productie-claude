export type InboxNotification = {
  id: string; text: string; title: string; link: string; citit: boolean;
  created: string; sound: boolean; push: boolean; orderLabel?: string;
};

export function notificationOrderId(link: string) {
  return /^\/comenzi\/([a-z0-9]{15})(?:[/?#]|$)/.exec(link || '')?.[1] || '';
}

export function notificationRequestId(link: string) {
  return /^\/cereri\/([a-z0-9]{15})(?:[/?#]|$)/.exec(link || '')?.[1] || '';
}

export function groupInbox(notes: InboxNotification[]) {
  const groups = new Map<string, {id: string; label: string; notes: InboxNotification[]}>();
  for (const note of notes) {
    const orderId = notificationOrderId(note.link), requestId = notificationRequestId(note.link), key = orderId || (requestId && `cerere:${requestId}`) || 'other';
    let group = groups.get(key);
    if (!group) {
      group = {id: key, label: note.orderLabel || (orderId || requestId ? note.title : 'Alte notificări'), notes: []};
      groups.set(key, group);
    }
    group.notes.push(note);
  }
  return [...groups.values()];
}

export function notificationPopoverPosition(anchor: {left: number; right: number; top: number; bottom: number}, width: number, height: number) {
  const panelWidth = Math.min(390, Math.max(0, width - 16));
  const below = height - anchor.bottom - 8, above = anchor.top - 8;
  const useBelow = below >= Math.min(360, above);
  const panelHeight = Math.min(520, Math.max(100, (useBelow ? below : above) - 8), Math.max(100, height - 16));
  return {
    left: Math.max(8, Math.min(anchor.right - panelWidth, width - panelWidth - 8)),
    top: Math.max(8, useBelow ? anchor.bottom + 8 : anchor.top - panelHeight - 8),
    width: panelWidth, height: panelHeight,
  };
}
