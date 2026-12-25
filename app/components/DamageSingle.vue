<script setup>
import { computed, ref, reactive, toRaw } from 'vue';
import { calculate, ascensionRanges, talentTableMax } from '~/calculator/engine';
import { damageGroups, damageSetup, formatDamage as fmt } from '~/calculator/ganyu/damage-report';
import { trialActor, levelKey, trialRolls } from '~/calculator/ganyu/damage-trial';
import { readStacks, weaponCounts } from '~/calculator/ganyu/damage-weapon.js';
import {
  fullBuffDamage,
  restoreEnemy,
  sharedBuffControls,
  equipmentBuffControls,
  buffValues,
  weaponById,
  auras,
  enemyLevels,
  enemyResistanceFields,
  equipmentParty,
  partyElementTypes,
} from '~/calculator/ganyu/combat.js';
import { passiveBreakdown } from '~/calculator/ganyu/passive-tables.js';
import '~/calculator/ganyu/report.css';

const props = defineProps({ build: { type: Object, required: true }, setup: { type: Object, required: true } });
const emit = defineEmits(['update:setup']);
const imageUrl = usePublicImageUrl();
const weaponEditor = ref();
const initial = toRaw(props.build);
const defaultBow = {
  id: initial.weaponId,
  rank: levelKey(initial.weaponLevel, initial.weaponAscension),
  refinement: initial.refinement,
};
const defaultActor = trialActor(initial);

// Keep equipment changes, exact UID substats and simulation rolls in a local draft.
// Only combat conditions are shared with the set comparison.
function createDraft(setup) {
  return {
    ...structuredClone(toRaw(setup)),
    sim: { on: true },
    relics: structuredClone(initial.artifacts),
    stacks: readStacks(),
    actor: { ...defaultActor },
    bow: { ...defaultBow },
  };
}
const defaults = createDraft(damageSetup({ a: initial, enemy: restoreEnemy() }));
const s = reactive({ mode: 'main', cat: 'actor', sub: 'normal', now: createDraft(props.setup) });
const original = JSON.stringify(defaults);
const unchanged = computed(() => JSON.stringify(s.now) === original);
function adjust(scope, key, value) {
  if (scope === 'reset') s.now = structuredClone(defaults);
  else if (scope === 'relics') s.now.relics = value;
  else if (scope === 'clearSim') s.now.sim = { on: s.now.sim.on };
  else if (scope === 'sim' && value === 0) delete s.now.sim[key];
  else s.now[scope][key] = value;
  if (['reset', 'enemy', 'partyElements', 'partyTraits', 'shared', 'equipment'].includes(scope)) {
    const { enemy, partyElements, partyTraits, shared, equipment } = toRaw(s.now);
    emit('update:setup', structuredClone({ enemy, partyElements, partyTraits, shared, equipment }));
  }
}
const weapon = computed(() => weaponById.get(s.now.bow.id));
const wearing = computed(() => s.now.relics);
const simRows = computed(() => trialRolls(wearing.value, s.now.sim));
const simOn = computed(() => s.now.sim.on && simRows.value.some((row) => row.n !== 0));
const substats = computed(() =>
  simOn.value ? Object.fromEntries(simRows.value.map((row) => [row.k, row.value])) : undefined
);
const levels = ascensionRanges
  .flatMap(([min, max], ascension) =>
    Array.from({ length: max - min + 1 }, (_, i) => {
      const level = min + i,
        promoted = ascension > 0 && level === min;
      return { key: level + '/' + max, level, max, ascension, promoted, common: level === min || level === max };
    })
  )
  .reverse();
