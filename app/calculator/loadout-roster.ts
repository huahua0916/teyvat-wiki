import { showcaseBuildKey, type CharacterShowcase } from '../domain/character-showcase.ts';
import { GANYU_ID, type CharacterInput, type ShowcaseRosterMember } from '../domain/my-characters.ts';
import { loadoutCharacters, loadoutProfile } from './loadout.ts';
import { showcaseLoadout } from './ganyu/showcase-build.js';
import type { SavedLoadout } from './ganyu/loadout-store.js';

export type LoadoutMember = ShowcaseRosterMember & { history?: CharacterShowcase[] };

export function loadoutMembers(members: ShowcaseRosterMember[], items: readonly CharacterInput[]): LoadoutMember[] {
  const histories = new Map(items.map(c => [c.id, c.loadoutHistory]));
  return members.map(({character, gear}) => ({
    character, gear, history: histories.get(character.id)?.filter(g => g.uid === gear.uid),
  }));
}

type Edition = SavedLoadout & { edition: number };
const catalog = new Map(loadoutCharacters.map(actor => [actor.key, actor]));

// A traveler may have switched elements since an earlier showcase was recorded.
// Number each variant independently, in order of first import.
export function loadoutShowcases(members: readonly LoadoutMember[]) {
  const result = new Map<string, Edition[]>();
  for (const { character, gear, history } of members) {
    const editions = new Map((history ?? []).map(g => [showcaseBuildKey(g), g]));
    editions.set(showcaseBuildKey(gear), gear);
    for (const snapshot of editions.values()) {
      const element = snapshot.travelerElement;
      const key = element && element !== '无' ? character.id + '-' + element : character.id;
      if (!catalog.has(key)) continue;
      const list = result.get(key) ?? [];
      result.set(key, list);
      const record = showcaseLoadout(snapshot, loadoutProfile(key));
      if (!record) continue;
      const edition = list.length + 1;
      const name = edition === 1 ? record.name : record.name + ' ' + edition;
      const item = { ...record, name, edition };
      if (snapshot === gear) list.unshift(item);
      else list.push(item);
    }
  }
  return result;
}

export function loadoutRoster(members: readonly LoadoutMember[], local: ReadonlyMap<string, number>) {
  const showcases = loadoutShowcases(members);
  return loadoutCharacters.flatMap(actor => {
    const count = local.get(actor.key === GANYU_ID ? 'ganyu' : actor.key) ?? 0;
    const sets = showcases.get(actor.key);
    if (!sets && !count) return [];
    return [{ actor, count: count + (sets?.length ?? 0) }];
  });
}

type Roster = ReturnType<typeof loadoutRoster>;
export function loadoutAdditions(before: Roster, after: Roster) {
  const previous = new Map(before.map(({actor, count}) => [actor.key, count]));
  const roles: string[] = [], sets: string[] = [];
  for (const {actor, count} of after) {
    const old = previous.get(actor.key);
    if (old === undefined) roles.push(actor.name);
    else if (count > old) sets.push(actor.name);
  }
  return {roles, sets};
}
