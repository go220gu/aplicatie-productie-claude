import { createSessionRequest } from '@/lib/sessionRequest';
import { useState, useEffect, useCallback, useSyncExternalStore } from 'react';
import { asculta, citesteModule, citesteModuleServer, incarcaModule } from '@/lib/moduleRuntime';
import { zonaActiva } from '@/lib/module';
import pb from '@/lib/pocketbase';
import { useAuth } from '@/context/AuthProvider'; // Folosim noul context

export type PermissionLevel = 'none' | 'view' | 'edit';

const PRIORITY: Record<PermissionLevel, number> = { none: 0, view: 1, edit: 2 };
type RolePermission = { role_id?: string; role_name?: string; permissions?: Record<string, unknown> };
const sharedRoles = createSessionRequest<RolePermission[]>();

export function usePermissions() {
  const { user, isAdmin, isLoading: authLoading } = useAuth();
  const rolesKey = JSON.stringify(Array.isArray(user?.roluri) ? user.roluri : []);
  const owner = user?.id ? JSON.stringify([user.id, pb.authStore.token, rolesKey]) : '';
  const [state, setState] = useState<{ owner: string; permissions: Record<string, PermissionLevel> }>({ owner: '', permissions: {} });
  const [retry, setRetry] = useState(0);
  const stareModule = useSyncExternalStore(asculta, citesteModule, citesteModuleServer), sesiune = String(user?.id || '');
  useEffect(() => { void incarcaModule(sesiune); }, [sesiune]);
  const moduleGata = !sesiune || stareModule.sesiune === sesiune && stareModule.gata, active = stareModule.sesiune === sesiune ? stareModule.active : null;
  useEffect(() => { const refresh = () => setRetry(value => value + 1); window.addEventListener('online', refresh); window.addEventListener('focus', refresh); window.addEventListener('app-permissions-retry', refresh); return () => { window.removeEventListener('online', refresh); window.removeEventListener('focus', refresh); window.removeEventListener('app-permissions-retry', refresh); }; }, []);
  const hasRoles = rolesKey !== '[]';
  useEffect(() => {
    if (authLoading || !owner || isAdmin || !hasRoles) return;
    let alive = true;
    sharedRoles(owner, async () => await pb.collection('role_permissions').getFullList({ requestKey: null }) as RolePermission[])
      .then(allPerms => {
        const permissions: Record<string, PermissionLevel> = {};
        for (const roleId of JSON.parse(rolesKey) as string[]) {
          const role = allPerms.find(row => row.role_id === roleId || row.role_name === roleId);
          for (const [zone, level] of Object.entries(role?.permissions || {})) {
            if (typeof level === 'string' && Object.hasOwn(PRIORITY, level) && PRIORITY[level as PermissionLevel] > PRIORITY[permissions[zone] || 'none']) permissions[zone] = level as PermissionLevel;
          }
        }
        if (alive) setState({ owner, permissions });
      })
      .catch(error => { console.error('Err permissions:', error); if (alive) { window.dispatchEvent(new CustomEvent('app-recovery-error', { detail: 'Drepturile de acces nu au putut fi încărcate. Verifică legătura la internet și reîncearcă pagina; nu este necesar să ștergi toate cookie-urile.' })); } });
    return () => { alive = false; };
  }, [authLoading, owner, rolesKey, isAdmin, hasRoles, retry]);
  const current = state.owner === owner;
  const loading = authLoading || !moduleGata || !!owner && !isAdmin && hasRoles && !current;
  const roleName = isAdmin ? 'Administrator' : hasRoles ? (JSON.parse(rolesKey) as string[]).join(', ') : owner ? 'F\u0103r\u0103 Rol' : '';
  const can = useCallback((zone: string): PermissionLevel => {
    if (!zonaActiva(zone, active)) return 'none';
    if (isAdmin) return 'edit';
    if (authLoading || !owner || !hasRoles || !current) return 'none';
    return state.permissions[zone] || 'none';
  }, [isAdmin, authLoading, owner, hasRoles, current, state.permissions, active]);

  // Pagina de start a userului (după login / la acces interzis). Doar rute permise.
  const ALLOWED_HOME_ROUTES = ['/', '/cereri', '/aprovizionare', '/logistica', '/montaje', '/campanii', '/comenzi', '/calendar', '/productie', '/magazie', '/clienti', '/operator', '/hala', '/pontaj'];
  const homePage: string = (() => {
    if (!user?.home_page) return '/';
    const v = user.home_page as string;
    return ALLOWED_HOME_ROUTES.includes(v) ? v : '/';
  })();

  return { can, loading, roleName, isAdmin, homePage };
}
