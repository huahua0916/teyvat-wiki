<script setup lang="ts">
import type { CharacterShowcase } from '~/domain/character-showcase';
import type { Build, DamageRow } from '~/calculator/engine';
import { showcaseLoadout } from '~/calculator/ganyu/showcase-build.js';
import { fullBuffDamage, equipmentParty } from '~/calculator/ganyu/combat.js';
import { damageTalents } from '~/calculator/ganyu/talent-groups.js';

import { GANYU_ID } from '~/domain/my-characters';
import { loadoutProfile, loadoutCharacters } from '~/calculator/loadout';
import { createScene } from '~/calculator/damage/scene';
import { evaluateForms } from '~/calculator/damage/forms';
import { damageTone, reactionTitle, reactionView } from '~/calculator/damage/reaction-view';
import { talentInfo } from '~/calculator/damage/basic';
import { hitCountSuffix } from '~/calculator/damage/config/highlights';
import { formatSupport, isSkillEffect, supportElement } from '~/calculator/damage/support/view'
import { ganyuSupport } from '~/calculator/damage/support/ganyu'
import { sharedBuffControls, equipmentBuffControls, buffValues } from '~/calculator/ganyu/combat.js'
import { damageBuild } from '~/calculator/ganyu/damage-report';
import { noCrit } from '~/calculator/ganyu/single-report.js';

const props = defineProps<{gear: CharacterShowcase, avatar:string}>();
const format = new Intl.NumberFormat('zh-CN', {maximumFractionDigits:1});
const report = computed(() => {
  if (props.avatar !== GANYU_ID) {
    const variant = props.gear.travelerElement;
    const key = variant && variant !== '无' ? props.avatar + '-' + variant : props.avatar;
    if (!loadoutCharacters.some(c => c.key === key)) return;
    const profile = loadoutProfile(key,'calculator');
    const set = showcaseLoadout(toRaw(props.gear),profile);
    if (!set) return;
    const build = damageBuild(set.snapshot.a,profile);
    if (!build) return;
    const scene = createScene(set.snapshot);
    const result = evaluateForms(profile,build,scene);
    const tabs = {normal:'普通攻击',skill:'元素战技',burst:'元素爆发',extra:'装备附伤'};
    const metadata = talentInfo(key);
    const support = result.support.filter(isSkillEffect)
    const groups = (Object.keys(tabs) as (keyof typeof tabs)[]).map(slot => ({
      title:tabs[slot], name:slot === 'extra' ? '单次触发' : metadata[slot].name,
      level:slot === 'extra' ? '' : 'Lv.'+build.talents[slot],
      effects:support.filter(r => r.group === slot),
      hits:result.rows.filter(r => !r.split && r.group === slot).map(row => ({
        label:reactionTitle(row) + hitCountSuffix(row),row,
        reaction:reactionView(row),
      })),
    })).filter(group => group.hits.length || group.effects.length);
    return {level:scene.level,groups,element:supportElement(profile.character.element),caption:'常用增益已开启'};
  }
  const set = showcaseLoadout(toRaw(props.gear));
  if (!set) return;
  const {a,enemy} = set.snapshot;
  const result = fullBuffDamage(a,enemy,a,equipmentParty({}),undefined);
  if (result.errors.length) return;
  const values = { ...buffValues(sharedBuffControls(a,enemy), a.sharedBuffs),
    ...buffValues(equipmentBuffControls(a,equipmentParty({})), a.equipmentBuffs) }
  const support = ganyuSupport(a, {}, values, result.panel!)
  const rows = result.rows as DamageRow[];
  const byId = new Map(rows.map(row => [row.id,row]));
  const groups = damageTalents.map(t => ({
    title:t.group, name:t.title, level:'Lv.'+a.talents[t.key as keyof Build['talents']],
    effects:support.filter(r => r.group === t.key),
    hits:t.rows.flatMap(({id,label}) => {
      const row = byId.get(id);
      return row ? [{label,row,reaction:undefined}] : [];
    }),
  }));
  const extra = rows.filter(r => r.group === '装备附加伤害');
  if (extra.length) groups.push({effects:[],title:'装备附伤',name:'单次触发',level:'',hits:extra.map(row => ({label:row.name,row,reaction:undefined}))});
  return {level:enemy.level,groups,element:'cryo',caption:'单人满增益'};
});
</script>
<template>
  <section class="damage" aria-label="单人伤害"><header><h3>单人伤害</h3><small v-if="report">{{ report.level }} 级敌人 · 无附着 · {{ report.caption }}</small></header>
    <p v-if="!report">当前展柜数据不足以计算伤害。</p>
    <details v-for="group in report?.groups" :key="group.title" :open="avatar===GANYU_ID || group.title!=='普通攻击'">
      <summary><b>{{ group.title }}</b><span>{{ group.name }}</span><small>{{ group.level }}</small></summary>
      <table><thead><tr><th>{{ group.effects.length ? '计算项' : '伤害项' }}</th>
        <template v-if="group.hits.length"><th>期望伤害</th><th>暴击伤害</th></template>
        <th v-else colspan="2" class="effect-value">数值</th>
      </tr></thead>
        <tbody>
          <tr v-for="{label,row,reaction} in group.hits" :key="row.id" :class="row.element"
            :data-damage-element="row.element" :data-damage-reaction="reaction?.reactionFamily">
            <th scope="row">{{ label }}<small v-if="'formTag' in row && row.formTag" class="damage-form-tag">{{ row.formTag }}</small><small v-if="reaction?.reactionTag" class="damage-reaction-tag"
              :aria-label="reaction.reactionTag" :data-reaction="reaction.reactionTag" :data-damage-element="row.element" :data-damage-reaction="reaction.reactionFamily" /></th>
            <td v-for="(value, index) in [row.expected, row.crit]" :key="index">
              <span v-if="index === 1 && noCrit(row)" class="state">不可暴击</span>
              <span v-else class="damage-value" :data-damage-tone="damageTone({element:row.element, ...reaction})">{{ format.format(value) }}</span>
            </td>
          </tr>
          <tr v-for="row in group.effects" :key="row.id" :data-support="row.kind" :title="row.note">
            <th scope="row">{{ row.label }}</th>
            <td colspan="2" class="effect-value"><span class="damage-value" :data-damage-element="report?.element">{{ formatSupport(row) }}</span></td>
          </tr>
        </tbody>
      </table>
    </details>
  </section>
