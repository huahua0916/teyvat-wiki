<script setup>
import { ref, computed } from 'vue';
import { ascensionRanges, talentTableMax } from '~/calculator/engine';
import {
  weaponById,
  auras,
  enemyLevels,
  enemyResistanceFields,
  partyElementTypes,
} from '~/calculator/ganyu/combat.js';
import { useSingleSession } from '~/calculator/ganyu/use-single-session.js';
import { metrics, moonOptions, resetTitles, reactionKeys } from '~/calculator/ganyu/single-report.js';
import { useDamageScroll } from '~/calculator/ganyu/use-damage-scroll.js';
import '~/calculator/ganyu/report.css';
import '~/calculator/ganyu/single.css';

const props = defineProps({ build: { type: Object, required: true }, setup: { type: Object, required: true } });
const emit = defineEmits(['update:setup']);
const imageUrl = usePublicImageUrl();
const weaponEditor = ref();

const {
  initial,
  now,
  reference,
  custom,
  category,
  sim,
  mode,
  sub,
  metric,
  absolute,
  modal,
  message,
  hasDraft,
  simRows,
  build,
  result,
  baseline,
  dirty,
  comparing,
  canReset,
  stats,
  hits,
  selected,
  chooseHit,
  gains,
  net,
  switchMode,
  editRoll,
  clearRolls,
  adjust,
  resetSection,
  restore,
  capture,
  resetAll,
  resetReference,
} = useSingleSession(props, emit);
const root = ref();
const detail = ref(null),
  stat = ref(null);
