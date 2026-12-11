<script setup lang="ts">
import { characterShowcases } from '~/domain/my-characters';
import type { LocationQuery } from 'vue-router';
import { loadoutLibrary } from '~/calculator/ganyu/loadout-store.js';
import { showcaseLoadout, showcaseSetId } from '~/calculator/ganyu/showcase-build.js';
import type { mountLoadoutWorkspace } from '~/calculator/ganyu/workspace.js';
import type { Artifact } from '~/calculator/engine';
import '~/calculator/ganyu/calculator.css';
import '~/calculator/ganyu/workspace.css';

useHead({ title: '甘雨 · 单人伤害计算器 · 月海亭' });
const directory = useArchiveReturn('calculator');
const imageUrl = usePublicImageUrl();
const apiUrl = useRuntimeConfig().app.baseURL.replace(/\/$/, '') + '/api/showcase';
const route = useRoute();
const router = useRouter();
const account = useAccount();
const characters = useMyCharacters();
const ganyu = computed(() => characters.items.value.find(c => c.id === '10000037'));
const importedSet = computed(() => {
  const character = ganyu.value;
  if (!character) return null;
  const gear = route.query.uid ? characterShowcases(character).find(s => s.uid === route.query.uid) : character.showcase;
  return showcaseLoadout(toRaw(gear));
});
const owner = computed(() => account.ready.value ? account.user.value?.id || 'guest' : '');
const root = ref<HTMLElement>();
const screen = ref('');
const loadError = ref('');
const artifacts = shallowRef<Artifact[]>([]);
const editing = computed(() => ['new', 'library-new', 'edit', 'copy', 'trial-edit'].includes(screen.value));
const showPlans = ref(Boolean(route.query.plan));
let workspace: ReturnType<typeof mountLoadoutWorkspace> | undefined;
let generation = 0;

function destination(query: LocationQuery) {
  return {
    page: typeof query.view === 'string' ? query.view : 'new',
    session: typeof query.session === 'string' ? query.session : undefined,
    id: typeof query.set === 'string' ? Number(query.set) : undefined,
  };
}
function defaultParent(page: string) {
  return ['home', 'library-new', 'inspect', 'edit', 'copy'].includes(page) ? 'home' : 'directory';
}
function editorParent() {
  const from = route.query.from;
  return from === 'home' || from === 'directory' ? from : defaultParent(destination(route.query).page);
}
function displayRoute() {
  const { page, id, session } = destination(route.query);
  workspace?.show(page, id, session);
}
function loadArtifacts(pieces: Artifact[]) {
  workspace?.applyArtifacts(pieces);
}
function navigate(page: string, id?: number, replace = false, session?: string) {
  if (page === 'directory' || page === 'characters') {
    const path = page === 'directory' ? directory.value : '/my-characters';
    void (replace ? router.replace(path) : router.push(path));
    return;
  }
  const parent = editorParent();
  const carryParent = ['edit', 'copy', 'inspect'].includes(page) || page.startsWith('trial-');
  const from = carryParent && parent !== defaultParent(page) ? parent : undefined;
  const target = { path: route.path, query: { uid: route.query.uid, view: page, set: id?.toString(), session, from } };
  void (replace ? router.replace(target) : router.push(target));
}
function backFromCalculator() {
  const { page, session } = destination(route.query);
  const parents: Record<string, string> = {
    home: 'characters', compare: 'directory', rank: 'directory', 'rank-result': 'rank',
    'trial-ranking': 'trial-rank', 'trial-rank': 'trial-edit', 'trial-compare': 'trial-edit',
  };
  const parent = parents[page] || editorParent();
  navigate(parent, undefined, true, parent.startsWith('trial-') ? session : undefined);
}
async function initialize() {
  const ticket = ++generation;
  workspace?.destroy();
  workspace = undefined;
  screen.value = '';
  loadError.value = '';
  if (!owner.value || !root.value) return;
  const scope = owner.value;
  try {
    const {page, id} = destination(route.query);
    // Resolve the imported base before restoring a comparison or ranking after refresh.
    const needsShowcase = id === showcaseSetId || ['compare','rank','rank-result'].includes(page);
    const [{ mountLoadoutWorkspace }, records] = await Promise.all([
      import('~/calculator/ganyu/workspace.js'),
      loadoutLibrary(scope),
      needsShowcase && !characters.ready.value ? characters.load() : undefined,
    ]);
    if (ticket !== generation) return;
    // Keep the editor open when the collection bridge consumes its import parameters.
    if (route.query.plan && !route.query.view) {
      await router.replace({ path: route.path, query: { ...route.query, view: 'new' }, hash: route.hash });
      if (ticket !== generation) return;
    }
    workspace = mountLoadoutWorkspace(root.value, {
      owner: scope, records, showcase:importedSet.value, apiUrl, navigate, editorParent, imageUrl: src => imageUrl(src, 'webp'),
      onArtifacts: pieces => { artifacts.value = pieces; },
      onScreen: page => { screen.value = page; },
    });
    displayRoute();
  } catch (error) {
    if (ticket === generation) loadError.value = error instanceof Error ? error.message : '未能读取本机套装。';
  }
}
watch(importedSet, record => workspace?.updateShowcase(record));
watch([owner, root], initialize, { flush: 'post' });
watch(() => [route.query.view, route.query.set, route.query.plan, route.query.session], displayRoute, { flush: 'post' });
onBeforeRouteUpdate((to, from) => {
  const next = destination(to.query), current = destination(from.query);
  if (current.page !== next.page || current.id !== next.id || current.session !== next.session) return workspace?.canLeave(next.page, next.session);
});
onBeforeRouteLeave(() => workspace?.canLeave());
onBeforeUnmount(() => { generation++; workspace?.destroy(); });
</script>

