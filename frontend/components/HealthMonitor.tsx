"use client";
import { useEffect } from 'react';
import { useAuth } from '@/context/AuthProvider';
import pb from '@/lib/pocketbase';
import { observeHealth } from '@/lib/appHealth';

export default function HealthMonitor() {
  const {user,isAdmin} = useAuth();
  const uid = isAdmin ? user?.id : undefined;
  useEffect(()=>{
    if (!uid) return;
    let origin = '';
    try { origin = new URL(pb.baseURL,location.href).origin; } catch { /* Still observe same-origin requests. */ }
    return observeHealth(uid,origin);
  },[uid]);
  return null;
}
