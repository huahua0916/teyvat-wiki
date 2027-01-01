<script setup>
import { computed } from 'vue';
import { slots, statLabels } from '~/calculator/engine';
import { elementNames, auraNames } from '~/calculator/damage/scene';
import { levelKey } from '~/calculator/ganyu/damage-trial';
import { weaponById, setById, auras } from '~/calculator/ganyu/combat.js';
import { passiveLayout } from '~/calculator/ganyu/damage-weapon.js';
import { actorKeys } from '~/calculator/ganyu/single-report.js';
import { equipped } from '~/calculator/ganyu/artifact-display.js';
import { displayAffix, mainRank, pieceLevel } from '~/calculator/ganyu/precision.js';
const props = defineProps({ current: Object, base: Object, now: Object, reference: Object, partyText: String });
const imageUrl = usePublicImageUrl();
const character = computed(() => props.base.profile?.character ?? {
  name: '甘雨', image: '/images/entries/characters-10000037.png',
});
function describe(control, value) {
  if (control.locked) return '未生效';
  return (
    control.choices?.[value] ??
    (control.max === 1
      ? value
        ? '开启'
        : '关闭'
      : control.max > 100
      ? String(value)
      : value + (control.key === 'reverie' ? ' 档' : ' 层'))
  );
}
const affix = (x) => statLabels[x.stat] + ' ' + displayAffix(x);

function controls(report, ...groups) {
  return report.controls
    .filter((c) => groups.includes(c.group ?? 'actor'))
    .map((c) => {
      const v = c.value;
      const text = c.choices?.[v] ?? (c.max === 1 && !c.min ? (v ? '开启' : '关闭')
        : v === -1 || (!v && c.hint?.includes('使用当前面板')) ? '当前面板' : String(v) + (c.unit || ''));
      return [c.label, text];
    });
}
function environment(report) {
  const { scene, resonance, rows } = report;
  const party = scene.teamEnabled === false ? [] : scene.partyElements;
  const resistance = Object.entries(elementNames).map(([id, label]) => [
    label + '抗性', scene.immune[id] ? '免疫' : scene.resistance[id] + '%',
  ]);
  const overrides = rows.filter((r) => r.details && !r.split &&
    scene.auras?.[r.id] != null);
  return [
    ['队友元素', party?.map((x) => x || '空位').join(' · ') || '单人'],
    ['元素共鸣', resonance.effects.map((x) => x.name).join(' · ') || '未触发'],
    ...controls(report, 'party'),
    ['敌人等级', 'Lv.' + scene.level],
    ...resistance,
    ['元素附着', auraNames[scene.aura]],
    ...controls(report, 'reaction'),
    ...overrides.map((r) => [
      r.label, [auraNames[r.details.aura],
        r.details.reacted ? r.details.reactionName : ''].filter(Boolean).join(' · '),
    ]),
  ];
}

