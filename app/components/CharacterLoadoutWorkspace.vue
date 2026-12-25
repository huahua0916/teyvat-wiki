<script setup lang="ts">
import { useLoadoutNavigation } from '~/composables/useLoadoutNavigation';
import { useLoadoutRoster } from '~/composables/useLoadoutRoster';
import { characterShowcases, planArtifacts, type CharacterPlan } from '~/domain/my-characters';
import { loadoutProfile } from '~/calculator/loadout';
import { loadoutQuery, loadoutsPath } from '~/utils/character-tools';
import { onBeforeRouteLeave, onBeforeRouteUpdate, type LocationQuery } from 'vue-router';
import { loadoutLibrary } from '~/calculator/ganyu/loadout-store.js';
import { showcaseLoadout, showcaseSetId } from '~/calculator/ganyu/showcase-build.js';
import type { mountLoadoutWorkspace } from '~/calculator/ganyu/workspace.js';
import '~/calculator/ganyu/calculator.css';
import '~/calculator/ganyu/workspace.css';

const props = defineProps<{ avatar: string; uid: string }>();
// The parent keys the workspace by avatar, so each character gets a fresh editor and library.
const profile = loadoutProfile(props.avatar);
const { character } = profile;
const imageUrl = usePublicImageUrl();
const route = useRoute();
const router = useRouter();
const account = useAccount();
const { store: characters, groups, versions } = useLoadoutRoster(() => props.uid, character.key);
const selectedCharacter = computed(() => characters.items.value.find(c => c.id === character.id));
const importedSet = computed(() => {
  if (route.query.edition)
    return versions.value.find(set => set.edition === Number(route.query.edition)) ?? null;
  const gear = selectedCharacter.value && characterShowcases(selectedCharacter.value)
    .find(s => s.uid === props.uid);
  return showcaseLoadout(toRaw(gear), profile);
});
const owner = computed(() => account.ready.value ? account.user.value?.id || 'guest' : '');
const root = ref<HTMLElement>();
const screen = ref('');
const loadError = ref('');
const planMessage = ref('');
const { backToLoadouts } = useLoadoutNavigation();
const editing = computed(() => ['new', 'edit', 'copy'].includes(screen.value));
let workspace: ReturnType<typeof mountLoadoutWorkspace> | undefined;
let generation = 0;

function destination(query: LocationQuery) {
  const id = query.set ? Number(query.set) : query.uid ? showcaseSetId : undefined;
  const page = !id ? 'new' : query.action === 'preview' ? 'inspect' : query.action === 'copy' ? 'copy' : 'edit';
  return { page, id };
}
function displayRoute() {
  if (route.path !== loadoutsPath || route.query.character !== props.avatar) return;
  const { page, id } = destination(route.query);
  workspace?.show(page, id);
}

