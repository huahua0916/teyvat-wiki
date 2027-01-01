import type { LocationQuery } from 'vue-router';

import { GANYU_ID } from '../domain/my-characters.ts';
export const rosterDamagePath = '/calculator/detail';
export const damagePath = '/calculator/ganyu';
export type DamageView = 'single' | 'select' | 'compare';

export function damageLink(uid: string, view: DamageView, keys: string[] = [], avatar: string = GANYU_ID) {
  const query: Record<string, string> = { uid };
  if (view === 'single') query.set = keys[0]!;
  else {
    query.view = view;
    if (keys.length) query.sets = keys.join(',');
  }
  if (avatar !== GANYU_ID) return { path:rosterDamagePath, query:{...query, avatar} as Record<string,string> };
  return { path: damagePath, query };
}

// Showcase editions and local IDs are separate namespaces. Resolve them only
// against the current owner's sets after the UID library has loaded.
export function damageRoute(query: LocationQuery) {
  const { uid, view, set, sets } = query;
  if (typeof uid !== 'string' || !/^\d{9,10}$/.test(uid)) return;
  function valid(key: string) {
    return /^(?:local|showcase)-[1-9]\d*$/.test(key) && Number.isSafeInteger(Number(key.split('-')[1]));
  }
  if (view === 'select' || view === 'compare') {
    const keys = typeof sets === 'string' && sets ? sets.split(',') : [];
    if ((sets != null && typeof sets !== 'string') || !keys.every(valid) || new Set(keys).size !== keys.length) return;
    if (view === 'compare' && keys.length < 2) return;
    return { uid, view, keys } as const;
  }
  if (view == null && typeof set === 'string' && valid(set)) return { uid, view:'single', keys:[set] } as const;
}
