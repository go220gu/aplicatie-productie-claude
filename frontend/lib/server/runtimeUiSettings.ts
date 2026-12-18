import type PocketBase from 'pocketbase';
import { appFeatureEnabled, type AppFeatureSnapshot } from '../appFeatures';
import type { RuntimeUiSettings } from '../runtimeUiSettings';
import { quickProgressAccess } from './quickProgressAccess';
import { UiTypographyService } from './uiTypographyService';

/** Request-local only: private settings and access checks are not shared across actors. */
export async function readRuntimeUiSettings(admin: PocketBase, actor: { id: string }, flags: AppFeatureSnapshot['flags'], deps = { quickProgressAccess, typography: (access: Awaited<ReturnType<typeof quickProgressAccess>>) => new UiTypographyService(admin).effective(actor, access) }): Promise<RuntimeUiSettings> {
  const typography = appFeatureEnabled(flags, 'uiTypography'), quick = appFeatureEnabled(flags, 'calendarOperationEditing');
  const result: RuntimeUiSettings = { errors: {} };
  if (!typography && !quick) return result;
  let access: Awaited<ReturnType<typeof quickProgressAccess>>;
  try { access = await deps.quickProgressAccess(admin, actor.id); }
  catch (error) {
    console.error('Runtime UI access unavailable', { status: Number((error as {status?:number}).status) || 500 });
    if (typography) result.errors.typography = 'Aspectul nu a putut fi actualizat. Se păstrează ultimul profil încărcat.';
    if (quick) result.errors.quickAccess = 'Accesul la modificarea progresului nu a putut fi verificat.';
    return result;
  }
  if (quick) result.quickAccess = { allowed: access.allowed, revision: access.revision };
  if (typography) {
    try { result.typography = await deps.typography(access); }
    catch (error) {
      console.error('Runtime typography unavailable', { status: Number((error as {status?:number}).status) || 500 });
      result.errors.typography = 'Aspectul nu a putut fi actualizat. Se păstrează ultimul profil încărcat.';
    }
  }
  return result;
}
