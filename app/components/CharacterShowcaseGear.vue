<script setup lang="ts">
import type { Detail, Entry } from '~/types';
import { showcaseWeapons, type CharacterShowcase } from '~/domain/character-showcase';
import { artifactCatalog, slots } from '~/domain/my-artifacts';
import { statLabels, type Stat } from '~/domain/artifact-stats';
import attackTable from '~/data/showcase-weapon-attack.json';
// Default character profiles from yoimiya-kokomi/miao-plugin, resources/meta-gs/artifact/artis-mark.js.
import profiles from '~/data/showcase-affix-weights.json';

const props = defineProps<{ gear: CharacterShowcase; character: Pick<Entry,'name'> }>();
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
const profile = computed(() => (profiles as Record<string, Record<string, number>>)[props.character.name]);
function tone(stat: Stat) {
  const weight = profile.value?.[stat.replace('Pct','')] ?? 0;
  return weight >= 75 ? 'key' : weight > 0 ? 'secondary' : 'neutral';
}
</script>
<template>
  <section class="equipment" aria-label="装备一览">
    <article class="gear blade" :aria-label="'武器 '+weapon.name">
      <header class="gear-head"><h3>{{ weapon.name }}</h3><small class="weapon-level"><b>精{{ gear.refine }}</b><span>Lv.{{ gear.weaponLevel }}</span></small><ArchiveImage :src="weapon.image" alt=""/></header>
      <div class="attributes weapon-stats">
        <div ref="weaponLine" class="weapon-line"><span v-for="(row,index) in stats" :key="index">{{ row.label }} <b>{{ row.value }}</b></span>
        <span v-if="!stats.length">攻击 —</span></div>
      </div>
      <div class="passive"><button v-if="error" @click="refresh()">重试武器资料</button><p v-else-if="passive"><template v-for="(part,i) in passiveParts" :key="i"><b v-if="i % 2">{{ part }}</b><template v-else>{{ part }}</template></template></p><p v-else>{{ weaponBook ? '无武器被动' : '读取武器效果…' }}</p></div>
    </article>
    <article v-for="(piece,slot) in gear.artifacts" :key="slot" class="gear" :aria-label="slots[slot]">
      <template v-if="piece">
        <header class="gear-head"><h3>{{ sets.get(piece.set)?.pieces[slot]?.name || slots[slot] }}</h3><small>+{{ piece.level }}</small><ArchiveImage :src="sets.get(piece.set)?.pieces[slot]?.image || ''" alt=""/></header>
        <div class="attributes"><span>{{ labels[piece.main.stat] }}</span><b>{{ amount(piece.main.stat,piece.main.value) }}</b></div>
        <div v-for="row in piece.subs" :key="row.stat" class="affix" :class="tone(row.stat)" :aria-label="labels[row.stat]+amount(row.stat,row.value)+(row.upgrades ? '，强化'+row.upgrades+'次' : '')">
          <span class="long">{{ labels[row.stat] }}</span><span class="short">{{ short[row.stat] || labels[row.stat] }}</span>
          <span class="ticks" aria-hidden="true"><i v-for="n in (row.upgrades || 0)" :key="n"/></span><span class="value">{{ amount(row.stat,row.value) }}</span>
        </div>
      </template>
      <template v-else><header class="gear-head"><h3>{{ slots[slot] }}</h3></header><span class="empty">未装配</span></template>
    </article>
  </section>