<template>
  <div class="has-quick-nav tool-page">
    <DetailQuickNav section="tools" hide-tool-links :mobile-back="backFromCalculator" :title="screen === 'home' ? '甘雨 · 我的套装' : '甘雨 · 单人伤害计算'" />
    <CalculatorModeNav v-if="screen === 'compare' || screen === 'rank'" :active="screen" />
    <div id="ganyu-set-library" ref="root">
      <p v-if="loadError" role="alert">{{ loadError }} <button type="button" @click="initialize">重试</button></p>
      <p v-else-if="!screen" data-page-pending role="status">正在读取套装…</p>
      <article v-show="screen" class="s-phone" aria-label="甘雨的套装与伤害计算">
        <p class="s-error" data-save-error role="alert" hidden></p>
        <div data-view></div>
        <div data-editor hidden>
          <header class="s-editor-tools">
            <button type="button" class="s-link" data-cmd="leave">‹ 返回</button>
            <strong data-read-title hidden></strong>
            <div class="s-read-actions" data-read-actions hidden role="group" aria-label="当前套装操作">
              <button type="button" class="s-secondary" data-cmd="edit">编辑</button>
              <button type="button" class="s-secondary" data-cmd="copy">复制</button>
            </div>
            <button type="button" class="s-link" data-cmd="load">载入套装</button>
            <button type="button" class="s-pill" data-cmd="open-save">保存套装</button>
          </header>
          <p class="s-note s-save-status" data-saved role="status" hidden></p>
          <p class="s-error" data-error role="alert" hidden></p>
          <div id="ganyu-calculator"><article class="df-phone" aria-label="甘雨配装与伤害"><div class="df-body"></div></article></div>
        </div>
        <dialog class="s-sheet" data-save-sheet aria-labelledby="save-set-title">
          <form @submit.prevent>
            <h3 id="save-set-title">保存套装</h3>
            <label class="s-name">套装名称<input maxlength="24" autocomplete="off" data-name></label>
            <p class="s-error" data-name-error role="alert" hidden></p>
            <footer><button type="button" class="s-secondary" data-cmd="close-sheet">取消</button><button type="submit" class="s-pill" data-cmd="save">确认保存</button></footer>
          </form>
        </dialog>
        <dialog class="s-sheet" data-load-sheet aria-labelledby="load-set-title">
          <h3 id="load-set-title">载入我的套装</h3>
          <div data-load-list></div>
          <footer><button type="button" class="s-secondary" data-cmd="close-sheet">返回</button></footer>
        </dialog>
        <dialog class="s-confirm" aria-labelledby="discard-title">
          <h3 id="discard-title">放弃未保存的修改？</h3>
          <div>
            <button type="button" class="s-secondary" data-cmd="stay" autofocus>继续编辑</button>
            <button type="button" class="s-pill" data-cmd="discard">放弃修改</button>
          </div>
        </dialog>
      </article>
      <NuxtLink v-if="screen === 'home' && ganyu" class="collection-button" to="/my-characters?character=10000037">甘雨的圣遗物方案</NuxtLink>
      <details v-if="editing" class="collection-plans" :open="showPlans">
        <summary>我的角色 · 五件圣遗物方案</summary>
        <LazyCharacterPlanBridge preserve-grade :artifacts="artifacts" :ready="editing" @apply="loadArtifacts" />
      </details>
    </div>
  </div>
</template>

<style scoped>
.collection-plans { margin: 12px 2px; padding: 9px 12px; border: 1px solid var(--s-line); border-radius: 8px; background: var(--s-paper); }
.collection-plans summary { font-size: 13px; color: var(--s-green); }
.collection-plans[open] summary { margin-bottom: 10px; }
</style>
