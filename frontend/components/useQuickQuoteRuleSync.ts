"use client";
import { useCallback, useEffect, useRef, useState } from 'react';
import pb from '@/lib/pocketbase';
import { mergeSharedQuoteRules, readSharedQuoteRules, resolveSharedQuoteRules } from '@/lib/quickQuoteRuleSharing';
import { restoreQuoteRules, type QuickQuoteRules } from '@/lib/quickQuoteRules';
import { quoteRulesKey } from '@/lib/quickQuoteDrafts';

export default function useQuickQuoteRuleSync(userId: string, apply: (rules: QuickQuoteRules) => void) {
  const [followUserId, setFollow] = useState<string | null>(null), [syncError, setError] = useState(''), [loaded, setLoaded] = useState(false);
  const applyRef = useRef(apply); applyRef.current = apply;
  const generation = useRef(0), saving = useRef(false);
  const signature = useRef('');
  const read = useCallback(async (id: string) => (await pb.collection('users').getOne(id, { fields: 'id,table_config', requestKey: null })).table_config, []);
  const applyRules = useCallback((rules: QuickQuoteRules) => { const next = JSON.stringify(rules); if (signature.current === next) return; signature.current = next; try { localStorage.setItem(quoteRulesKey(userId), next); } catch { /* The cloud copy remains available if browser storage is full. */ } applyRef.current(rules); }, [userId]);
  useEffect(() => {
    let active = true, running = false;
    const refresh = async () => {
      if (running || saving.current || document.visibilityState === 'hidden') return;
      running = true; const version = generation.current;
      try {
        const own = readSharedQuoteRules(await read(userId));
        if (active && version === generation.current) setFollow(own?.followUserId || null);
        const rules = own ? await resolveSharedQuoteRules(userId, read) : null;
        if (active && version === generation.current) { setFollow(own?.followUserId || null); if (rules) applyRules(rules); setError(''); }
      } catch (error) { if (active && version === generation.current) setError(error instanceof Error ? error.message : 'Sincronizarea regulilor a eșuat.'); }
      finally { running = false; if (active) setLoaded(true); }
    };
    void refresh(); const timer = setInterval(() => void refresh(), 30000);
    window.addEventListener('focus', refresh);
    return () => { active = false; clearInterval(timer); window.removeEventListener('focus', refresh); };
  }, [userId, read, applyRules]);
  const save = async (rules: QuickQuoteRules, source: string | null = followUserId) => {
    if (saving.current) throw new Error('Se salvează deja regulile.');
    saving.current = true; generation.current++;
    try {
      const next = source ? await resolveSharedQuoteRules(source, read, new Set([userId])) : restoreQuoteRules(rules);
      const fresh = await read(userId);
      await pb.collection('users').update(userId, { table_config: mergeSharedQuoteRules(fresh, next, source) }, { requestKey: null });
      setFollow(source); applyRules(next); setError(''); return next;
    } finally { saving.current = false; }
  };
  return { followUserId, syncError, loaded, save };
}
