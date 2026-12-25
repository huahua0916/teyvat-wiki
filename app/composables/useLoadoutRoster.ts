import { loadoutMembers, loadoutShowcases } from '~/calculator/loadout-roster';
import { useShowcaseRosters } from './useShowcaseRosters';

export function useLoadoutRoster(uid: () => string, avatar?: string) {
  const { store, accounts, groups } = useShowcaseRosters();
  const account = computed(() => accounts.value.find(a => a.uid === uid()));
  // The calculator clones individual pieces. Keep Vue proxies out of its snapshots.
  const members = computed(() => loadoutMembers(
    (groups.value.get(uid()) ?? []).map(({character, gear}) => ({character, gear:toRaw(gear)})),
    toRaw(store.items.value),
  ));
  const versions = computed(() => {
    if (!avatar) return [];
    const relevant = members.value.filter(m => m.character.id === avatar.split('-')[0]);
    return loadoutShowcases(relevant).get(avatar) ?? [];
  });
  return { store, accounts, groups, account, members, versions };
}