function overview(config, result) {
  const b = result.build,
    roster = !!result.profile,
    weapon = (result.profile?.weaponById ?? weaponById).get(b.weaponId);
  const actor = roster ? controls(result, 'actor') : result.controls
    .filter((c) => actorKeys.includes(c.key))
    .map((c) => [c.label, describe(c, result.sv[c.key])]);
  const passive = roster ? controls(result, 'weapon') : passiveLayout(weapon, b.refinement, config.stacks, result).fields.map((f) => [
    f.label,
    f.locked ? '未生效' : f.options.find((x) => x.n === f.value)?.text ?? String(f.value),
  ]);
  const effects = roster ? controls(result, 'artifact') : result.suits.flatMap((g) =>
    g.items.map((c) => [g.title + ' · ' + c.label, describe(c, result.ev[c.key])])
  );
  const sets =
    result.suits.map((g) => g.title + ' ' + g.effects.at(-1).pieces + ' 件套').join(' + ') || '无套装效果';
  const pieces = b.artifacts.flatMap((p, i) => {
    const name = slots[i];
    return equipped(p)
      ? [
          [name, (setById.get(p.set)?.name || '散件') + ' ' + mainRank(p) + '★ +' + pieceLevel(p)],
          [name + '主词条', affix(p.main)],
          [
            name + '副词条',
            p.subs
              .filter((x) => x.value)
              .map(affix)
              .join(' · ') || '无',
          ],
        ]
      : [[name, '未装备']];
  });
  const fields = Object.fromEntries([
    ['角色等级', roster ? levelKey(b.level, b.ascension) : config.actor.rank],
    ['命座', b.constellation + ' 命'],
    ['普攻天赋', b.talents.normal],
    ['战技天赋', b.talents.skill],
    ['爆发天赋', b.talents.burst],
    ['武器', weapon.name],
    ['武器等级', levelKey(b.weaponLevel, b.weaponAscension)],
    ['精炼', b.refinement + ' 阶'],
    ['套装', sets],
    ...actor,
    ...passive,
    ...effects,
    ...pieces,
  ]);
  return {
    fields,
    sets,
    pieces,
    weapon,
    sections: [
      ['角色 Buff', actor],
      ['武器被动', passive],
      ['套装效果', effects],
    ],
  };
}
const snapshot = computed(() => overview(props.reference, props.base));
const changes = computed(() => {
  const a = snapshot.value.fields,
    b = overview(props.now, props.current).fields;
  return [...new Set([...Object.keys(a), ...Object.keys(b)])]
    .filter((k) => a[k] !== b[k])
    .map((k) => [k, a[k] ?? '无', b[k] ?? '无']);
});
const sections = computed(() => {
  if (props.current.profile) {
    return [...snapshot.value.sections, ['基准与当前配装共用的战斗环境', environment(props.current)]]
      .filter(([, rows]) => rows.length);
  }
  const { enemy, partyElements } = props.now;
  return [
    ...snapshot.value.sections,
    [
      '基准与当前配装共用的战斗环境',
      [
        ['队友元素', partyElements.map((x) => x || '空位').join(' · ')],
        ['元素共鸣', props.partyText || '未触发'],
        ['敌人等级', 'Lv.' + enemy.level],
        ['敌人抗性', '冰抗 ' + enemy.cryoRes + '% · 物抗 ' + enemy.physicalRes + '%'],
        ['元素附着', auras[enemy.aura]],
        ...props.current.controls
          .filter((c) => !actorKeys.includes(c.key))
          .map((c) => [c.label, describe(c, props.current.sv[c.key])]),
      ],
    ],
  ].filter(([, rows]) => rows.length);
});
</script>
<template>
  <p class="basis-note">基准保存角色与装备，伤害按当前战斗环境重新计算。</p>
  <section v-if="changes.length" class="base-group">
    <h4>与当前配置的差异</h4>
    <table>
      <thead>
        <tr>
          <th>项目</th>
          <th>基准</th>
          <th>当前</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="[key, a, b] of changes" :key="key">
          <th>{{ key }}</th>
          <td>{{ a }}</td>
          <td class="raised-stat">{{ b }}</td>
        </tr>
      </tbody>
    </table>
  </section>
  <div class="base-person">
    <img alt="" :src="imageUrl(character.image, 'webp')" />
    <div>
      <b>{{ character.name }}　Lv.{{ base.build.level }} · {{ base.build.constellation }} 命</b>
      <p>
        普攻 {{ base.build.talents.normal }}　战技 {{ base.build.talents.skill }}　爆发
        {{ base.build.talents.burst }}
      </p>
    </div>
  </div>
  <div class="base-person">
    <img alt="" :src="imageUrl(snapshot.weapon.image, 'webp')" />
    <div>
      <b>{{ snapshot.weapon.name }}　Lv.{{ base.build.weaponLevel }}</b>
      <p>精炼 {{ base.build.refinement }} 阶</p>
    </div>
  </div>
  <details class="base-group">
    <summary>圣遗物 · {{ snapshot.sets }}</summary>
    <dl>
      <div v-for="[key, val] of snapshot.pieces" :key="key">
        <dt>{{ key }}</dt>
        <dd>{{ val }}</dd>
      </div>
    </dl>
  </details>
  <section v-for="[title, items] of sections" :key="title" class="base-group" :class="{ 'roster-options': base.profile }">
    <h4>{{ title }}</h4>
    <dl>
      <div v-for="[key, val] of items" :key="key">
        <dt>{{ key }}</dt>
        <dd>{{ val }}</dd>
      </div>
    </dl>
  </section>
</template>
<style scoped>
.base-group.roster-options dt { max-width: 65%; overflow-wrap: anywhere }
.base-group.roster-options dd { overflow-wrap: anywhere }
</style>
