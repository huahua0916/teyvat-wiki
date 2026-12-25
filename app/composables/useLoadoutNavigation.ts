import { loadoutsPath } from '~/utils/character-tools';

export function useLoadoutNavigation() {
  const router = useRouter();
  function backToLoadouts() {
    const { character, uid, roster } = router.currentRoute.value.query;
    const parentUid = uid || roster;
    const target = typeof character === 'string' && typeof parentUid === 'string'
      ? { path: loadoutsPath, query: { roster: parentUid, sets: character } }
      : loadoutsPath;
    if (router.options.history.state.back === router.resolve(target).fullPath) router.back();
    else void router.replace(target);
  }
  return { loadoutTarget: loadoutsPath, backToLoadouts };
}
