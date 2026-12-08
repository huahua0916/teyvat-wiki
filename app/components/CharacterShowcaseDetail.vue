<script setup lang="ts">
import type { Detail, Entry } from '~/types';
import type { CharacterShowcase, PanelStat } from '~/domain/character-showcase';
import type { showcaseScore } from '~/domain/showcase-score';
import { GANYU_ID } from '~/domain/my-characters';
import { variantElement } from '~/utils/traveler-variants';

const props = defineProps<{character: Pick<Entry,'id'|'name'|'element'|'image'|'rarity'>; gear: CharacterShowcase; score: ReturnType<typeof showcaseScore>}>();
const emit = defineEmits<{refresh: []}>();
const { data: book, error, refresh } = useArchiveData<Detail>('characters', () => props.character.id);
const element = computed(() => props.gear.travelerElement || props.character.element);
const talents = computed(() => {
  const detail = book.value;
  if (detail?.id !== props.character.id) return [];
  const sections = detail.variants?.find(v => variantElement(v.name) === element.value)?.sections ?? detail.sections;
  return sections.find(s => s.title === '天赋与技能')?.blocks.slice(0,3) ?? [];
});
const elements: Record<string,PanelStat> = {冰:'cryo',水:'hydro',火:'pyro',雷:'electro',草:'dendro',岩:'geo',风:'anemo'};
const stats = computed(() => {
  const rows: [PanelStat,string][] = [['hp','生命值'],['atk','攻击力'],['def','防御力'],['em','元素精通'],['cr','暴击率'],['cd','暴击伤害'],['er','元素充能效率']];
  const bonus = elements[element.value];
  rows.push(bonus ? [bonus,element.value+'元素伤害'] : ['physical','物理伤害']);
  return rows.map(([key,label],i) => {
    const value = props.gear.panel?.[key];
    const shown = value === undefined ? '—' : i < 4 ? Math.round(value).toLocaleString('zh-CN') : (value*100).toFixed(1)+'%';
    return {key,label,shown};
  });
});
</script>
<template>
  <article class="report" :aria-label="character.name+'的展柜详情'">
    <header class="report-heading">
      <div class="identity">
        <ArchiveImage class="portrait" :class="'rarity-'+character.rarity" :src="character.image" :alt="character.name" eager/>
        <h2>{{ character.name }}</h2><small>Lv.{{ gear.level }} · {{ gear.con }} 命</small>
        <div class="talents" aria-label="天赋等级">
          <div v-for="(label,i) in ['普攻','战技','爆发']" :key="label" class="talent" :aria-label="(talents[i]?.title || label)+' '+(gear.talents?.[i] ?? '未知')">
            <ArchiveImage class="talent-icon" :src="talents[i]?.image || ''" alt="" eager/>
            <span>{{ label }}</span><b>{{ gear.talents?.[i] ?? '—' }}</b>
          </div>
        </div>
        <button v-if="error" class="collection-link" @click="refresh()">重试天赋图标</button>
      </div>
      <section class="panel"><h3>角色面板</h3><dl><div v-for="row in stats" :key="row.key"><dt>{{ row.label }}</dt><dd>{{ row.shown }}</dd></div></dl></section>
    </header>
    <p v-if="!gear.panel" class="refresh-note">这份旧展柜记录缺少面板数值。<button class="collection-link" @click="emit('refresh')">更新 UID 展柜</button></p>
    <CharacterShowcaseScore :report="score"/>
    <CharacterShowcaseGear :character="character" :gear="gear" :scores="score.scores"/>
    <LazyCharacterShowcaseDamage v-if="character.id===GANYU_ID" class="damage-card" :gear="gear"/>
    <section v-else class="pending damage-card"><h3>单人伤害</h3><p>{{ character.name }}的伤害计算待开放</p></section>
    <footer>
      <span>UID {{ gear.uid }}</span>
      <NuxtLink v-if="character.id === GANYU_ID" :to="{path:'/calculator/ganyu', query:{view:'home', uid:gear.uid}}">我的套装 ›</NuxtLink>
    </footer>
  </article>
