import { useLoadoutRoster } from '~/composables/useLoadoutRoster';
import { loadoutProfile } from '~/calculator/loadout';
import { loadoutArtifactSummary, loadoutLibrary, loadoutUid, type SavedLoadout } from '~/calculator/ganyu/loadout-store.js';

// The parent is keyed by UID and avatar. Re-read the current owner's library on entry.
export function useCharacterSets(props: { avatar: string; uid: string }) {
  const { store, account, versions, members } = useLoadoutRoster(() => props.uid, props.avatar);
  const profile = loadoutProfile(props.avatar);
  const { character } = profile;
  const known = computed(() => !!account.value);
  const incomplete = computed(() => !versions.value.length && members.value.some(m =>
    m.character.id === character.id && (!character.variantElement || character.variantElement === m.gear.travelerElement)));
  const plans = computed(() => store.items.value.find(c => c.id === character.id)?.plans ?? []);
  const saved = shallowRef<SavedLoadout[]>([]);
  const unassigned = shallowRef<SavedLoadout[]>([]);
  const assigning = ref(false);
  const loading = ref(false);
  const error = ref('');
  const retry = ref(0);

  // Re-read on entry, including Back after saving a new set. Never show the previous owner's library.
  watch([store.owner, known, retry], async ([owner, ready], _, onCleanup) => {
    saved.value = [];
    unassigned.value = [];
    error.value = '';
    loading.value = ready;
    if (!ready) return;
    let stale = false;
    onCleanup(() => { stale = true; });
    try {
      const records = await loadoutLibrary(owner, [], profile.avatarKey);
      if (stale) return;
      saved.value = records.filter(record => loadoutUid(record) === props.uid);
      unassigned.value = records.filter(record => !loadoutUid(record));
    } catch (cause) {
      if (!stale) error.value = cause instanceof Error ? cause.message : '未能读取本机套装。';
    } finally {
      if (!stale) loading.value = false;
    }
  }, { immediate: import.meta.client });

  async function assign({ id, version }: SavedLoadout) {
    const owner = store.owner.value;
    assigning.value = true;
    try {
      await loadoutLibrary(owner, [{ id, version, assign: true }], profile.avatarKey, props.uid);
      if (store.owner.value === owner) retry.value++;
    } catch (cause) {
      if (store.owner.value === owner) error.value = cause instanceof Error ? cause.message : '未能关联此套装。';
    } finally {
      assigning.value = false;
    }
  }

  const sets = computed(() => {
    const records: (SavedLoadout & {edition?: number})[] = [...versions.value, ...saved.value];
    return records.map(({ id, name, snapshot, edition }) => ({
      key: edition ? 'showcase-' + edition : 'local-' + id,
      name, snapshot,
      weapon: profile.weaponById.get(snapshot.a.weaponId),
      artifacts: loadoutArtifactSummary(snapshot.a),
      query: edition
        ? { character: props.avatar, uid: props.uid, edition: String(edition) }
        : { character: props.avatar, roster: props.uid, set: String(id) },
    }));
  });

  return { store, account, known, character, sets, plans, incomplete, loading, error, retry, unassigned, assigning, assign };
}

export type CharacterSet = ReturnType<typeof useCharacterSets>['sets']['value'][number];