// Previous account and browser plans contain just the five artifacts.
function applyPlan(plan: CharacterPlan) {
  if (!workspace || !editing.value) return;
  try {
    workspace.applyArtifacts(planArtifacts(plan, true));
    planMessage.value = '已载入「' + plan.name + '」的圣遗物。保存套装后可保留完整配装。';
  } catch (error) {
    planMessage.value = (error as Error).message;
  }
}
function navigate(page: string, id?: number) {
  // Keep the set list directly behind the editor as the active set changes.
  const query = loadoutQuery({
    character: props.avatar,
    set: id && id > 0 ? String(id) : undefined,
    uid: id === showcaseSetId ? props.uid : undefined,
    edition: id === showcaseSetId ? route.query.edition : undefined,
    roster: props.uid,
    action: page === 'copy' ? 'copy' : page === 'inspect' ? 'preview' : page === 'new' ? 'new' : undefined,
  });
  void router.replace({ path: loadoutsPath, query });
}
async function initialize() {
  const ticket = ++generation;
  workspace?.destroy();
  workspace = undefined;
  screen.value = '';
  loadError.value = '';
  planMessage.value = '';
  if (!owner.value || !root.value) return;
  const scope = owner.value;
  try {
    const [{ mountLoadoutWorkspace }, records] = await Promise.all([
      import('~/calculator/ganyu/workspace.js'),
      loadoutLibrary(scope, [], profile.avatarKey, props.uid),
      !characters.ready.value ? characters.load() : undefined,
    ]);
    if (ticket !== generation) return;
    if (!groups.value.has(props.uid)) {
      loadError.value = characters.error.value || '当前账号尚未导入这个 UID，请先在「我的角色」导入。';
      return;
    }
    workspace = mountLoadoutWorkspace(root.value, {
      profile,
      owner: scope, uid: props.uid, records, showcase: importedSet.value, navigate, imageUrl: src => imageUrl(src, 'webp'),
      onScreen: page => {
        screen.value = page;
        planMessage.value = '';
      },
    });
    displayRoute();
    if (typeof route.query.plan === 'string') {
      const plan = selectedCharacter.value?.plans.find(p => p.id === route.query.plan);
      if (route.query.owner !== scope) planMessage.value = '当前账号与方案所属账号不一致。';
      else if (!plan) planMessage.value = '未找到这套圣遗物方案。';
      else applyPlan(plan);
      const {plan: _, owner: __, ...query} = route.query;
      void router.replace({path:route.path,query: { ...query, action: 'new' }});
    }
  } catch (error) {
    if (ticket === generation) loadError.value = error instanceof Error ? error.message : '未能读取本机套装。';
  }
}
watch(importedSet, record => workspace?.updateShowcase(record));
watch([owner, root], initialize, { flush: 'post' });
watch(() => [route.query.set, route.query.action, route.query.uid, route.query.edition], displayRoute, { flush: 'post' });
onBeforeRouteUpdate((to, from) => {
  if (!to.query.character || (to.query.uid || to.query.roster) !== props.uid) return confirmExit();
  if (to.query.character !== from.query.character || to.query.plan && to.query.plan !== from.query.plan) return workspace?.canLeave();
  const next = destination(to.query), current = destination(from.query);
  if (current.page !== next.page || current.id !== next.id || to.query.edition !== from.query.edition)
    return workspace?.canLeave(next.page);
});
function confirmExit() {
  return workspace?.canLeave();
}
onBeforeRouteLeave(confirmExit);
onBeforeUnmount(() => { generation++; workspace?.destroy(); });
</script>

<template>
  <div class="has-quick-nav tool-page">
    <DetailQuickNav section="tools" title="角色配装" title-to-top :back-action="backToLoadouts" />
    <div id="ganyu-set-library" ref="root">
      <p v-if="loadError" role="alert">{{ loadError }} <button type="button" @click="initialize">重试</button></p>
      <p v-else-if="!screen" data-page-pending role="status">正在读取套装…</p>
      <article v-show="screen" class="s-phone s-flat s-loadout" :aria-label="character.name + '的套装'">
        <p class="s-error" data-save-error role="alert" hidden></p>
        <div data-editor hidden>
          <header class="s-editor-tools">
            <button type="button" class="s-link" @click="backToLoadouts">‹ 我的套装</button>
            <strong data-read-title hidden></strong>
            <div class="s-read-actions" data-read-actions hidden role="group" aria-label="当前套装操作">
              <button type="button" class="s-secondary" data-cmd="edit">编辑</button>
              <button type="button" class="s-secondary" data-cmd="copy">复制</button>
            </div>
            <button type="button" class="s-pill" data-cmd="open-save">保存</button>
          </header>
          <p class="s-note s-save-status" data-saved role="status" hidden></p>
          <p v-if="planMessage" class="s-note" role="status">{{ planMessage }}</p>
          <p class="s-error" data-error role="alert" hidden></p>
          <div id="ganyu-calculator"><article class="df-phone" :aria-label="character.name + '配装'"><div class="df-body"></div></article></div>
        </div>
        <dialog class="s-sheet" data-save-sheet aria-labelledby="save-set-title">
          <form @submit.prevent>
            <h3 id="save-set-title">保存到 UID {{ uid }}</h3>
            <label class="s-name">套装名称<input maxlength="24" autocomplete="off" data-name></label>
            <p class="s-error" data-name-error role="alert" hidden></p>
            <footer><button type="button" class="s-secondary" data-cmd="close-sheet">取消</button><button type="submit" class="s-pill" data-cmd="save">确认保存</button></footer>
          </form>
        </dialog>
        <dialog class="s-confirm" aria-labelledby="discard-title">
          <h3 id="discard-title">放弃未保存的修改？</h3>
          <div>
            <button type="button" class="s-secondary" data-cmd="stay" autofocus>继续编辑</button>
            <button type="button" class="s-pill" data-cmd="discard">放弃修改</button>
          </div>
        </dialog>
      </article>
    </div>
  </div>
</template>