</template>
<style scoped>
.equipment {
  display:grid;grid-template-columns:repeat(3,minmax(0,1fr));--passive-lines:6;grid-auto-rows:158px;gap:6px 4px;padding:8px 6px;
  background:var(--canvas);font:13px/1.4 "PingFang SC","Microsoft YaHei",system-ui,sans-serif;font-variant-numeric:tabular-nums;
}
.gear {
  container-type:inline-size;min-width:0;display:grid;grid-template-columns:minmax(0,1fr);
  grid-template-rows:52px 25px repeat(4,minmax(0,1fr));
  border:1px solid #d2decf;border-radius:7px;background:var(--paper);overflow:hidden;color:#222;
}
.gear-head {position:relative;isolation:isolate;display:flex;flex-direction:column;justify-content:center;gap:2px;min-width:0;padding:2px 0 2px 5px;background:#e9efe5}
.gear-head h3 {position:relative;z-index:1;max-width:calc(100% - 43px);margin:0;font:650 12px/1.16 "PingFang SC","Microsoft YaHei",system-ui,sans-serif;word-break:break-all;text-wrap:balance}
.gear-head small {align-self:flex-start;font:550 11px/14px -apple-system,system-ui,sans-serif;color:#606060}
.gear-head .weapon-level {display:flex;align-items:center;gap:4px;font-family:inherit;font-size:11px;line-height:1.4;font-weight:400}
.weapon-level b {font-size:10px;background:var(--paper);border-radius:3px;padding:0 3px;color:#333}
.weapon-level span {font-weight:600}
.gear-head :deep(img) {position:absolute;z-index:-1;width:52px;height:52px;right:-4px;top:-3px;object-fit:contain}
.attributes {position:relative;display:flex;align-items:center;justify-content:space-between;gap:2px;white-space:nowrap;border-top:1px solid #d2decf;padding:0 5px;font-size:11px;font-weight:600}
.attributes::after {content:"";position:absolute;inset-inline:5px;bottom:0;height:1px;background:#d2decf}
.attributes b {font:650 12px/1.1 -apple-system,system-ui,sans-serif}
.affix {display:grid;grid-template-columns:minmax(max-content,1fr) 12px minmax(max-content,1fr);column-gap:2px;padding:0 5px;align-items:center;white-space:nowrap;font-size:11px;line-height:1;color:#747474}
.short {display:none}.affix.key {color:#151515}.affix.secondary {color:#515151}
.ticks {display:inline-flex;gap:.5px;align-items:center;justify-self:center;color:#6b766d}
.key .ticks {color:#19583f}.secondary .ticks {color:#495e52}
.ticks i {width:3px;height:3px;border-top:1.3px solid currentColor;border-right:1.3px solid currentColor;transform:rotate(45deg)}
.value {justify-self:end;font:500 11px/1 -apple-system,system-ui,sans-serif}
.blade {grid-template-rows:52px 25px minmax(0,1fr)}.blade .gear-head :deep(img) {width:57px;height:57px}
.weapon-stats {display:block;align-content:center;padding-inline:3px;color:#606060;font-size:11px;line-height:1.2;font-weight:400;overflow:hidden}
.weapon-line {display:flex;align-items:baseline;justify-content:space-between;gap:3px;min-width:max-content;transform-origin:left center}
.weapon-stats b {font-size:inherit;line-height:inherit;color:#222}
.passive {padding:2px 4px 1px;min-height:0;overflow:hidden}
.passive p {margin:0;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:var(--passive-lines);overflow:hidden;font:400 10.5px/12.4px "PingFang SC",system-ui,sans-serif;color:#585858;overflow-wrap:anywhere}
.passive b {color:#333;font-weight:650}
.passive button {font:inherit;color:var(--green)}.empty {color:#747474;padding:6px}
@container(max-width:130px){.long{display:none}.short{display:inline}}
@container(max-width:110px){.gear-head{padding-left:4px}:is(.blade,.gear) .gear-head :deep(img){width:42px;height:46px;right:-3px;top:0}.gear-head h3{max-width:calc(100% - 35px)}.affix{padding-inline:2px}}
@container(max-width:91px){.attributes{font-size:10px;padding-inline:2px}.attributes b{font-size:11px}.affix,.value{font-size:10px}.ticks i{width:2px;height:2px}.weapon-stats,.weapon-stats b{font-size:11px}}
@container(max-width:338px){.equipment{grid-auto-rows:159px;gap:5px 3px;padding-inline:4px}}
@container(max-width:320px){.equipment{grid-auto-rows:171px;--passive-lines:7}}
</style>
