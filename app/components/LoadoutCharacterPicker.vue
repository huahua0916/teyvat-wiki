<script setup lang="ts">
import { loadoutCharacters } from '~/calculator/loadout';
import { loadoutSetsLink } from '~/utils/character-tools';

const props = defineProps<{ uid: string; owned: ReadonlySet<string> }>();
const emit = defineEmits<{ close: [] }>();
const dialog = useModalDialog();
const router = useRouter();
const grid = ref<HTMLElement>();
const search = ref('');
const element = ref('');
const elements = ['火', '水', '风', '雷', '草', '冰', '岩'];
const matches = computed(() => {
  const terms = search.value.trim().toLowerCase().split(/\s+/);
  return loadoutCharacters.filter(c => {
    if (element.value && c.element !== element.value) return false;
    const words = [c.name, c.element + '元素', c.weaponType, ...c.tags, c.variantElement ? '旅行者' : ''].join(' ').toLowerCase();
    return terms.every(term => words.includes(term));
  });
});
watch(matches, () => { if (grid.value) grid.value.scrollTop = 0; });
function chooseFirst() {
  const actor = matches.value[0];
  if (actor) void router.push(loadoutSetsLink(props.uid, actor.key));
}
</script>

<template>
  <dialog ref="dialog" class="picker" aria-labelledby="add-title" @cancel.prevent="emit('close')" @click.self="emit('close')">
    <div class="content">
      <header>
        <h2 id="add-title">添加角色</h2>
        <button type="button" aria-label="关闭添加角色" @click="emit('close')">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>
        </button>
      </header>
      <form class="lookup" role="search" @submit.prevent="chooseFirst">
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 5 5"/></svg>
        <input v-model="search" type="text" maxlength="32" placeholder="搜索角色名或武器类型" aria-label="搜索角色名或武器类型"
          autocomplete="off" enterkeyhint="search" />
        <button v-if="search" type="button" aria-label="清空搜索" @click="search=''">×</button>
      </form>
      <div class="elements" role="group" aria-label="元素筛选">
        <button v-for="e in elements" :key="e" type="button" :data-el="e" :aria-label="e+'元素'"
          :aria-pressed="element === e" @click="element = element === e ? '' : e">
          <i aria-hidden="true"/>{{ e }}
        </button>
      </div>
      <div class="summary">
        <h3 aria-live="polite">{{ search.trim() ? '搜索结果' : element ? element+'元素' : '全部角色' }} <small>{{ matches.length }} 位</small></h3>
        <small v-if="owned.size">✓ 已有配装</small>
      </div>
      <div ref="grid" class="options" role="group" aria-label="选择角色">
        <LoadoutCharacterCard v-for="actor in matches" :key="actor.key" :uid="uid" :actor="actor" :known="owned.has(actor.key)" />
        <div v-if="!matches.length" class="empty" role="status">
          没有匹配的角色 <button type="button" @click="element='';search=''">清除筛选</button>
        </div>
      </div>
    </div>
  </dialog>
</template>

<style scoped>
.picker{box-sizing:border-box;width:min(444px,calc(100vw - 24px));padding:0;border:1px solid var(--line);border-radius:15px;color:var(--ink);background:#fafbf5;overflow:hidden;font:inherit}
.picker::backdrop{background:#203b3159;backdrop-filter:blur(2px)}
.content{display:flex;flex-direction:column;max-height:calc(100dvh - 32px);padding:4px 14px 14px;container-type:inline-size}
header,.summary{display:flex;align-items:center;justify-content:space-between;flex:none}
h2,h3{margin:0;color:var(--ink);font-weight:600;font-size:16px}
h3{font-size:13px}
small{font-weight:400;color:var(--hint);font-size:12px}
button{display:inline-flex;align-items:center;justify-content:center;padding:0;border:0;background:none;cursor:pointer;font:inherit;min-height:44px;color:var(--green)}
header button{width:44px;margin-right:-10px}
svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round}
.lookup,.elements{flex:none}
.summary{border-top:1px solid var(--line);min-height:40px}
.options{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));grid-auto-rows:max-content;gap:8px;align-content:start;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:#afc2b3 transparent;height:326px;min-height:0;padding:2px}
.empty{grid-column:1/-1;text-align:center;padding-block:18px;color:var(--hint)}
.empty button{padding:0 8px}
.lookup{background:var(--detail-card-bg);border:1px solid var(--line);border-radius:10px}
.lookup{display:flex;align-items:center;height:44px;padding-left:12px;gap:9px;color:var(--hint)}
.lookup:focus-within{border-color:var(--green)}
.lookup input{color:var(--ink);background:transparent;padding:0;min-width:0;flex:1;height:100%;font:inherit;font-size:14px;border:0;outline:0}
.lookup button{width:44px}
.elements{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));padding:10px 0 3px}
.elements button{border-radius:9px;flex-direction:column;gap:3px;height:61px;font-size:12px;color:var(--hint)}
.elements i{width:31px;height:31px;background:var(--tone);mask:var(--symbol) center/contain no-repeat;-webkit-mask:var(--symbol) center/contain no-repeat}
.elements [aria-pressed=true]{color:var(--ink);font-weight:600;background:color-mix(in srgb,var(--tone) 12%,var(--detail-card-bg));box-shadow:inset 0 -2px var(--tone)}
/* Original UI_Icon_Element alpha masks, © HoYoverse. */
[data-el=火]{--tone:#cc613e;--symbol:url('~/assets/elements/UI_Icon_Element_Fire.png')}
[data-el=水]{--tone:#408dc7;--symbol:url('~/assets/elements/UI_Icon_Element_Water.png')}
[data-el=风]{--tone:#2c9e8b;--symbol:url('~/assets/elements/UI_Icon_Element_Wind.png')}
[data-el=雷]{--tone:#906ac6;--symbol:url('~/assets/elements/UI_Icon_Element_Electric.png')}
[data-el=草]{--tone:#7e9f39;--symbol:url('~/assets/elements/UI_Icon_Element_Grass.png')}
[data-el=冰]{--tone:#51a3bc;--symbol:url('~/assets/elements/UI_Icon_Element_Ice.png')}
[data-el=岩]{--tone:#bd8a34;--symbol:url('~/assets/elements/UI_Icon_Element_Rock.png')}
@media(pointer:coarse){.lookup input{font-size:16px}}
@container(max-width:310px){.elements i{width:28px;height:28px}.options{gap:6px}}
@media(max-height:440px){.elements{padding:2px}.elements button{height:44px;flex-direction:row}.elements i{width:18px;height:18px}.summary{min-height:32px}}
</style>
