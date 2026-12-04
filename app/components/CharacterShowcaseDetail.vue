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
            <span>{{ label }}<b>{{ gear.talents?.[i] ?? '—' }}</b></span>
          </div>
        </div>
        <button v-if="error" class="collection-link" @click="refresh()">重试天赋图标</button>
      </div>
      <section class="panel"><h3>角色面板</h3><dl><div v-for="row in stats" :key="row.key"><dt>{{ row.label }}</dt><dd>{{ row.shown }}</dd></div></dl></section>
    </header>
    <p v-if="!gear.panel" class="refresh-note">这份旧展柜记录缺少面板数值。<button class="collection-link" @click="emit('refresh')">更新 UID 展柜</button></p>
    <CharacterShowcaseGear :character="character" :gear="gear"/>
    <LazyCharacterShowcaseDamage v-if="character.id===GANYU_ID" :gear="gear"/>
    <section v-else class="pending"><h3>单人伤害</h3><span>{{ character.name }}的伤害计算待开放</span></section>
    <footer><span>UID {{ gear.uid }}</span><span>{{ gear.at }}</span></footer>
  </article>
</template>
<style scoped>
.report{overflow:hidden;border:1px solid #d2decf;border-radius:12px;max-width:720px;margin-inline:auto;background:#fffef9;color:#222;font:13px/1.45 "PingFang SC",system-ui,sans-serif}
.report-heading{display:grid;grid-template-columns:minmax(0,.85fr) minmax(0,1.15fr);border-bottom:1px solid #d2decf}
.identity{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;padding:10px 4px;background:#edf2e9;border-right:1px solid #d2decf;text-align:center}
.portrait{width:min(91px,88%);aspect-ratio:1;object-fit:contain;border-radius:50%;background:#e1e9dc}
.identity h2{margin:3px 0 0;font-size:22px;line-height:1.2;letter-spacing:1px}.identity small{color:#57675b}
.talents{box-sizing:border-box;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:1px;width:min(100%,152px);margin-top:6px;padding-top:8px;border-top:1px solid #d2decf}
.talent{display:flex;flex-direction:column;align-items:center;gap:4px;min-width:0}.talent-icon{display:grid;place-items:center;box-sizing:border-box;width:36px;height:36px;min-width:36px;padding:4px;object-fit:contain;background:#52766a;border-radius:6px;box-shadow:inset 0 0 0 1px #ffffff1f;color:#fff}
.talent span:last-child{font-size:12px;white-space:nowrap;color:#444}.talent b{margin-left:1px;font-size:13px;color:#222}.panel{padding:10px 8px 8px}.report h3{margin:0;font:600 13px/1.5 "PingFang SC",system-ui,sans-serif}
.panel dl{margin:6px 0 0}.panel dl>div{display:grid;grid-template-columns:minmax(0,1fr) 7ch;align-items:center;gap:2px;min-height:26px;border-top:1px solid #dae2d3;font:400 12px/18px "PingFang SC",system-ui,sans-serif;font-variant-numeric:tabular-nums}
.panel dt,.panel dd{margin:0;white-space:nowrap}.panel dt{color:#555}.panel dd{text-align:right;font-weight:500}
.pending,.report footer,.refresh-note{display:flex;align-items:center;justify-content:space-between;gap:6px;padding:9px 8px;border-top:1px solid #d2decf}.pending span,.report footer,.refresh-note{font-size:11px;color:#637364}.refresh-note{margin:0;flex-wrap:wrap}
@media(max-width:360px){.identity{padding-inline:2px}.panel{padding-inline:5px}}
</style>
