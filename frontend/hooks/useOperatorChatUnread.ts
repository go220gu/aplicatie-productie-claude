"use client";

import { useState, useEffect, useCallback } from "react";
import pb from "@/lib/pocketbase";

const CHAT_COLLECTION = "operator_chat";
const READ_COLLECTION = "operator_chat_read";

/** Returns list of utilaje that have unread chat messages for the current user. */
export function useOperatorChatUnread() {
  const [unreadUtilaje, setUnreadUtilaje] = useState<string[]>([]);

  const fetchUnread = useCallback(async () => {
    const userId = pb.authStore.model?.id;
    if (!userId) {
      setUnreadUtilaje([]);
      return;
    }
    try {
      const [messagesRes, readRes] = await Promise.all([
        pb.collection(CHAT_COLLECTION).getList(1, 300, { sort: "-created", requestKey: null }),
        pb.collection(READ_COLLECTION).getFullList({ filter: `user_id="${userId}"`, requestKey: null }),
      ]);
      const messages = messagesRes?.items || [];
      const readMap: Record<string, string> = {};
      (readRes || []).forEach((r: any) => {
        readMap[r.utilaj] = r.last_read_at || "";
      });
      const latestByUtilaj: Record<string, string> = {};
      messages.forEach((m: any) => {
        const u = m.utilaj;
        if (u && (!latestByUtilaj[u] || (m.created && m.created > latestByUtilaj[u]))) {
          latestByUtilaj[u] = m.created || "";
        }
      });
      const unread: string[] = [];
      Object.keys(latestByUtilaj).forEach((utilaj) => {
        const lastMsg = latestByUtilaj[utilaj];
        const lastRead = readMap[utilaj];
        if (!lastRead || lastMsg > lastRead) unread.push(utilaj);
      });
      unread.sort();
      setUnreadUtilaje(unread);
    } catch {
      setUnreadUtilaje([]);
    }
  }, []);

  useEffect(() => {
    fetchUnread();
    let unsubChat: (() => void) | null = null;
    let unsubRead: (() => void) | null = null;
    pb.collection(CHAT_COLLECTION)
      .subscribe("*", () => fetchUnread())
      .then((u) => { unsubChat = u; })
      .catch(() => {});
    pb.collection(READ_COLLECTION)
      .subscribe("*", () => fetchUnread())
      .then((u) => { unsubRead = u; })
      .catch(() => {});
    return () => { unsubChat?.(); unsubRead?.(); };
  }, [fetchUnread]);

  return { unreadUtilaje, refetch: fetchUnread };
}

/** Call when operator page is opened to mark all utilaje as read for the current user. */
export async function markOperatorChatReadForAll(utilaje: string[]) {
  const userId = pb.authStore.model?.id;
  if (!userId || !utilaje.length) return;
  const now = new Date().toISOString();
  try {
    const existing = await pb.collection(READ_COLLECTION).getFullList({ filter: `user_id="${userId}"` });
    const byUtilaj = Object.fromEntries((existing || []).map((r: any) => [r.utilaj, r]));
    for (const utilaj of utilaje) {
      const rec = byUtilaj[utilaj];
      if (rec) {
        await pb.collection(READ_COLLECTION).update(rec.id, { last_read_at: now });
      } else {
        await pb.collection(READ_COLLECTION).create({ user_id: userId, utilaj, last_read_at: now });
      }
    }
  } catch (e) {
    console.error("markOperatorChatReadForAll", e);
  }
}