levels.unshift(
  ...[100, 95].map((level) => ({
    key: level + '/' + level,
    level,
    max: level,
    ascension: 6,
    promoted: false,
    common: true,
  }))
);
const levelGroups = [
  { name: '常用等级', items: levels.filter((x) => x.common) },
  ...ascensionRanges
    .map(([min, max], i) => ({
      name: '突破 ' + i + ' 阶 · ' + (min + 1) + '–' + (max - 1) + ' 级',
      items: levels.filter((x) => !x.common && x.ascension === i),
    }))
    .reverse(),
];
const talentInfo = [
  ['normal', '普攻', 'Skill_A_02'],
  ['skill', '战技', 'Skill_S_Ganyu_01'],
  ['burst', '爆发', 'Skill_E_Ganyu_01_HD'],
];
const rank = computed(() => levels.find((l) => l.key === s.now.actor.rank));
const bowGroups = computed(() =>
  levelGroups
    .map((g) => ({ ...g, items: g.items.filter((l) => l.level <= 90 && l.ascension <= weapon.value.maxAscension) }))
    .filter((g) => g.items.length)
);
const bowRank = computed(() => {
  const valid = bowGroups.value.flatMap((g) => g.items);
  return valid.find((l) => l.key === s.now.bow.rank) ?? valid[0];
});
const build = computed(() => {
  const { level, ascension } = rank.value,
    actor = s.now.actor;
  const talents = Object.fromEntries(talentInfo.map(([k]) => [k, actor[k]]));
  return {
    ...initial,
    artifacts: wearing.value,
    level,
    ascension,
    constellation: actor.constellation,
    talentMode: 'effective',
    talents,
    weaponId: weapon.value.id,
    weaponLevel: bowRank.value.level,
    weaponAscension: bowRank.value.ascension,
    refinement: Math.min(s.now.bow.refinement, weapon.value.maxRefinement),
  };
});
const base = computed(() => calculate(build.value, restoreEnemy(), undefined, { substats: substats.value }).panel);
const pct = (n) => (n * 100).toFixed(1) + '%';
const stats = computed(() => {
  const p = base.value;
  if (!p) return [];
  return [
    ['生命值', fmt(p.hp)],
    ['攻击力', fmt(p.atk)],
    ['防御力', fmt(p.def)],
    ['元素精通', fmt(p.em)],
    ['暴击率', pct(p.cr)],
    ['暴击伤害', pct(p.cd)],
    ['元素充能效率', pct(p.er)],
    ['冰元素伤害', pct(p.cryo)],
  ];
});
const talents = computed(() =>
  talentInfo.map(([key, label, img]) => ({ key, label, img, level: build.value.talents[key] }))
);
const actorPics = {
  a1: 'UI_Talent_U_Ganyu_01',
  a4: 'UI_Talent_U_Ganyu_02',
  c1: 'UI_Talent_S_Ganyu_01',
  c4: 'UI_Talent_S_Ganyu_04',
};
const sections = [
  ['actor', '角色', 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-1a7 6 0 0 1 7-6h2a7 6 0 0 1 7 6v1'],
  ['weapon', '武器', 'm8 14 8-10 5-1-1 5-10 8m-5-5 8 8m-5-3-5 5M3 19l2 2'],
  [
    'artifact',
    '圣遗物',
    'M12 11C3 2 18-1 13 10 19-1 27 14 14 12 27 14 16 26 13 14 17 27 2 22 11 14 1 23-3 7 10 12-3 7 11-2 12 11ZM14.5 12A2.5 2.5 0 1 1 9.5 12a2.5 2.5 0 1 1 5 0Z',
  ],
  [
    'sim',
    '模拟词条',
    'M3 5h3m5 0h10M3 12h10m5 0h3M3 19h4m5 0h9M11 5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0ZM18 12a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0ZM12 19a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Z',
  ],
  [
    'party',
    '队伍',
    'M15 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM6 20v-1a6 6 0 0 1 12 0v1M5.5 6a3 3 0 0 0 0 6M18.5 6a3 3 0 0 1 0 6M1.5 19a5 5 0 0 1 3.5-5M22.5 19a5 5 0 0 0-3.5-5',
  ],
  [
    'reaction',
    '元素反应',
    'M10 3c.9 6.5 2 7.8 8 9-6 1-7.2 2.5-8 9-1.1-6.5-2-8-8-9 6-1.4 7-2.5 8-9ZM19 2v6m-3-3h6m-3 11v5m-2.5-2.5h5',
  ],
  [
    'enemy',
    '敌人',
    'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0ZM12 1v5m0 12v5M1 12h5m12 0h5M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  ],
];
const modes = { main: '主要攻击', normal: '普通攻击', skill: '元素战技', burst: '元素爆发' };
const subs = { normal: '普攻六段', aimed: '瞄准射击', plunge: '下落攻击' };
const normalMap = { normal: ['normal'], aimed: ['aimed', 'charged'], plunge: ['plunge'] };
const hints = {
  a1: '霜华矢与绽发的暴击率 +20%',
  a4: '在爆发领域内，冰元素伤害 +20%',
  c1: '命中前敌人冰抗已降低 15%',
  superconduct: '此前已触发超导，敌人物抗 −40%',
  arrowHits: '关闭后，二段蓄力只计算绽发',
  weakspot: '命中要害时，瞄准射击必定暴击',
  bloomWeakspot: '只影响绽发的暴击判定',
  bloomPyro: '绽发也触发融化',
  bloomElectro: '绽发也触发超导',
};
function compute(t) {
  const counts = weaponCounts(build.value.weaponId, t.stacks);
  const b = { ...build.value, sharedBuffs: t.shared, equipmentBuffs: t.equipment };
  const p = equipmentParty(t),
    enemy = t.enemy;
  const sh = sharedBuffControls(b, enemy),
    gear = equipmentBuffControls(b, p);
  const sv = buffValues(sh, t.shared),
    ev = buffValues(gear, t.equipment);
  const r = fullBuffDamage(b, enemy, b, p, undefined, { weaponParty: counts, substats: substats.value });
  if (r.errors.length) return { errors: r.errors };
  const layers = passiveBreakdown(weapon.value, b.refinement, ev, counts ?? p, r.panel.em, !!sv.arrowHits);
  return {
    p,
    sv,
    ev,
    r,
    rows: damageGroups(r, !!sv.arrowHits),
    controls: sh.flatMap((g) => g.items),
    suits: gear.filter((g) => !g.weapon).sort((a, b) => b.count - a.count),
    gear: gear.find((g) => g.weapon) ?? { items: [], note: '' },
    layers,
  };
}
const result = computed(() => compute(s.now));
const rows = computed(() => {
  const ks = s.mode === 'main' ? ['charged', 'skill', 'burst'] : s.mode === 'normal' ? normalMap[s.sub] : [s.mode];
  return ks.map((key) => result.value.rows.find((g) => g.key === key));
});
const kinds = computed(() => [...new Set(result.value.rows.flatMap((g) => g.rows.map((r) => r.kind)))]);
const controlsByKey = (keys) => keys.flatMap((key) => result.value.controls.filter((c) => c.key === key));
const switches = computed(() =>
  controlsByKey(
    {
      actor: ['a1', 'a4', 'c1', 'c4'],
      reaction: ['bloomPyro', 'bloomElectro', 'superconduct'],
    }[s.cat] || []
  )
);
const hitConditions = computed(() => controlsByKey(['arrowHits', 'weakspot', 'bloomWeakspot']));
const fields = [
  { key: 'level', label: '敌人等级', options: enemyLevels.map((x) => x.level) },
  ...enemyResistanceFields,
];
const partyText = computed(() =>
  result.value.p.resonance.effects
    .map(
      (e) =>
        e.name +
        (e.bonuses?.atkPct
          ? ' · 攻击力 +25%'
          : e.bonuses?.hpPct
          ? ' · 生命值 +25%'
          : e.bonuses?.em
          ? ' · 元素精通 +50'
          : e.note
          ? ' · ' + e.note
          : '')
    )
    .join('，')
);
const weaponSummary = computed(
  () => weapon.value.name + ' · Lv.' + bowRank.value.key + ' · 精炼 ' + build.value.refinement + ' 阶'
);

function chooseMode(e) {
  s.mode = e.target.value;
  s.sub = 'normal';
}
</script>

<template>
  <article class="damage-single" :aria-label="'甘雨伤害计算 · ' + initial.name">
    <div v-if="result.errors" role="alert">
      {{ result.errors.join(' ') }}<button type="button" @click="adjust('reset')">恢复默认</button>
    </div>
    <template v-else>
      <section class="box profile" aria-label="角色基础面板">
        <div class="summary">
          <img class="portrait" alt="" :src="imageUrl('/images/entries/characters-10000037.png', 'webp')" />
          <span class="name"
            ><b>甘雨</b
            ><span>Lv.{{ build.level }}{{ rank.promoted ? '+' : '' }} · {{ build.constellation }} 命</span></span
          >
          <button
            type="button"
            class="profile-weapon"
            aria-haspopup="dialog"
            :aria-label="'更换武器，当前' + weaponSummary"
            :title="weaponSummary"
            @click="weaponEditor.openChooser()"
          >
            <img :src="imageUrl(weapon.image, 'webp')" :data-rarity="weapon.rarity" alt="" />
            <span aria-live="polite">{{ weapon.name }}</span>
          </button>
          <span class="talents">
            <span v-for="t of talents" :key="t.key" class="talent">
              <img :src="imageUrl('/images/assets/' + t.img + '.png', 'webp')" alt="" /><span
                >{{ t.label }} <b>{{ t.level }}</b></span
              >
            </span>
          </span>
        </div>
        <dl class="stats">
          <div v-for="[label, value] of stats" :key="label">
            <dt>{{ label }}</dt>
            <dd>{{ value }}</dd>
          </div>
        </dl>
      </section>
      <section class="box report" aria-label="伤害明细">
        <div class="heading">
          <h3>伤害明细</h3>
          <span v-for="kind of kinds" :key="kind" :class="['kind', { phys: kind === '物伤' }]">{{ kind }}</span>
          <span v-if="simOn" class="sim-tag">模拟中</span>
          <label class="choose"
            ><span>{{ modes[s.mode] }}</span
            ><svg viewBox="0 0 24 24"><path d="m6 9 6 6 6-6" /></svg
            ><select aria-label="攻击方式" :value="s.mode" @change="chooseMode">
              <option v-for="(name, k) in modes" :key="k" :value="k">{{ name }}</option>
            </select></label
          >
        </div>
        <div
          v-if="s.mode === 'normal'"
          class="sub"
          role="group"
          aria-label="普通攻击类型"
          :style="{ '--segment': Object.keys(subs).indexOf(s.sub) }"
        >
          <button v-for="(name, k) in subs" :key="k" type="button" :aria-pressed="s.sub === k" @click="s.sub = k">
            {{ name }}
          </button>
        </div>
        <table aria-label="甘雨伤害明细" aria-live="polite">
          <colgroup>
            <col style="width: 21%" />
            <col style="width: 29%" />
            <col style="width: 25%" />
            <col style="width: 25%" />
          </colgroup>
          <thead>
            <tr>
              <th>攻击方式</th>
              <th>伤害项</th>
              <th>期望伤害</th>
              <th>暴击伤害</th>
            </tr>
          </thead>
          <tbody v-for="g of rows" :key="g.key">
            <tr v-for="(r, i) of g.rows" :key="r.id" :class="{ total: r.total, phys: r.kind === '物伤' }">
              <th v-if="!i" scope="rowgroup" :rowspan="g.rows.length">{{ g.title }}</th>
              <th scope="row">
                {{ r.id === 'arrow' && r.missed ? '霜华矢未中' : r.total && r.tag ? r.tag : r.label
                }}<small v-if="r.reaction && !r.missed">{{ r.reactionLabel }}伤害</small>
              </th>
              <td v-for="k of ['expected', 'crit']" :key="k">
                {{ r.missed ? '—' : fmt(r[k]) }}<small v-if="r.reaction && !r.missed">+{{ fmt(r.reaction) }}</small>
              </td>
            </tr>
          </tbody>
        </table>
      </section>
      <section class="box editor" aria-label="调整 Buff">
        <div class="heading">
          <h3>调整 Buff</h3>
          <span v-if="simOn" class="sim-tag">模拟中</span>
          <slot />
          <button :disabled="unchanged" @click="adjust('reset')">恢复默认</button>
        </div>
        <div class="categories" role="group" aria-label="Buff 分类">
          <button
            v-for="[key, title, path] of sections"
            :key="key"
            :aria-pressed="s.cat === key"
            @click="s.cat = key"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="path" /></svg><span>{{ title }}</span>
          </button>
        </div>
        <div class="settings" :data-cat="s.cat">
          <template v-if="s.cat === 'actor'">
            <div class="growth" role="group" aria-label="角色等级、命座与天赋">
              <label class="pick">
                <span>角色等级</span>
                <strong
                  >{{ rank.level }}<i>/{{ rank.max }}</i></strong
                >
                <select
                  aria-label="角色等级与突破"
                  :value="s.now.actor.rank"
                  @change="adjust('actor', 'rank', $event.target.value)"
                >
                  <optgroup v-for="g of levelGroups" :key="g.name" :label="g.name">
                    <option v-for="l of g.items" :value="l.key" :key="l.key">
                      Lv.{{ l.key
                      }}{{ l.promoted ? ' · 已突破' : l.level === l.max && l.ascension < 6 ? ' · 未突破' : '' }}
                    </option>
                  </optgroup>
                </select>
              </label>
              <label class="pick">
                <span>命座</span>
                <strong>{{ build.constellation }}<i> 命</i></strong>
                <select
                  aria-label="角色命座"
                  :value="build.constellation"
                  @change="adjust('actor', 'constellation', +$event.target.value)"
                >
                  <option v-for="i of 7" :key="i" :value="i - 1">{{ i - 1 }} 命</option>
                </select>
              </label>
              <label v-for="t of talents" :key="t.key" class="pick">
                <span>{{ t.label }}</span>
                <strong>{{ t.level }}</strong>
                <select
                  :aria-label="t.label + '天赋等级'"
                  :value="t.level"
                  @change="adjust('actor', t.key, +$event.target.value)"
                >
                  <option v-for="i of talentTableMax[t.key]" :key="i" :value="i">{{ i }} 级</option>
                </select>
              </label>
            </div>
            <p v-if="!switches.length" class="no-buffs">当前等级和命座尚未解锁角色增益</p>
          </template>

          <DamageWeapon
            ref="weaponEditor"
            :active="s.cat === 'weapon'"
            :weapon="weapon"
            :bow-rank="bowRank"
            :bow-groups="bowGroups"
            :refinement="build.refinement"
            :stacks="s.now.stacks"
            :result="result"
            @change="adjust"
          />
          <DamageArtifacts
            v-if="s.cat === 'artifact'"
            :wearing="wearing"
            :suits="result.suits"
            :values="result.ev"
            @change="adjust"
          />
          <DamageRolls v-if="s.cat === 'sim'" :enabled="s.now.sim.on" :sim-rows="simRows" @change="adjust" />
          <template v-if="s.cat === 'party'">
            <div class="line setname"><b>队友元素</b><small>甘雨 · 冰元素</small></div>
            <div class="members" role="group" aria-label="队友元素">
              <label v-for="(type, i) in s.now.partyElements" :key="i"
                >队友 {{ i + 1
                }}<select
                  :aria-label="'队友 ' + (i + 1) + ' 元素'"
                  :class="{ vacant: !type }"
                  :value="type"
                  @change="adjust('partyElements', i, $event.target.value)"
                >
                  <option value="">未选择</option>
                  <option v-for="el in partyElementTypes" :key="el">{{ el }}</option>
                </select></label
              >
            </div>
            <p aria-live="polite">
              {{ partyText || (result.p.count === 3 ? '未触发元素共鸣' : '满编后计算元素共鸣') }}
            </p>
          </template>
          <template v-if="s.cat === 'reaction'">
            <label class="setting"
              ><span><b>命中前附着</b><small>决定本次攻击的元素反应</small></span
              ><select
                aria-label="命中前附着"
                :value="s.now.enemy.aura"
                @change="adjust('enemy', 'aura', $event.target.value)"
              >
                <option v-for="(v, k) in auras" :value="k">{{ v }}</option>
              </select></label
            >
          </template>
          <div v-if="s.cat === 'enemy'" class="members enemy-values" role="group" aria-label="敌人属性">
            <label v-for="f of fields" :key="f.key"
              >{{ f.label }}
              <select
                :aria-label="f.label"
                :value="s.now.enemy[f.key]"
                @change="adjust('enemy', f.key, Number($event.target.value))"
              >
                <option v-for="v of f.options" :key="v" :value="v">
                  {{ f.key === 'level' ? 'Lv.' + v : v + '%' }}
                </option>
              </select>
            </label>
          </div>
          <label v-for="c of switches" :key="c.key" class="setting">
            <img
              v-if="s.cat === 'actor'"
              :src="imageUrl('/images/assets/' + actorPics[c.key] + '.png', 'webp')"
              alt=""
            />
            <span
              ><b>{{ c.label }}</b
              ><small>{{ hints[c.key] || c.hint }}</small></span
            >
            <select
              v-if="c.key === 'c4'"
              aria-label="西狩层数"
              :value="result.sv.c4"
              @change="adjust('shared', 'c4', +$event.target.value)"
            >
              <option v-for="i of c.max + 1" :key="i" :value="i - 1">{{ i - 1 }} 层 · +{{ (i - 1) * 5 }}%</option>
            </select>
            <input
              v-else
              type="checkbox"
              role="switch"
              :aria-label="c.label"
              :checked="!!result.sv[c.key]"
              @change="adjust('shared', c.key, +$event.target.checked)"
            />
          </label>
          <section
            v-if="s.cat === 'actor' && hitConditions.length"
            class="hit-conditions"
            aria-labelledby="hit-title"
          >
            <h4 id="hit-title">攻击条件</h4>
            <label v-for="c in hitConditions" :key="c.key" class="setting">
              <span
                ><b>{{ c.label }}</b
                ><small>{{ hints[c.key] || c.hint }}</small></span
              >
              <input
                type="checkbox"
                role="switch"
                :aria-label="c.label"
                :checked="!!result.sv[c.key]"
                @change="adjust('shared', c.key, +$event.target.checked)"
              />
            </label>
          </section>
        </div>
      </section>
    </template>
  </article>
</template>
