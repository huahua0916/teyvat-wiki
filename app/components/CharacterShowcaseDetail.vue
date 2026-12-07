<script setup lang="ts">
import type { Detail, Entry } from '~/types';
import type { CharacterShowcase, PanelStat } from '~/domain/character-showcase';
import { GANYU_ID } from '~/domain/my-characters';
import { variantElement } from '~/utils/traveler-variants';

const props = defineProps<{character: Pick<Entry,'id'|'name'|'element'|'image'>; gear: CharacterShowcase}>();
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
        <ArchiveImage class="portrait" :src="character.image" :alt="character.name" eager/>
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
    <CharacterShowcaseGear :character="character" :gear="gear"/>
    <LazyCharacterShowcaseDamage v-if="character.id===GANYU_ID" :gear="gear"/>
    <section v-else class="pending"><h3>单人伤害</h3><p>{{ character.name }}的伤害计算待开放</p></section>
    <footer><span>UID {{ gear.uid }}</span><span>{{ gear.at }}</span></footer>
  </article>
</template>
<style scoped>
.report {
  --paper:#fffef9; --canvas:#f7f7f2; --edge:#dce3d6; --ink:#283d35; --muted:#5d6c60;
  container-type:inline-size; overflow:hidden; border-radius:12px; max-width:720px; margin-inline:auto;
  background:var(--canvas); color:var(--ink); outline:1px solid var(--edge); outline-offset:-1px;
  font:13px/1.4 "PingFang SC",system-ui,sans-serif; font-variant-numeric:tabular-nums;
}
.report-heading {display:grid;grid-template-columns:minmax(0,.85fr) minmax(0,1.15fr);border-bottom:1px solid var(--edge);background:var(--paper)}
.identity {display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;padding:14px 6px;text-align:center}
.portrait {width:min(91px,88%);aspect-ratio:1;object-fit:contain;border-radius:50%;background:#edf2e8}
.identity h2 {margin:0;color:var(--ink);font:600 25px/1.3 "Songti SC","STSong",serif;letter-spacing:.08em}
.identity small {font:inherit;font-size:11px;line-height:18px;color:var(--muted)}
.talents {display:grid;grid-template-columns:repeat(3,minmax(0,1fr));width:min(100%,152px);margin-top:3px;padding-top:8px;border-top:1px solid var(--edge)}
.talent {display:grid;grid-template-columns:auto auto;grid-template-rows:36px 19px;justify-content:center;gap:4px 2px;min-width:0}
.talent-icon {grid-area:1/1/2/3;justify-self:center;display:grid;place-items:center;box-sizing:border-box;width:36px;height:36px;padding:4px;object-fit:contain;background:#52766a;border-radius:6px;box-shadow:inset 0 0 0 1px #ffffff1f;color:#fff}
.talent span:not(.talent-icon) {grid-area:2/1;align-self:baseline;font-size:12px;line-height:18px;color:#444;white-space:nowrap}.talent b {grid-area:2/2;align-self:baseline;font:600 14px/18px "PingFang SC",system-ui,sans-serif;color:#222}
.panel {padding:10px 9px 8px}
.panel h3,.pending h3 {margin:0;font:600 14px/1.4 "PingFang SC",system-ui,sans-serif;letter-spacing:.03em}
.panel h3 {color:#222;margin:1px 0 7px}
.panel dl {margin:0}
.panel dl>div {display:grid;grid-template-columns:minmax(0,1fr) 7ch;align-items:center;gap:4px;min-height:26px;border-top:1px solid var(--edge);font:400 12px/18px "PingFang SC",system-ui,sans-serif;font-variant-numeric:tabular-nums}
.panel dt,.panel dd {margin:0;font:inherit;white-space:nowrap}.panel dt{color:#555}.panel dd{text-align:right;font-weight:500;color:#222}
.pending {margin-top:4px;padding:11px 8px 12px}
.pending p {margin:7px 0 0;padding-bottom:8px;color:var(--muted);font-size:12px}
.report footer,.refresh-note {display:flex;align-items:center;justify-content:space-between;gap:6px;padding:9px 8px;border-top:1px solid var(--edge);font-size:11px;color:var(--muted)}
.refresh-note {margin:0;flex-wrap:wrap}
@media(max-width:650px){.report{max-width:408px}}
@container(max-width:314px){.identity{padding-inline:2px}.panel{padding-inline:6px}.talent{column-gap:1px}.talent b{font-size:13px}}
</style>
