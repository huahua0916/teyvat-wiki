<script setup lang="ts">
import type { Detail, Entry } from '~/types';
import { showcaseWeapons, type CharacterShowcase } from '~/domain/character-showcase';
import { artifactCatalog, slots } from '~/domain/my-artifacts';
import { statLabels, type Stat } from '~/domain/artifact-stats';
import attackTable from '~/data/showcase-weapon-attack.json';
import { affixWeight, grade, showcaseProfile } from '~/domain/showcase-score';
import '~/assets/artifact-grid.css';

const props = defineProps<{ gear: CharacterShowcase; character: Pick<Entry,'name'>; scores: (number | null)[] }>();
const weapon = computed(() => showcaseWeapons.get(props.gear.weaponId)!);
const { data: detail, error, refresh } = useArchiveData<Detail>('weapons', () => String(props.gear.weaponId));
const weaponBook = computed(() => detail.value?.id === String(props.gear.weaponId) ? detail.value : undefined);
const labels: Record<Stat,string> = {
  hp:'小生命', hpPct:'大生命', atk:'小攻击', atkPct:'大攻击', def:'小防御', defPct:'大防御',
  cr:'暴击率', cd:'暴击伤害', em:'元素精通', er:'充能效率', healing:'治疗加成',
  physical:'物伤加成', cryo:'冰伤加成', pyro:'火伤加成', hydro:'水伤加成', dendro:'草伤加成',
  electro:'雷伤加成', anemo:'风伤加成', geo:'岩伤加成',
};
const short: Partial<Record<Stat,string>> = {hp:'生命',hpPct:'生命',atk:'攻击',atkPct:'攻击',def:'防御',defPct:'防御',cr:'暴击',cd:'暴伤',em:'精通',er:'充能',physical:'物伤'};
const sets = new Map(artifactCatalog.map(s => [s.id, s]));
const format = new Intl.NumberFormat('zh-CN', {maximumFractionDigits:1});
const percent = new Intl.NumberFormat('zh-CN', {minimumFractionDigits:1,maximumFractionDigits:1});
const { byId,curves }: {byId:Record<string,number>;curves:Partial<Record<string,number>>[]} = attackTable;
function attackValue(value:number) {
  const gear = props.gear;
  const index = byId[gear.weaponId];
  const attack = index === undefined ? undefined : curves[index]?.[gear.weaponLevel + '/' + gear.weaponAscension];
  return attack !== undefined && Number.isInteger(value) && Math.abs(attack - value) <= 0.5 ? attack : value;
}
function amount(stat: Stat, value: number) {
  return '+' + (statLabels[stat].includes('%') ? percent.format(value)+'%' : format.format(value));
}
const stats = computed(() => {
  if (props.gear.weaponStats?.length) return props.gear.weaponStats.map(({stat,value}) => ({
    label:short[stat] || labels[stat], value:amount(stat,stat === 'atk' ? attackValue(value) : value),
  }));
  const level = 'Lv.' + props.gear.weaponLevel + ' · 突破 ' + props.gear.weaponAscension + ' 阶';
  const aliases: Record<string,string> = {'基础攻击力':'攻击','攻击力':'攻击','暴击伤害':'暴伤','暴击率':'暴击','元素充能效率':'充能','元素精通':'精通','生命值':'生命','防御力':'防御','物理伤害加成':'物伤'};
  return weaponBook.value?.stats.find(row => row.label === level)?.values.map(row => ({
    label:aliases[row.label] || row.label, value:row.label === '基础攻击力' ? amount('atk',attackValue(Number(row.value))) : '+'+row.value,
  })) ?? [];
});
const weaponLine = ref<HTMLElement>();
onMounted(() => {
  const line = weaponLine.value;
  if (!line?.parentElement) return;
  const parent = line.parentElement;
  const fit = new ResizeObserver(() => {
    const css = getComputedStyle(parent);
    const space = parent.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight);
    line.style.transform = 'scaleX(' + Math.min(1, space / (line.offsetWidth || 1)) + ')';
  });
  fit.observe(parent);
  fit.observe(line);
  onBeforeUnmount(() => fit.disconnect());
});
const passive = computed(() => {
  const blocks = weaponBook.value?.sections.find(s => s.title === '武器效果')?.blocks ?? [];
  return blocks.find(b => b.title.startsWith('精炼 ' + props.gear.refine + ' 阶'))?.description ?? blocks[0]?.description;
});
const passiveParts = computed(() => passive.value?.split(/(\d+(?:\.\d+)?%)/) ?? []);
const ratings = computed(() => props.scores.map(score => score === null ? null : {points:score.toFixed(1), tier:grade(score)}));
const profile = computed(() => showcaseProfile(props.character.name));
const toneLabels = { key:'重点', secondary:'次要', neutral:'其余' } as const;
function tone(stat: Stat) {
  const weight = affixWeight(profile.value, stat);
  return weight >= 80 ? 'key' : weight > 0 ? 'secondary' : 'neutral';
}
</script>
<template>
  <section class="equipment" aria-label="装备一览">
    <div class="equipment-grid artifact-grid">
      <article class="gear blade" :aria-label="'武器 '+weapon.name">
        <header class="gear-head">
          <h3>{{ weapon.name }}</h3>
          <small class="weapon-level"><span>精{{ gear.refine }}</span><span>Lv.{{ gear.weaponLevel }}</span></small>
          <ArchiveImage :src="weapon.image" alt=""/>
        </header>
        <div class="attributes weapon-stats">
          <div ref="weaponLine" class="weapon-line"><span v-for="(row,index) in stats" :key="index">{{ row.label }} <b>{{ row.value }}</b></span>
          <span v-if="!stats.length">攻击 —</span></div>
        </div>
        <div class="passive"><button v-if="error" @click="refresh()">重试武器资料</button><p v-else-if="passive"><template v-for="(part,i) in passiveParts" :key="i"><b v-if="i % 2">{{ part }}</b><template v-else>{{ part }}</template></template></p><p v-else>{{ weaponBook ? '无武器被动' : '读取武器效果…' }}</p></div>
      </article>
      <article v-for="(piece,slot) in gear.artifacts" :key="slot" class="gear" :aria-label="slots[slot]">
        <template v-if="piece">
          <header class="gear-head">
            <h3><span class="artifact-card-name">{{ sets.get(piece.set)?.pieces[slot]?.name || slots[slot] }}</span></h3>
            <span v-if="ratings[slot]" class="piece-score" :data-grade="ratings[slot]?.tier">{{ ratings[slot]?.points }}分 · {{ ratings[slot]?.tier }}</span>
            <small class="enhance">+{{ piece.level }}</small>
            <ArchiveImage :src="sets.get(piece.set)?.pieces[slot]?.image || ''" alt=""/>
          </header>
          <div class="attributes"><span>{{ labels[piece.main.stat] }}</span><b>{{ amount(piece.main.stat,piece.main.value) }}</b></div>
          <div v-for="row in piece.subs" :key="row.stat" class="affix" role="group" :aria-label="toneLabels[tone(row.stat)]+'副词条，'+labels[row.stat]+amount(row.stat,row.value)+(row.upgrades ? '，强化'+row.upgrades+'次' : '')">
            <span class="affix-label" :class="tone(row.stat)"><span class="long">{{ labels[row.stat] }}</span><span class="short">{{ short[row.stat] || labels[row.stat] }}</span></span>
            <span class="ticks" aria-hidden="true"><i v-for="n in (row.upgrades || 0)" :key="n"/></span><span class="value">{{ amount(row.stat,row.value) }}</span>
          </div>
        </template>
        <template v-else><header class="gear-head"><h3>{{ slots[slot] }}</h3></header><span class="empty">未装配</span></template>
      </article>
    </div>
  </section>