</template>
<style scoped>
.report {
  --paper:#fcfdf7; --canvas:#f6f6f0; --hairline:#e6eada; --line:#d9e0d1; --ink:#2b3931; --showcase-soft:#5a6b58; --showcase-accent:#405e45;
  --showcase-title:#506342; --showcase-copy:#68785b; --muted:#5d6c60;
  container-type:inline-size; overflow:hidden; max-width:720px; margin-inline:auto; padding-top:6px;
  background:var(--canvas); color:var(--ink);
  font:13px/1.4 "PingFang SC",system-ui,sans-serif; font-variant-numeric:tabular-nums;
}
.report-heading {
  display:grid;grid-template-columns:minmax(0,.85fr) minmax(0,1.15fr);
  border:1px solid var(--line);border-radius:5px;background:var(--paper);
}
.identity {display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;padding:14px 6px;text-align:center}
.portrait {width:min(91px,88%);aspect-ratio:1;object-fit:contain;border-radius:50%;background:var(--archive-art-background,#edf2e8)}
.identity h2 {margin:0;color:#333d38;font:600 23px/1.35 var(--serif);letter-spacing:1px}
.identity small {font:inherit;font-size:11px;line-height:18px;color:var(--showcase-copy)}
.talents {display:grid;grid-template-columns:repeat(3,minmax(0,1fr));width:min(100%,152px);margin-top:3px;padding-top:8px;border-top:1px solid var(--hairline);color:var(--showcase-title)}
.talent {display:grid;grid-template-columns:auto auto;grid-template-rows:36px 19px;justify-content:center;gap:4px 2px;min-width:0}
.talent-icon {grid-area:1/1/2/3;justify-self:center;display:grid;place-items:center;box-sizing:border-box;width:36px;height:36px;padding:4px;object-fit:contain;background:#52766a;border-radius:6px;box-shadow:inset 0 0 0 1px #ffffff1f;color:#fff}
.talent span:not(.talent-icon) {grid-area:2/1;align-self:baseline;font-size:12px;line-height:18px;white-space:nowrap}.talent b {grid-area:2/2;align-self:baseline;font:600 14px/18px "PingFang SC",system-ui,sans-serif}
.panel {padding:10px 9px 8px}
.panel h3,.pending h3 {margin:0;font:600 14px/1.4 "PingFang SC",system-ui,sans-serif;letter-spacing:.03em}
.panel h3 {color:var(--showcase-title);margin:1px 0 7px}
.panel dl {margin:0}
.panel dl>div {display:grid;grid-template-columns:minmax(0,1fr) 7ch;align-items:center;gap:4px;min-height:26px;border-top:1px solid var(--hairline);font:400 12px/18px "PingFang SC",system-ui,sans-serif;font-variant-numeric:tabular-nums}
.panel dt,.panel dd {margin:0;font:inherit;white-space:nowrap}.panel dt{color:var(--showcase-copy)}.panel dd{text-align:right;font-weight:500;color:#5e754e}
.report > .damage-card {margin:0 0 8px;padding:10px 8px;border:1px solid var(--line);border-radius:5px;background:var(--paper)}
.pending p {margin:7px 0 0;color:var(--muted);font-size:12px}
.report footer,.refresh-note {display:flex;align-items:center;justify-content:space-between;gap:6px;padding:9px 8px;border-top:1px solid var(--line);font-size:11px;color:var(--muted)}
.refresh-note {margin:0;flex-wrap:wrap}
.report :deep([data-grade=D]) {color:#666962}
.report :deep([data-grade=C]) {color:#526576}
.report :deep([data-grade=B]) {color:#397055}
.report :deep([data-grade=A]) {color:#365f95}
.report :deep([data-grade=S]) {color:#78548e}
.report :deep([data-grade=SS]) {color:#836211}
.report :deep([data-grade=SSS]) {color:#a45120}
.report :deep([data-grade=ACE]) {color:#a13f50}
.report :deep([data-grade=MAX]) {color:#c63126}
@container(max-width:314px){.identity{padding-inline:2px}.panel{padding-inline:6px}.talent{column-gap:1px}.talent b{font-size:13px}}
</style>
