import type { LocationQuery } from 'vue-router';

export const loadoutsPath = '/loadouts';
export function loadoutSetsLink(roster: string, sets: string) {
  return { path: loadoutsPath, query: { roster, sets } };
}
const single = (value: unknown) => typeof value === 'string' && value ? value : undefined;
const isSet = (value: string) => /^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value));

export function showcaseLoadoutLink(id: string, uid: string, element?: string) {
  const character = element && element !== '无' ? id + '-' + element : id;
  return { path: loadoutsPath, query: { character, uid } };
}

// The editor has one source at a time. A showcase is copied, never overwritten.
export function loadoutQuery(query: Partial<LocationQuery>) {
  const result: Record<string, string> = {};
  const character = single(query.character);
  const roster = single(query.roster);
  const validRoster = roster && /^\d{9,10}$/.test(roster) ? roster : undefined;
  const sets = single(query.sets);
  if (!character && validRoster && sets) return { roster: validRoster, sets };
  if (character) result.character = character;
  const set = single(query.set), uid = single(query.uid);
  if (set && isSet(set)) result.set = set;
  else if (uid && /^\d{9,10}$/.test(uid)) result.uid = uid;
  else if (character && single(query.plan) && single(query.owner)) {
    result.plan = String(query.plan);
    result.owner = String(query.owner);
  }
  const edition = single(query.edition);
  if (result.uid && edition && isSet(edition)) result.edition = edition;
  if ((result.set || result.uid) && (query.action === 'preview' || query.action === 'copy')) {
    result.action = query.action;
  }
  // A stored or new set belongs to the roster even when its gear came from another UID.
  if (character && validRoster && !result.uid && (result.set || result.plan || query.action === 'new')) {
    result.roster = validRoster;
    if (!result.set && !result.plan) result.action = 'new';
  }
  // Older saved links without a character belonged to the Ganyu editor.
  if (!character && (result.set || result.uid)) result.character = '10000037';
  if (!result.character && validRoster) {
    result.roster = validRoster;
    for (const key of ['q', 'element', 'weapon', 'rarity', 'sort']) {
      const value = single(query[key]);
      if (value) result[key] = value;
    }
    const page = single(query.page);
    if ((result.q || result.element || result.weapon || result.rarity) && page && isSet(page) && Number(page) > 1) {
      result.page = page;
    }
  }
  return result;
}

// Old bookmarks shared /my-characters with UID rosters and the artifact-only editor.
export function legacyLoadoutLink(query: LocationQuery) {
  if (query.view !== 'plans' && (query.uid || !query.character)) return;
  const mode = single(query.mode);
  const action = mode === 'inspect' ? 'preview' : mode === 'copy' ? 'copy' : undefined;
  return {
    path: loadoutsPath,
    query: loadoutQuery({
      character: single(query.avatar) || single(query.character),
      set: query.set, uid: query.uid, action, plan: query.plan, owner: query.owner,
    }),
  };
}

export function legacyCalculatorLink(query: LocationQuery) {
  if (!query.plan && query.view !== 'home' && query.view !== 'library-new') return;
  return { path: loadoutsPath, query: loadoutQuery(query) };
}
