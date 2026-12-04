<script setup lang="ts">
import type { Detail, Entry } from '~/types';
import { showcaseWeapons, type CharacterShowcase } from '~/domain/character-showcase';
import { artifactCatalog, slots } from '~/domain/my-artifacts';
import { statLabels, type Stat } from '~/domain/artifact-stats';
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
function amount(stat: Stat, value: number) {
  return '+' + format.format(value) + (statLabels[stat].includes('%') ? '%' : '');
}
const stats = computed(() => {
  if (props.gear.weaponStats?.length) return props.gear.weaponStats.map(({stat,value}) => ({
    label:short[stat] || labels[stat], value:amount(stat,value),
  }));
  const level = 'Lv.' + props.gear.weaponLevel + ' · 突破 ' + props.gear.weaponAscension + ' 阶';
  const aliases: Record<string,string> = {'基础攻击力':'攻击','攻击力':'攻击','暴击伤害':'暴伤','暴击率':'暴击','元素充能效率':'充能','元素精通':'精通','生命值':'生命','防御力':'防御','物理伤害加成':'物伤'};
  return weaponBook.value?.stats.find(row => row.label === level)?.values.map(row => ({
    label:aliases[row.label] || row.label, value:'+' + row.value,
  })) ?? [];
});
const passive = computed(() => {
  const blocks = weaponBook.value?.sections.find(s => s.title === '武器效果')?.blocks ?? [];
  return blocks.find(b => b.title.startsWith('精炼 ' + props.gear.refine + ' 阶'))?.description ?? blocks[0]?.description;
});
const profile = computed(() => (profiles as Record<string, Record<string, number>>)[props.character.name]);
function tone(stat: Stat) {
  const weight = profile.value?.[stat.replace('Pct','')] ?? 0;
  return weight >= 75 ? 'key' : weight > 0 ? 'secondary' : 'neutral';
}
</script>
<template>
  <section class="equipment" aria-label="装备一览">
    <article class="gear blade" :aria-label="'武器 '+weapon.name">
      <header class="gear-head"><h3>{{ weapon.name }}</h3><small><b>精{{ gear.refine }}</b> Lv.{{ gear.weaponLevel }}</small><ArchiveImage :src="weapon.image" alt=""/></header>
      <div class="attributes weapon-stats">
        <span v-for="(row,index) in stats" :key="index">{{ row.label }}<b>{{ row.value }}</b></span>
        <span v-if="!stats.length">攻击 —</span>
      </div>
      <div class="passive"><button v-if="error" @click="refresh()">重试武器资料</button><p v-else>{{ passive || (weaponBook ? '无武器被动' : '读取武器效果…') }}</p></div>
    </article>
    <article v-for="(piece,slot) in gear.artifacts" :key="slot" class="gear" :aria-label="slots[slot]">
      <template v-if="piece">
        <header class="gear-head"><h3>{{ sets.get(piece.set)?.pieces[slot]?.name || slots[slot] }}</h3><small>+{{ piece.level }}</small><ArchiveImage :src="sets.get(piece.set)?.pieces[slot]?.image || ''" alt=""/></header>
        <div class="attributes"><span>{{ labels[piece.main.stat] }}</span><b>{{ amount(piece.main.stat,piece.main.value) }}</b></div>
        <div v-for="row in piece.subs" :key="row.stat" class="affix" :class="tone(row.stat)" :aria-label="labels[row.stat]+amount(row.stat,row.shown)+(row.upgrades ? '，强化'+row.upgrades+'次' : '')">
          <span class="long">{{ labels[row.stat] }}</span><span class="short">{{ short[row.stat] || labels[row.stat] }}</span>
          <span class="ticks" aria-hidden="true"><i v-for="n in (row.upgrades || 0)" :key="n"/></span><span class="value">{{ amount(row.stat,row.shown) }}</span>
        </div>
      </template>
      <template v-else><header class="gear-head"><h3>{{ slots[slot] }}</h3></header><span class="empty">未装配</span></template>
    </article>
  </section>
</template>
<style scoped>
.equipment{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px 4px;padding:8px 5px;background:#f7f7f2;font:12px/1.35 "PingFang SC",system-ui,sans-serif;font-variant-numeric:tabular-nums}
.gear{container-type:inline-size;min-width:0;display:grid;grid-template-rows:52px 25px repeat(4,20px);border:1px solid #d2decf;border-radius:7px;background:#fffef9;overflow:hidden;color:#222}
.gear-head{position:relative;isolation:isolate;display:flex;flex-direction:column;justify-content:center;gap:2px;padding-left:5px;background:#e9efe5;min-width:0}
.gear-head h3{margin:0;max-width:calc(100% - 40px);font:650 12px/1.15 "PingFang SC",system-ui,sans-serif;overflow-wrap:anywhere}
.gear-head small{font-size:11px;color:#606060}
.gear-head small b{font-size:10px;background:#fffef9;color:#333;border-radius:3px;padding:0 2px}
.gear-head :deep(img){position:absolute;z-index:-1;width:50px;height:50px;right:-3px;top:0;object-fit:contain}
.attributes{position:relative;display:flex;align-items:center;justify-content:space-between;gap:2px;white-space:nowrap;border-top:1px solid #d2decf;padding:0 4px;font-size:11px}
.attributes::after{content:"";position:absolute;inset-inline:5px;bottom:0;height:1px;background:#d2decf}
.attributes b{font-weight:650}
.affix{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:1px;padding:0 4px;align-items:center;white-space:nowrap;font-size:11px;color:#747474}
.short{display:none}
.affix.key{color:#151515}.affix.secondary{color:#515151}.ticks{display:inline-flex;justify-self:center;color:#637563;min-width:0}.key .ticks{color:#2a674e}
.ticks i{width:3px;height:3px;border:solid currentColor;border-width:1px 1px 0 0;transform:rotate(45deg)}
.value{justify-self:end;font-weight:500}.blade{grid-template-rows:52px 25px 80px}
.weapon-stats{font-size:clamp(8px,8.8cqi,11px);padding:0 2px;color:#606060;letter-spacing:-.15px}.weapon-stats b{color:#222}
.passive{padding:3px 4px 2px;min-height:0}.passive p{margin:0;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:6;overflow:hidden;font-size:10.5px;line-height:12.4px;color:#585858;overflow-wrap:anywhere}
.passive button{font:inherit;color:var(--green)}.empty{color:#747474;padding:6px}
@container(max-width:132px){.long{display:none}.short{display:inline}}
@container(max-width:112px){.gear-head h3{max-width:calc(100% - 31px);font-size:11px}.gear-head :deep(img){width:40px;height:46px}.attributes,.affix{font-size:10px;padding-inline:2px}.weapon-stats{font-size:clamp(8px,8.8cqi,10px)}.ticks i{width:2px;height:2px}}
</style>