const activeTab = computed(() => (sim.value ? 'sim' : category.value));
useDamageScroll(root, activeTab);
const metricOptions = Object.entries(metrics).map(([value, label]) => ({ value, label }));
const environment = { party: '队友及元素共鸣', enemy: '敌人等级与抗性', reaction: '元素附着与反应条件' };
const moonSet = computed(() =>
  [...result.value.suits, ...baseline.value.suits].find(
    (g) => ['15041', '15042'].includes(g.set.id) && g.count >= 4
  )
);
const weapon = computed(() => weaponById.get(now.value.bow.id));
const basisName = computed(() => (custom.value ? '自定义基准' : '初始配置'));
const tabs = [
  ['配置调整', false],
  ['词条模拟', true],
];
const modalTitle = computed(
  () =>
    ({
      reset: '全部重置？',
      overwrite: '覆盖自定义基准？',
      reference: basisName.value,
      stat: stat.value?.label + '变化',
    }[modal.value])
);
const openDetail = (row) => {
  if (row) detail.value = row.id;
};
function selectDetail(id) {
  const row = hits.value.find((r) => r.id === id);
  chooseHit(row);
  openDetail(row);
}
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
function rankOptions(groups, maxAscension) {
  return groups.flatMap(({ name, items }) =>
    items.map((l) => ({
      group: name,
      value: l.key,
      label:
        'Lv.' +
        l.key +
        (l.promoted ? ' · 已突破' : l.level === l.max && l.ascension < maxAscension ? ' · 未突破' : ''),
    }))
  );
}
const actorOptions = rankOptions(levelGroups, 6);
const talentInfo = [
  ['normal', '普攻', 'Skill_A_02'],
  ['skill', '战技', 'Skill_S_Ganyu_01'],
  ['burst', '爆发', 'Skill_E_Ganyu_01_HD'],
];
const rank = computed(() => levels.find((l) => l.key === now.value.actor.rank));
const bowGroups = computed(() =>
  levelGroups
    .map((g) => ({
      ...g,
      items: g.items.filter((l) => l.level <= 90 && l.ascension <= weapon.value.maxAscension),
    }))
    .filter((g) => g.items.length)
);
const bowRank = computed(() => {
  const valid = bowGroups.value.flatMap((g) => g.items);
  return valid.find((l) => l.key === now.value.bow.rank) ?? valid[0];
});
const bowOptions = computed(() => rankOptions(bowGroups.value, weapon.value.maxAscension));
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
    'party',
    '队伍',
    'M15 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM6 20v-1a6 6 0 0 1 12 0v1M5.5 6a3 3 0 0 0 0 6M18.5 6a3 3 0 0 1 0 6M1.5 19a5 5 0 0 1 3.5-5M22.5 19a5 5 0 0 0-3.5-5',
  ],
  [
    'enemy',
    '敌人',
    'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0ZM12 1v5m0 12v5M1 12h5m12 0h5M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  ],
  [
    'reaction',
    '元素反应',
    'M10 3c.9 6.5 2 7.8 8 9-6 1-7.2 2.5-8 9-1.1-6.5-2-8-8-9 6-1.4 7-2.5 8-9ZM19 2v6m-3-3h6m-3 11v5m-2.5-2.5h5',
  ],
];
const modeOptions = [
  { value: 'main', label: '主要攻击' },
  { value: 'normal', label: '普通攻击' },
  { value: 'skill', label: '元素战技' },
  { value: 'burst', label: '元素爆发' },
];
const teamOptions = [
  { value: '', label: '未选择' },
  ...partyElementTypes.map((value) => ({ value, label: value })),
];
const auraOptions = Object.entries(auras).map(([value, label]) => ({ value, label }));
const subs = { normal: '普攻六段', aimed: '瞄准射击', plunge: '下落攻击' };
const hints = {
  a1: '霜华矢与绽发的暴击率 +20%',
  a4: '在爆发领域内，冰元素伤害 +20%',
  c1: '提前减冰抗 15%。关闭后，箭矢命中仍为绽发减抗',
  superconduct: '此前已触发超导，敌人物抗 −40%',
  arrowHits: '关闭后，二段蓄力只计算绽发',
  weakspot: '命中要害时，瞄准射击必定暴击',
  bloomWeakspot: '只影响绽发的暴击判定',
  bloomPyro: '绽发也触发融化',
  bloomElectro: '绽发也触发超导',
};
const controlsByKey = (keys) => keys.flatMap((key) => result.value.controls.filter((c) => c.key === key));
const switches = computed(() =>
  controlsByKey(
    {
      actor: ['a1', 'a4', 'c1', 'c4'],
      reaction: ['bloomPyro', 'bloomElectro', 'superconduct'],
    }[activeTab.value] || []
  )
);
const hitConditions = computed(() => controlsByKey(['arrowHits', 'weakspot', 'bloomWeakspot']));
const fields = [
  { key: 'level', label: '敌人等级', options: enemyLevels.map((x) => x.level) },
  ...enemyResistanceFields,
].map(({ key, label, options }) => ({
  key,
  label,
  options: options.map((value) => ({ value, label: key === 'level' ? 'Lv.' + value : value + '%' })),
}));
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
</script>
<template>
  <article ref="root" class="damage-single" :aria-label="'甘雨伤害计算 · ' + build.name">
    <div v-if="result.r.errors.length" role="alert">
      {{ result.r.errors.join(' ') }}<button @click="resetAll">恢复默认</button>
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
          <div v-for="item of stats" :key="item.key">
            <dt>{{ item.label }}</dt>
            <dd :class="item.tone">
              <button
                v-if="item.tone"
                class="stat-link"
                aria-haspopup="dialog"
                :aria-label="'查看' + item.label + '变化，' + item.value"
                @click="
                  stat = item;
                  modal = 'stat';
                "
              >
                {{ item.value }}
              </button>
              <template v-else>{{ item.value }}</template>
            </dd>
          </div>
        </dl>
      </section>
      <div class="work-panels">
        <div class="dock">
          <section class="box report" aria-label="伤害明细">
            <div class="heading">
              <h3>
                <button
                  class="details-heading"
                  aria-label="查看伤害计算详情"
                  @click="openDetail(sim ? selected : hits[0])"
                >
                  伤害明细<svg viewBox="0 0 24 24">
                    <path d="M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v5m0-9v.45" />
                  </svg>
                </button>
              </h3>
              <span class="kind">冰伤</span><span class="kind phys">物伤</span>
              <AppSelect
                class="choose"
                compact
                fit-options
                search-mode="off"
                label="攻击方式"
                v-model="mode"
                :options="modeOptions"
              />
              <AppSelect
                v-if="comparing"
                class="metric"
                compact
                fit-options
                search-mode="off"
                label="对比伤害类型"
                v-model="metric"
                :options="metricOptions"
                >{{ metrics[metric].slice(0, 2) }}<span class="metric-suffix">伤害</span></AppSelect
              >
            </div>
            <div
              v-if="mode === 'normal'"
              class="sub"
              role="group"
              aria-label="普通攻击类型"
              :style="{ '--segment': Object.keys(subs).indexOf(sub) }"
            >
              <button v-for="(name, k) in subs" :key="k" type="button" :aria-pressed="sub === k" @click="sub = k">
                {{ name }}
              </button>
            </div>

            <DamageHits
              :rows="hits"
              :sim="sim"
              :selected="selected"
              :view="mode === 'normal' ? sub : mode"
              :comparing="comparing"
              v-model:metric="metric"
              v-model:absolute="absolute"
              @choose="chooseHit"
              @detail="openDetail"
            />
          </section>
        </div>
        <section class="box editor" aria-label="配置调整与词条模拟">
          <div class="heading work-heading">
            <div role="group" class="work-options" aria-label="计算模式">
              <button
                v-for="[name, value] of tabs"
                :key="name"
                :aria-pressed="sim === value"
                @click="switchMode(value)"
              >
                {{ name }}<small v-if="value && !sim && hasDraft" class="draft-mark">草稿</small>
              </button>
            </div>
            <button v-if="sim" class="roll-tally" aria-label="查看模拟词条明细" @click="modal = 'ledger'">
              净变化 {{ net > 0 ? '+' : '' }}{{ net }} <span>›</span>
            </button>
            <template v-else>
              <button
                v-if="custom && !comparing"
                class="inspect-reference saved-reference"
                @click="modal = 'reference'"
              >
                <span>自定义基准</span> ›
              </button>
              <button v-if="dirty[category]" class="section-reset" @click="resetSection(category)">
                {{ resetTitles[category] }}
              </button>
              <button class="reset-everything" :disabled="!canReset" @click="modal = 'reset'">
                <svg viewBox="0 0 24 24"><path d="M3 11a9 9 0 1 1 2.4 7.2M3 4v7h7" /></svg>全部重置
              </button>
            </template>
          </div>
          <div v-if="!sim" class="categories" role="group" aria-label="配置分类">
            <button
              v-for="[key, title, path] of sections"
              :key="key"
              :aria-pressed="category === key"
              :data-edited="dirty[key] || (key === 'actor' && dirty.hit)"
              @click="category = key"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="path" /></svg><span>{{ title }}</span>
            </button>
          </div>
          <div class="settings" :data-cat="activeTab">
            <template v-if="activeTab === 'actor'">
              <div class="growth" role="group" aria-label="角色等级、命座与天赋">
                <label class="pick" :data-edited="now.actor.rank !== reference.actor.rank">
                  <span>角色等级</span>
                  <AppSelect
                    compact
                    fit-options
                    search-mode="off"
                    label="角色等级与突破"
                    :min-menu-width="196"
                    :model-value="now.actor.rank"
                    :options="actorOptions"
                    @change="adjust('actor', 'rank', $event)"
                  >
                    {{ rank.level }}<i>/{{ rank.max }}</i>
                  </AppSelect>
                </label>
                <label class="pick" :data-edited="now.actor.constellation !== reference.actor.constellation">
                  <span>命座</span>
                  <AppSelect
                    compact
                    fit-options
                    search-mode="off"
                    label="角色命座"
                    :model-value="build.constellation"
                    :options="Array.from({ length: 7 }, (_, value) => ({ value, label: value + ' 命' }))"
                    @change="adjust('actor', 'constellation', $event)"
                  >
                    {{ build.constellation }}<i>命</i>
                  </AppSelect>
                </label>
                <label
                  v-for="t of talents"
                  :key="t.key"
                  class="pick"
                  :data-edited="now.actor[t.key] !== reference.actor[t.key]"
                >
                  <span>{{ t.label }}</span>
                  <AppSelect
                    compact
                    fit-options
                    search-mode="off"
                    :label="t.label + '天赋等级'"
                    :model-value="t.level"
                    :options="
                      Array.from({ length: talentTableMax[t.key] }, (_, i) => ({
                        value: i + 1,
                        label: i + 1 + ' 级',
                      }))
                    "
                    @change="adjust('actor', t.key, $event)"
                    >{{ t.level }}</AppSelect
                  >
                </label>
              </div>
              <p v-if="!switches.length" class="no-buffs">当前等级和命座尚未解锁角色增益</p>
            </template>

            <DamageWeapon
              ref="weaponEditor"
              :active="activeTab === 'weapon'"
              :weapon="weapon"
              :bow-rank="bowRank"
              :bow-options="bowOptions"
              :refinement="build.refinement"
              :stacks="now.stacks"
              :base="reference"
              :previous="baseline.ev"
              :result="result"
              @change="adjust"
            />
            <DamageArtifacts
              v-if="activeTab === 'artifact'"
              :wearing="now.relics"
              :changed="dirty.pieces"
              :previous="baseline.ev"
              :suits="result.suits"
              :values="result.ev"
              @change="adjust"
            />
            <button
              v-if="activeTab === 'artifact' && moonSet && result.suits.includes(moonSet)"
              class="trait-jump"
              @click="category = 'party'"
            >
              队伍月兆 · {{ moonOptions[now.partyTraits.moon] }} ›
            </button>
            <DamageRolls
              v-if="sim"
              :rows="simRows"
              :stats="stats"
              :gains="gains"
              :selected="selected"
              :metric="metric"
              :ledger="modal === 'ledger'"
              @close="modal = ''"
              @edit="editRoll"
              @clear="clearRolls"
              @detail="openDetail"
            />
            <template v-if="activeTab === 'party'">
              <div class="line setname"><b>队友元素</b><small>甘雨 · 冰元素</small></div>
              <div class="members" role="group" aria-label="队友元素">
                <label
                  v-for="(type, i) in now.partyElements"
                  :data-edited="type !== initial.partyElements[i]"
                  :key="i"
                >
                  队友 {{ i + 1 }}
                  <AppSelect
                    compact
                    fit-options
                    search-mode="off"
                    :label="'队友 ' + (i + 1) + ' 元素'"
                    :class="{ vacant: !type }"
                    :model-value="type"
                    :options="teamOptions"
                    @change="adjust('partyElements', i, $event)"
                  />
                </label>
              </div>
              <p aria-live="polite">
                {{ partyText || (result.p.count === 3 ? '未触发元素共鸣' : '满编后计算元素共鸣') }}
              </p>
              <label
                v-if="moonSet"
                class="setting team-trait"
                :data-edited="now.partyTraits.moon !== initial.partyTraits.moon"
              >
                <span
                  ><b>队伍月兆</b
                  ><small>{{ result.p.count ? '用于' + moonSet.title + '四件套' : '先选择队友元素' }}</small></span
                >
                <AppSelect
                  compact
                  fit-options
                  search-mode="off"
                  label="队伍月兆"
                  :disabled="!result.p.count"
                  :options="moonOptions.slice(0, result.p.count + 1).map((label, value) => ({ label, value }))"
                  :model-value="now.partyTraits.moon"
                  @change="adjust('partyTraits', 'moon', $event)"
                />
              </label>
            </template>
            <template v-if="activeTab === 'reaction'">
              <label class="setting" :data-edited="now.enemy.aura !== initial.enemy.aura">
                <span><b>命中前附着</b><small>决定本次攻击的元素反应</small></span>
                <AppSelect
                  compact
                  fit-options
                  search-mode="off"
                  label="命中前附着"
                  :model-value="now.enemy.aura"
                  :options="auraOptions"
                  @change="adjust('enemy', 'aura', $event)"
                />
              </label>
            </template>
            <div v-if="activeTab === 'enemy'" class="members enemy-values" role="group" aria-label="敌人属性">
              <label v-for="f of fields" :key="f.key" :data-edited="now.enemy[f.key] !== initial.enemy[f.key]">
                {{ f.label }}
                <AppSelect
                  compact
                  fit-options
                  search-mode="off"
                  :label="f.label"
                  :model-value="now.enemy[f.key]"
                  :options="f.options"
                  @change="adjust('enemy', f.key, $event)"
                />
              </label>
            </div>
            <label
              v-for="c of switches"
              :key="c.key"
              class="setting"
              :data-edited="
                reactionKeys.includes(c.key) ? dirty.changed(c.key) : result.sv[c.key] !== baseline.sv[c.key]
              "
            >
              <img
                v-if="activeTab === 'actor'"
                :src="imageUrl('/images/assets/' + actorPics[c.key] + '.png', 'webp')"
                alt=""
              />
              <span
                ><b>{{ c.label }}</b
                ><small>{{ hints[c.key] || c.hint }}</small></span
              >
              <AppSelect
                v-if="c.key === 'c4'"
                compact
                fit-options
                search-mode="off"
                label="西狩层数"
                :model-value="result.sv.c4"
                :options="
                  Array.from({ length: c.max + 1 }, (_, value) => ({
                    value,
                    label: value + ' 层 · +' + value * 5 + '%',
                  }))
                "
                @change="adjust('shared', 'c4', $event)"
              />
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
              v-if="activeTab === 'actor' && hitConditions.length"
              class="hit-conditions"
              aria-labelledby="hit-title"
            >
              <h4 id="hit-title">
                攻击条件<span class="share-badge">基准与当前配装共用</span
                ><button v-if="dirty.hit" @click="resetSection('hit')">重置</button>
              </h4>
              <label v-for="c in hitConditions" :data-edited="dirty.changed(c.key)" :key="c.key" class="setting">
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

            <p v-if="activeTab === 'reaction'" class="reaction-tip">各伤害项按对应的命中条件独立计算。</p>
            <p v-if="environment[activeTab]" class="environment-note">
              <svg viewBox="0 0 24 24">
                <path
                  d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71m2.25 5.82a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"
                /></svg
              >基准与当前配装共用{{ environment[activeTab] }}
            </p>
          </div>
          <div v-if="!sim && comparing" class="compare-tools" role="group" aria-label="配装对比基准">
            <button class="inspect-reference" @click="modal = 'reference'">
              <svg viewBox="0 0 24 24"><path d="M5 21V4c6-5 8 5 15 0v10c-7 5-9-5-15 0" /></svg>{{ basisName }} ›
            </button>
            <button class="set-reference" @click="capture">
              <svg viewBox="0 0 24 24">
                <circle cx="12" cy="12" r="8" />
                <circle cx="12" cy="12" r="3" /></svg
              >设为基准
            </button>
            <button class="load-reference" @click="restore">
              <svg viewBox="0 0 24 24"><path d="M3.5 4v6h6M4 10a8.25 8.25 0 1 1 .8 6.2" /></svg>恢复基准
            </button>
          </div>
        </section>
      </div>
      <div class="atlas-toast" :class="{ show: message }" role="status">{{ message }}</div>
      <DamageModal
        v-if="modalTitle"
        :title="modalTitle"
        :class="modal === 'stat' ? 'delta-modal' : modal === 'reference' ? 'reference-dialog' : 'reset-dialog'"
        @close="modal = ''"
      >
        <DamageReference
          v-if="modal === 'reference'"
          :current="result"
          :base="baseline"
          :reference="reference"
          :now="now"
          :party-text="partyText"
        />
        <dl v-else-if="modal === 'stat'" class="stat-pair">
          <div>
            <dt>{{ sim ? '模拟前' : '基准' }}</dt>
            <dd>{{ stat.prior }}</dd>
          </div>
          <div>
            <dt>{{ sim ? '模拟后' : '当前' }}</dt>
            <dd>{{ stat.value }}</dd>
          </div>
          <div>
            <dt>差值</dt>
            <dd :class="stat.tone">{{ stat.diff }}</dd>
          </div>
        </dl>
        <template v-else
          ><p>
            {{
              modal === 'reset'
                ? '角色、装备和战斗环境将恢复到初始配置。模拟草稿和自定义基准将一并清除。'
                : '当前配装会替换上一次保存的基准。战斗环境和模拟草稿保持不变。'
            }}
          </p>
          <div class="reset-actions">
            <button autofocus @click="modal = ''">取消</button>
            <button class="confirm-all" @click="modal === 'reset' ? resetAll() : capture()">
              {{ modal === 'reset' ? '确认重置' : '确认覆盖' }}
            </button>
          </div></template
        >
        <template v-if="modal === 'reference' && custom" #footer
          ><div class="base-switch">
            <p>只更换对比基准，保留当前调整</p>
            <button @click="resetReference">使用初始配置作为基准</button>
          </div></template
        >
      </DamageModal>
      <DamageDetails
        v-if="detail"
        :key="detail"
        :rows="hits"
        :id="detail"
        :comparing="comparing"
        :sim="sim"
        :rolls="simRows"
        :enemy="now.enemy"
        @select="selectDetail"
        @close="detail = null"
      />
    </template>
  </article>
</template>
