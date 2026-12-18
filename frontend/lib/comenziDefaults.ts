export type ComenziDefaultsConfig = {
  /** ID-uri utilizatori → tag persoană via global_tags.user_associated */
  default_user_ids?: string[];
  /** Tag-uri persoană directe (nume), în plus față de utilizatori */
  tags_persoane?: string[];
  tags_utilaje?: string[];
  status?: string;
  prioritate?: string;
  tip_deadline?: string;
  tip_livrare?: '' | 'livrare' | 'curier' | 'ridicare' | 'montaj';
  in_productie?: boolean;
  este_ferma?: boolean;
};

export const EMPTY_COMENZI_DEFAULTS: ComenziDefaultsConfig = {
  default_user_ids: [],
  tags_persoane: [],
  tags_utilaje: [],
  status: '',
  prioritate: '',
  tip_deadline: '',
  tip_livrare: '',
  in_productie: false,
  este_ferma: false,
};

export function parseComenziDefaults(raw: unknown): ComenziDefaultsConfig {
  if (!raw || typeof raw !== 'object') return { ...EMPTY_COMENZI_DEFAULTS };
  const d = raw as Record<string, unknown>;
  return {
    default_user_ids: Array.isArray(d.default_user_ids)
      ? d.default_user_ids.filter((x): x is string => typeof x === 'string')
      : [],
    tags_persoane: Array.isArray(d.tags_persoane)
      ? d.tags_persoane.filter((x): x is string => typeof x === 'string')
      : [],
    tags_utilaje: Array.isArray(d.tags_utilaje)
      ? d.tags_utilaje.filter((x): x is string => typeof x === 'string')
      : [],
    status: typeof d.status === 'string' ? d.status : '',
    prioritate: typeof d.prioritate === 'string' ? d.prioritate : '',
    tip_deadline: typeof d.tip_deadline === 'string' ? d.tip_deadline : '',
    tip_livrare:
      d.tip_livrare === 'livrare' ||
      d.tip_livrare === 'curier' ||
      d.tip_livrare === 'ridicare' ||
      d.tip_livrare === 'montaj'
        ? d.tip_livrare
        : '',
    in_productie: !!d.in_productie,
    este_ferma: !!d.este_ferma,
  };
}

export function resolveTagNamesFromUserIds(
  userIds: string[],
  allTags: { nume?: string; user_associated?: string; tip?: string }[]
): string[] {
  const names: string[] = [];
  for (const uid of userIds) {
    const tag = allTags.find((t) => t.tip === 'persoana' && t.user_associated === uid);
    if (tag?.nume) names.push(tag.nume);
  }
  return names;
}

export function collectDefaultPersoaneTags(
  defaults: ComenziDefaultsConfig,
  allTags: { nume?: string; user_associated?: string; tip?: string }[]
): string[] {
  return Array.from(
    new Set([
      ...resolveTagNamesFromUserIds(defaults.default_user_ids ?? [], allTags),
      ...(defaults.tags_persoane ?? []),
    ])
  );
}
