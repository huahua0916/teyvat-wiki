<script setup lang="ts">
import type { CharacterShowcase } from '~/domain/character-showcase';
import type { Build, DamageRow } from '~/calculator/engine';
import { showcaseLoadout } from '~/calculator/ganyu/showcase-build.js';
import { fullBuffDamage, equipmentParty } from '~/calculator/ganyu/combat.js';
import { damageTalents } from '~/calculator/ganyu/talent-groups.js';

const props = defineProps<{gear: CharacterShowcase}>();
const format = new Intl.NumberFormat('zh-CN', {maximumFractionDigits:1});
const report = computed(() => {
  const set = showcaseLoadout(toRaw(props.gear));
  if (!set) return;
  const {a,enemy} = set.snapshot;
  const result = fullBuffDamage(a,enemy,a,equipmentParty({}),undefined);
  if (result.errors.length) return;
  const rows = result.rows as DamageRow[];
  const byId = new Map(rows.map(row => [row.id,row]));
  const groups = damageTalents.map(t => ({
    title:t.group, name:t.title, level:'Lv.'+a.talents[t.key as keyof Build['talents']],
    hits:t.rows.flatMap(({id,label}) => {
      const row = byId.get(id);
      return row ? [{label,row}] : [];
    }),
  }));
  const extra = rows.filter(r => r.group === '装备附加伤害');
  if (extra.length) groups.push({title:'装备附加伤害',name:'单次触发',level:'',hits:extra.map(row => ({label:row.name,row}))});
  return {level:enemy.level,groups};
});
</script>
<template>
  <section class="damage" aria-label="单人伤害"><header><h3>单人伤害</h3><small v-if="report">{{ report.level }} 级敌人 · 无附着 · 单人满增益</small></header>
    <p v-if="!report">当前展柜数据不足以计算伤害。</p>
    <details v-for="group in report?.groups" :key="group.title" open>
      <summary><b>{{ group.title }}</b><span>{{ group.name }}</span><small>{{ group.level }}</small></summary>
      <table><thead><tr><th>伤害项</th><th>期望伤害</th><th>暴击伤害</th></tr></thead>
        <tbody><tr v-for="{label,row} in group.hits" :key="row.id" :class="row.element"><th scope="row">{{ label }}</th><td>{{ format.format(row.expected) }}</td><td>{{ format.format(row.crit) }}</td></tr></tbody>
      </table>
    </details>
  </section>
</template>
<style scoped>
.damage{margin-top:4px;padding:11px 8px 12px;color:var(--ink)}.damage header,summary{display:flex;align-items:center;gap:6px}
h3{font:600 14px/1.4 "PingFang SC",system-ui,sans-serif;letter-spacing:.03em;margin:0}.damage header{justify-content:space-between}.damage header small,p{color:#627366;font-size:11px}
details{border-top:1px solid #dce3d6;margin-top:7px}summary{min-height:36px;cursor:pointer;list-style:none}summary::-webkit-details-marker{display:none}summary::before{content:'›';color:#52766a;font:18px/1 system-ui}details[open]>summary::before{transform:rotate(90deg)}
summary span,summary small{color:#617063;font-size:11px}summary small{margin-left:auto}
table{width:100%;border-collapse:collapse;table-layout:fixed;font-variant-numeric:tabular-nums}
th,td{padding:5px 0;text-align:right;border-top:1px solid #e2e8dc;font-weight:400;font-size:13px}th:first-child{text-align:left;width:48%}thead th,tbody th{font-size:11px;color:#4e5c50}td{color:#293744}.cryo td{color:#0066de}
</style>