</template>
<style scoped>
.equipment {
  padding:6px 0;
  background:var(--canvas);font:13px/1.4 "PingFang SC","Microsoft YaHei",system-ui,sans-serif;font-variant-numeric:tabular-nums;
}
.gear {
  container-type:inline-size;min-width:0;display:grid;grid-template-columns:minmax(0,1fr);
  grid-template-rows:var(--artifact-header) var(--artifact-main) repeat(4,minmax(0,1fr));
  border:1px solid var(--line);border-radius:5px;background:var(--paper);overflow:hidden;color:var(--ink);
}
.gear-head {--piece-size:min(42px, var(--artifact-header) - 9px);position:relative;isolation:isolate;display:flex;flex-direction:column;justify-content:space-evenly;gap:2px;min-width:0;padding:1px 0 1px 5px;background:#ebf0e5;color:#333}
.gear-head h3 {position:relative;top:1px;z-index:1;max-width:calc(100% - var(--piece-size) - 1px);margin:0;font:650 11px/1.16 "PingFang SC","Microsoft YaHei",system-ui,sans-serif;word-break:break-all;text-wrap:balance}
.weapon-level,.piece-score {align-self:flex-start;white-space:nowrap;font-size:11px;line-height:1.2}
.weapon-level {display:flex;align-items:baseline;gap:6px;font-weight:600}
.gear-head :deep(img) {position:absolute;right:0;top:0;object-fit:contain}
.attributes {position:relative;display:flex;align-items:center;justify-content:space-between;gap:2px;white-space:nowrap;border-top:1px solid var(--hairline);padding:0 5px;font-size:11px;font-weight:600;color:var(--showcase-title)}
.attributes::after {content:"";position:absolute;inset-inline:5px;bottom:0;height:1px;background:var(--hairline)}
.attributes b {font:650 12px/1.1 -apple-system,system-ui,sans-serif;color:var(--ink)}
.affix {display:grid;grid-template-columns:max-content minmax(0,1fr) max-content;column-gap:1px;padding:0 5px;align-items:center;white-space:nowrap;font-size:11px;line-height:1;color:#222}
.short {display:none}
.affix-label {position:relative;padding-inline-start:7px;color:#222;font-weight:400}
.affix-label.key {--marker:#436b56;font-weight:700}
.affix-label.secondary {--marker:#b0bfaa;font-weight:500}
.affix-label:is(.key,.secondary)::before {
  content:"";position:absolute;inset-inline-start:0;top:50%;transform:translateY(-50%);width:2px;height:10px;border-radius:1px;background:var(--marker);
}
.ticks {display:inline-flex;gap:.5px;align-items:center;justify-self:center}
.ticks i {width:3px;height:3px;border-top:1.3px solid currentColor;border-right:1.3px solid currentColor;transform:rotate(45deg)}
.value {justify-self:end;font:400 11.5px/1 -apple-system,system-ui,sans-serif;font-variant-numeric:tabular-nums}
.blade {grid-template-rows:var(--artifact-header) var(--artifact-main) minmax(0,1fr)}
/* Leave room for five characters per line and keep weapon tips inside the header. */
.blade .gear-head {--weapon-size:min(var(--artifact-header) - 2px, 100cqi - 62px);padding-right:calc(var(--weapon-size) + 2px)}
.blade .gear-head h3 {max-width:none}
.blade .gear-head :deep(img) {width:var(--weapon-size);height:calc(100% - 2px);right:1px;top:1px}
.weapon-stats {display:block;align-content:center;padding-inline:3px;color:var(--showcase-copy);font-size:11px;line-height:1.2;font-weight:400;overflow:hidden}
.weapon-line {display:flex;align-items:baseline;justify-content:space-between;gap:3px;min-width:max-content;transform-origin:left center}
.weapon-stats b {font-size:inherit;line-height:inherit}
.passive {padding:2px 4px 1px;min-height:0;overflow:hidden}
.passive p {
  /* Six lines share the space left after the header, stats, borders and padding. */
  --line-space:calc((var(--artifact-card-height, 140px) - var(--artifact-header) - var(--artifact-main) - 5px) / 6);
  margin:0;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:6;overflow:hidden;
  font:400 10.5px/min(12.4px, var(--line-space)) "PingFang SC",system-ui,sans-serif;color:var(--showcase-copy);overflow-wrap:anywhere;
}
.passive b {color:#916622;font-weight:650}
.passive button {font:inherit;color:var(--green)}.empty {color:var(--showcase-copy);padding:6px}
@container(max-width:130px){.long{display:none}.short{display:inline}}
@container(max-width:110px){.gear-head{padding-left:4px}.affix{padding-inline:2px}}
@container(max-width:105px){.affix .affix-label{padding-inline-start:5px}}
@container(max-width:91px){.attributes{font-size:10px;padding-inline:2px}.attributes b{font-size:11px}.affix,.value{font-size:10px}.ticks i{width:2px;height:2px}.weapon-stats,.weapon-stats b{font-size:11px}}
.gear:not(.blade) .attributes {color:var(--ink);font-weight:500}
.gear:not(.blade) .attributes b {color:inherit;font-weight:inherit}
.gear:not(.blade) .gear-head h3 {--name-overlap:11px;z-index:0}
.gear:not(.blade) .gear-head :deep(img) {z-index:1;width:var(--piece-size);height:var(--piece-size)}
.piece-score {font-style:italic;font-weight:650;font-family:"PingFang SC",system-ui,sans-serif}
.gear-head .enhance {position:absolute;z-index:2;right:3px;bottom:var(--artifact-level-bottom,2px);padding:0 2px;border-radius:3px;background:var(--paper);color:var(--ink);font:600 9.5px/calc(var(--artifact-main) - 11px) system-ui,sans-serif}
@container(max-width:110px){.piece-score{font-size:10px;line-height:13.2px}}
@container(max-width:104px){
  .gear-head{--piece-size:30px}
  .gear:not(.blade) h3{max-width:calc(100% - 27px)}
  .gear-head .enhance{right:2px;line-height:10px}
  .piece-score{font-size:9.5px;letter-spacing:-.18px}
  .value{font-size:10.5px}
}
</style>
