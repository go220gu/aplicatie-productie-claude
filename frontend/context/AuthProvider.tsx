"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import pb from "@/lib/pocketbase";

type AuthUser = typeof pb.authStore.record;

interface AuthContextType {
  user: AuthUser;
  isAdmin: boolean;
  isLoading: boolean;
  refreshAuth: () => void;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  isAdmin: false,
  isLoading: true,
  refreshAuth: () => {},
});

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<AuthUser>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  // Funcție care procesează userul și determină dacă e admin
  const processUser = (model: AuthUser) => {
      if (!model) {
          setUser(null);
          setIsAdmin(false);
          return;
      }

      setUser(model);
      
      const roles: unknown = model.roluri;
      setIsAdmin(Array.isArray(roles) ? roles.includes('admin') : roles === 'admin');
  };

  useEffect(() => {
    let isMounted = true;

    const initAuth = async () => {
        // 1. Oprim anularea automată (critic pentru Vercel)
        pb.autoCancellation(false);

        // 2. Verificăm dacă avem ceva în memorie
        if (pb.authStore.isValid && pb.authStore.model) {
            const initialToken = pb.authStore.token;
            try {
                // --- FIXUL SUPREM: AUTH REFRESH ---
                // Nu avem încredere doar în localStorage. Cerem date proaspete de la server.
                // Asta garantează că primim rolurile corecte.
                const refreshedAuth = await pb.collection('users').authRefresh({ requestKey: null, signal: AbortSignal.timeout(15000) });
                
                if (isMounted) {
                    processUser(refreshedAuth.record);
                }
            } catch (error) {
                console.error("Sesiune expirată sau invalidă:", error);
                // Dacă token-ul nu mai e bun, curățăm tot
                const status = error && typeof error === "object" && "status" in error ? Number(error.status) : 0;
                if (isMounted && initialToken === pb.authStore.token && (status === 401 || status === 403)) pb.authStore.clear();
                if (isMounted) {
                    processUser(pb.authStore.isValid ? pb.authStore.record : null);
                    if (status !== 401 && status !== 403) window.dispatchEvent(new CustomEvent('app-recovery-error', { detail: 'Conexiunea pentru verificarea sesiunii nu a răspuns. Sesiunea locală a fost păstrată; încearcă reîncărcarea când conexiunea revine.' }));
                }
            }
        } else {
            // Nu e logat
            if (isMounted) {
                processUser(null);
            }
        }

        // 3. Abia acum ridicăm bariera
        if (isMounted) {
            setIsLoading(false);
        }
    };

    initAuth();

    // Ascultăm schimbările ulterioare (Login manual / Logout manual)
    const unsubscribe = pb.authStore.onChange((token, model) => {
        processUser(model);
    });

    return () => {
        isMounted = false;
        unsubscribe();
    };
  }, []);

  // --- BARIERA DE ÎNCĂRCARE ---
  // Nu lăsăm aplicația să se randeze până nu am confirmat cu serverul cine ești.
  if (isLoading) {
      return (
        <div className="fixed inset-0 bg-slate-50 flex items-center justify-center z-[9999]">
            <div className="flex flex-col items-center gap-4">
                <div className="w-10 h-10 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
                <div className="text-sm font-bold text-slate-500 animate-pulse">Se sincronizează datele...</div>
            </div>
        </div>
      );
  }

  return (
    <AuthContext.Provider value={{ user, isAdmin, isLoading, refreshAuth: () => processUser(pb.authStore.model) }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
