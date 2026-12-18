export type ComentariuRecord = {
  id: string;
  text?: string;
  atasament?: string;
  user_id?: string;
  created?: string;
  sters?: boolean;
  sters_de?: string;
  sters_la?: string;
  expand?: {
    user_id?: { id?: string; name?: string; email?: string };
    sters_de?: { id?: string; name?: string; email?: string };
  };
};

export function getComentariuUserName(
  user?: { name?: string; email?: string } | null,
  fallback = "Utilizator"
): string {
  return user?.name || user?.email || fallback;
}

export function formatComentariuStergereData(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("ro-RO", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function canDeleteComentariu(
  com: ComentariuRecord,
  currentUserId?: string | null,
  isAdmin = false
): boolean {
  if (!currentUserId || com.sters) return false;
  if (isAdmin) return true;
  return com.user_id === currentUserId;
}

export function buildComentariuStergereMesaj(
  com: ComentariuRecord,
  fallbackDeleterName = "Un utilizator"
): string {
  const deleterName = getComentariuUserName(com.expand?.sters_de, fallbackDeleterName);
  const when = formatComentariuStergereData(com.sters_la);
  return `${deleterName} a șters acest comentariu la ${when}`;
}
