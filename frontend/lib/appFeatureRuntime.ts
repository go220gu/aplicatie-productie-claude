import { appFeatureEnabled, normalizeAppFeatures, type AppFeatureFlags, type AppFeatureId } from './appFeatures';
// Memory only: never share a previous tenant's settings through browser storage.
let flags: AppFeatureFlags = normalizeAppFeatures();
let ready = false;
export function setRuntimeAppFeatures(value?: unknown) { flags = normalizeAppFeatures(value); ready = value !== undefined; }
export function runtimeAppFeaturesReady() { return ready; }
export function runtimeAppFeatureEnabled(id: AppFeatureId) { return appFeatureEnabled(flags, id); }