</template>
<style scoped>
.damage table .effect-value { text-align:center }
.state { color:#53695e; font-size:11px }
.damage-form-tag { margin-left: 4px; }
.damage{margin-top:4px;padding:11px 8px 12px;color:var(--ink)}.damage header,summary{display:flex;align-items:center;gap:6px}
h3{font:600 14px/1.4 "PingFang SC",system-ui,sans-serif;letter-spacing:.03em;margin:0}.damage header{justify-content:space-between}.damage header small,p{color:#627366;font-size:11px}
details{border-top:1px solid #dce3d6;margin-top:7px}summary{min-height:36px;cursor:pointer;list-style:none}summary::-webkit-details-marker{display:none}summary::before{content:'›';color:#52766a;font:18px/1 system-ui}details[open]>summary::before{transform:rotate(90deg)}
summary span,summary small{color:#617063;font-size:11px}summary small{margin-left:auto}
table{width:100%;border-collapse:collapse;table-layout:fixed;font-variant-numeric:tabular-nums}
.damage-reaction-tag{margin-left:4px}
.damage-reaction-tag::after{content:attr(data-reaction)}
th,td{padding:5px 0;text-align:right;border-top:1px solid #e2e8dc;font-weight:400;font-size:13px}th:first-child{text-align:left;width:48%}thead th,tbody th{font-size:11px;color:#4e5c50}td{color:var(--damage-ink);font-weight:500}
</style>
