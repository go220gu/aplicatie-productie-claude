"use client";

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import pb, { safeUnsubscribe } from '@/lib/pocketbase';

type ActivityContextType = {
  currentSession: import("pocketbase").RecordModel | null;
  loading: boolean;
  startActivity: (
    comandaId?: string | null,
    meta?: { label?: string; taskId?: string }
  ) => Promise<void>;
  stopActivity: () => Promise<void>;
};

const ActivityContext = createContext<ActivityContextType>({
  currentSession: null,
  loading: true,
  startActivity: async () => {},
  stopActivity: async () => {},
});

export function ActivityProvider({ children }: { children: React.ReactNode }) {
  const [currentSession, setCurrentSession] = useState<import("pocketbase").RecordModel | null>(null);
  const [loading, setLoading] = useState(true);
  const getStoredTaskMeta = (
    sessionId: string | undefined | null
  ): { label?: string; taskId?: string } | null => {
    if (!sessionId) return null;
    try {
      const raw =
        window.localStorage.getItem(`work_session_custom_task_${sessionId}`) ??
        window.localStorage.getItem(`work_session_custom_task_label_${sessionId}`);
      if (!raw) return null;
      // Backward compat: old key stored plain string label.
      if (typeof raw === "string" && raw.startsWith("{")) {
        const parsed = JSON.parse(raw);
        return { label: parsed?.label, taskId: parsed?.taskId };
      }
      return { label: raw };
    } catch {
      return null;
    }
  };

  const checkCurrentActivity = useCallback(async () => {
    try {
      const user = pb.authStore.model;
      if (!user) return;
      const active = await pb.collection('work_sessions').getFirstListItem(
        `user="${user.id}" && end=""`,
        { expand: 'comanda' }
      );

      const stored = getStoredTaskMeta(active?.id);
      const task_label = stored?.label || undefined;
      const task_id = stored?.taskId || undefined;

      setCurrentSession(task_label || task_id ? { ...active, task_label, task_id } : active);
    } catch {
      setCurrentSession(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    checkCurrentActivity();
    pb.collection('work_sessions').subscribe('*', (e) => {
      if (e.record.user === pb.authStore.model?.id) {
        checkCurrentActivity();
      }
    }).catch(() => {});
    return () => { safeUnsubscribe('work_sessions', '*'); };
  }, [checkCurrentActivity]);

  const startActivity = useCallback(
    async (
      comandaId?: string | null,
      meta?: { label?: string; taskId?: string }
    ) => {
    const user = pb.authStore.model;
    if (!user) return;
    const label = meta?.label || null;
    const taskId = meta?.taskId || null;

    try {
      const openSessions = await pb.collection('work_sessions').getFullList({
        filter: `user="${user.id}" && end=""`,
      });
      const now = new Date();
      for (const session of openSessions) {
        const start = new Date(session.start);
        const diffSeconds = Math.floor((now.getTime() - start.getTime()) / 1000);
        await pb.collection('work_sessions').update(session.id, {
          end: now.toISOString(),
          duration: diffSeconds,
        });
      }
    } catch {}

    const data: {user:string; start:string; comanda?:string} = {
      user: user.id,
      start: new Date().toISOString(),
    };

    if (comandaId) data.comanda = comandaId;

    const created = await pb.collection('work_sessions').create(data);

    if (label) {
      try {
        window.localStorage.setItem(
          `work_session_custom_task_${created?.id}`,
          JSON.stringify({ label, taskId })
        );
      } catch {}
    }

    await checkCurrentActivity();
    },
    [checkCurrentActivity]
  );

  const stopActivity = useCallback(async () => {
    if (!currentSession) return;
    const now = new Date();
    const start = new Date(currentSession.start);
    const diffSeconds = Math.floor((now.getTime() - start.getTime()) / 1000);
    await pb.collection('work_sessions').update(currentSession.id, {
      end: now.toISOString(),
      duration: diffSeconds,
    });
    // Nu ștergem meta-ul task-ului din localStorage pentru session-ul închis,
    // ca să putem afișa corect denumirea task-ului în istoricul (MyHistoryModal)
    // chiar și pentru task-uri nelegate de comenzi.
    setCurrentSession(null);
  }, [currentSession]);

  return (
    <ActivityContext.Provider
      value={{ currentSession, loading, startActivity, stopActivity }}
    >
      {children}
    </ActivityContext.Provider>
  );
}

export function useActivity() {
  return useContext(ActivityContext);
}
