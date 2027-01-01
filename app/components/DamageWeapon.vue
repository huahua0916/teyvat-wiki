<script setup>
import DamageConditionList from './DamageConditionList.vue';
import { weaponGroups as passiveGroups } from '~/calculator/damage/config/weapons/groups';
import { ref, computed, nextTick, watch } from 'vue';
import { weaponById } from '~/calculator/ganyu/combat.js';
import { formatDamage as fmt } from '~/calculator/ganyu/damage-report';
import { passiveLayout } from '~/calculator/ganyu/damage-weapon.js';
import { previewWeapon, weaponLayout as characterLayout } from '~/calculator/damage/weapon-view';

const props = defineProps({
  active: Boolean,
  profile: Object,
  build: Object,
  weapon: Object,
  bowRank: Object,
  bowOptions: Array,
  refinement: Number,
  stacks: Object,
  result: Object,
  base: Object,
  previous: Object,
});
const emit = defineEmits(['change']);
const imageUrl = usePublicImageUrl();
const pct = (n) => (n * 100).toFixed(1) + '%';
const weaponGroups = computed(() => {
  const compatible = props.profile?.weapons ?? [...weaponById.values()];
  return [5, 4, 3, 2, 1]
    .map((rarity) => ({ rarity, items: compatible.filter((w) => w.rarity === rarity) }))
    .filter((g) => g.items.length);
});
const statLabels = {
  CRITICAL: '暴击率',
  ATTACK_PERCENT: '攻击力',
  CRITICAL_HURT: '暴击伤害',
  CHARGE_EFFICIENCY: '元素充能效率',
  ELEMENT_MASTERY: '元素精通',
  HP_PERCENT: '生命值',
  PHYSICAL_ADD_HURT: '物理伤害加成',
  DEFENSE_PERCENT: '防御力',
};
function statsAtRank(w, rank) {
  if (props.profile) return previewWeapon(w, rank);
  const state = w.states.find((x) => x.level === rank.level && x.ascension === rank.ascension) ?? w.states.at(-1);
  const stat = w.stat.replace('FIGHT_PROP_', '');
  return {
    atk: fmt(state.attack),
    label: statLabels[stat],
    bonus: stat === 'ELEMENT_MASTERY' ? fmt(state.specialized) : pct(state.specialized),
  };
}
const bowStats = computed(() => statsAtRank(props.weapon, props.bowRank));
const weaponStats = computed(() => {
  const { atk, label, bonus } = bowStats.value;
  const rows = [{ label: '基础攻击力', value: atk }];
  if (label) rows.push({ label, value: '+' + bonus });
  return rows;
});
const previewGroups = computed(() => {
  const desired = props.bowRank;
  return weaponGroups.value.map((g) => ({
    ...g,
    items: g.items.map((w) => {
      const st = statsAtRank(w, desired);
      const label = { 元素充能效率: '充能效率', 物理伤害加成: '物伤加成' }[st.label] || st.label;
      const info = label ? label + ' +' + st.bonus : '基础攻击力 ' + st.atk;
      const sameName = g.items.some(other => other.id !== w.id && other.name === w.name);
      return {
        id: w.id,
        name: w.name,
        image: w.image,
        info,
        accessibleName: sameName ? w.name + '，' + info : w.name,
      };
    }),
  }));
});
const editingEnergy = ref(false),
  energyDraft = ref(''),
  energyInput = ref(null);
const energyRow = computed(() => weaponLayout.value.fields.find(row => row.energy));
const energyInvalid = computed(() => {
  const row = energyRow.value;
  const n = Number(energyDraft.value);
  return !row || !/^\d+$/.test(energyDraft.value) || n < row.min || n > row.max;
});
function editControl(row, raw) {
  if (raw === 'custom') {
    editingEnergy.value = true;
    energyDraft.value = String(row.value);
    nextTick(() => {
      energyInput.value?.focus();
      energyInput.value?.select();
    });
    return;
  }
  const chosen = row.options.find((o) => o.n === Number(raw));
  if (!chosen || row.locked || chosen.disabled) return;
  editingEnergy.value = false;
  emit('change', row.source, row.key, chosen.n);
}
function commitEnergy() {
  if (!editingEnergy.value || energyInvalid.value) return;
  editingEnergy.value = false;
  const { source, key } = energyRow.value;
  emit('change', source, key, Number(energyDraft.value));
}
function editAmount(row, event) {
  const field = event.target;
  const n = Number.isFinite(field.valueAsNumber) ? Math.trunc(field.valueAsNumber) : row.value;
  const value = Math.min(row.max, Math.max(row.min, n));
  field.value = String(value);
  if (value !== row.value) emit('change', 'equipment', row.key, value);
}
const weaponLayout = computed(() => props.profile
  ? characterLayout(props.weapon, props.result)
  : passiveLayout(props.weapon, props.refinement, props.stacks, props.result));
watch(
  () => [props.active, props.weapon.id],
  () => {
    editingEnergy.value = false;
  }
);
const passiveFootnote = computed(
  () => weaponLayout.value.fields.some(f => f.limit != null)
    ? '两类队友合计最多 3 人'
    : !props.profile && ({
      15435: '两种增益合计最多 3 层',
      15437: '甘雨当前的攻击不含星烁反应伤害',
      15516: '甘雨当前的攻击不含岩伤或月结晶伤害',
    }[props.weapon.id])
);

const passiveText = computed(() => props.weapon.refinements[props.refinement - 1] || '该武器没有精炼特效。');
const choosing = ref(false);
const bowScroll = ref();
async function openChooser() {
  choosing.value = true;
  await nextTick();
  const current = bowScroll.value?.querySelector('[aria-pressed="true"]');
  current?.focus({ preventScroll: true });
  current?.scrollIntoView({ block: 'nearest' });
}
defineExpose({ openChooser });
function equip(id) {
  if (props.weapon.id !== id) emit('change', 'bow', 'id', id);
  choosing.value = false;
}
</script>

<template>
  <section v-if="active" class="weapon-sheet" aria-label="武器与被动设置">
    <div class="growth loadout" role="group" aria-label="武器选择、等级与精炼">
      <button
        type="button"
        class="pick bow-name" :data-edited="weapon.id!==base.bow.id"
        aria-label="选择武器"
        aria-haspopup="dialog"
        :aria-expanded="choosing"
        @click="openChooser"
      >
        <span class="bow-art">
          <img :src="imageUrl(weapon.image, 'webp')" :data-rarity="weapon.rarity" alt="" />
          <span class="stars" :aria-label="weapon.rarity + ' 星'">{{ '★'.repeat(weapon.rarity) }}</span>
        </span>
        <strong>{{ weapon.name }}</strong>
      </button>
      <AppSelect compact fit-options search-mode="off" label="武器等级与突破" :data-edited="bowRank.key!==base.bow.rank" :min-menu-width="196"
        :model-value="bowRank.key" :options="bowOptions" @change="$emit('change', 'bow', 'rank', $event)">
        Lv.{{ bowRank.level }}{{ bowRank.promoted ? '+' : '' }}
      </AppSelect>
      <AppSelect compact fit-options search-mode="off" label="精炼等级" :data-edited="refinement!==base.bow.refinement" :disabled="weapon.maxRefinement === 1"
        :model-value="refinement"
        :options="Array.from({ length: weapon.maxRefinement }, (_, i) => ({ value: i + 1, label: '精炼 ' + (i + 1) + ' 阶' }))"
        @change="$emit('change', 'bow', 'refinement', $event)">
        精炼 {{ refinement }}
      </AppSelect>
      <dl class="bow-stats" aria-label="武器属性" aria-live="polite" aria-atomic="true">
        <div v-for="st of weaponStats" :key="st.label">
          <dt>{{ st.label }}</dt>
          <dd>{{ st.value }}</dd>
        </div>
      </dl>
    </div>
    <div class="bow-effects" :key="weapon.id">
      <div v-if="weaponLayout.fixed.length || weaponLayout.fixedBasis.length" class="fixed-benefits effect-pair buff-values" role="group"
        aria-label="常驻被动" aria-live="polite">
        <small class="passive-kind">常驻</small>
        <span v-for="([label, value], index) of weaponLayout.fixed" :key="label + index"
          >{{ label }} <strong>{{ value }}</strong></span
        >
        <small v-for="line in weaponLayout.fixedBasis" :key="line" class="weapon-basis">{{ line }}</small>
      </div>
      <DamageConditionList :rows="weaponLayout.fields" :links="passiveGroups">
        <template #default="{ row, sub, expanded }">
          <label class="buff-field" :data-edited="row.value!==((row.source==='stacks'?base.stacks:previous)[row.key] ?? row.min)" :class="{ 'simple-tier': !expanded && row.benefits.length }" :data-key="row.key">
            <span class="buff-copy">
              <b>{{ sub?.label ?? row.label }}</b>
              <span class="buff-values" v-if="!expanded && row.benefits.length" role="group" :aria-label="row.label + '的增益'"
                aria-live="polite" aria-atomic="true">
                <span v-for="[name, value] of row.benefits" :key="name"
                  >{{ name }} <strong>{{ value }}</strong></span
                >
              </span>
              <small v-if="(sub?.hint ?? row.hint) || row.basis.length">
                {{ sub?.hint ?? row.hint }}
                <span v-for="line in row.basis" :key="line" class="weapon-basis">{{ line }}</span>
              </small>
            </span>
            <input v-if="profile && result.scene.fullBuffs && row.max === 1 && !row.choices && !row.min"
              type="checkbox" class="buff-pick" role="switch" :aria-label="row.label" :checked="!!row.value" :disabled="row.locked"
              @change="editControl(row, +$event.target.checked)" />
            <span v-else-if="row.numeric" class="buff-pick energy-edit">
              <input type="number" inputmode="numeric" :aria-label="row.label" :value="row.value"
                :min="row.min" :max="row.max" step="1" @change="editAmount(row, $event)" />
            </span>
            <AppSelect v-else class="buff-pick" compact fit-options search-mode="off" :label="row.label"
              :model-value="row.energy && editingEnergy ? 'custom' : row.value"
              :disabled="row.locked" :options="row.options.map(o => ({ value: o.n, label: o.text, disabled: o.disabled }))"
              @change="editControl(row, $event)" />
          </label>
        </template>
        <template #benefits="{ rows }">
          <div v-if="rows.some(row => row.benefits.length)" class="group-buffs buff-values" aria-live="polite">
            <template v-for="row in rows" :key="row.key">
              <span v-for="[name, value] of row.benefits" :key="name" :data-benefit="row.key">
                {{ name }} <strong>{{ value }}</strong>
              </span>
            </template>
          </div>
        </template>
      </DamageConditionList>
      <div v-if="energyRow && editingEnergy" class="energy-edit">
        <label
          >自定义总能量
          <input
            ref="energyInput"
            type="number"
            inputmode="numeric"
            :min="energyRow.min"
            :max="energyRow.max"
            step="1"
            :value="energyDraft"
            @input="energyDraft = $event.target.value"
            @blur="commitEnergy"
            @keydown.enter.prevent="commitEnergy"
            @keydown.esc.prevent="editingEnergy = false"
            :aria-invalid="energyInvalid"
        /></label>
        <small v-if="energyInvalid" role="alert">请输入 {{ energyRow.min }} 至 {{ energyRow.max }} 之间的整数</small>
      </div>
      <div
        v-if="weaponLayout.totals.length || weaponLayout.totalBasis.length"
        class="effect-pair buff-values" role="group" aria-label="条件被动"
        :class="{ three: weaponLayout.totals.length === 3 }"
        aria-live="polite"
      >
        <span v-for="([label, value], index) of weaponLayout.totals" :key="label + index"
          >{{ label }} <strong>{{ value }}</strong></span
        >
        <small v-for="line in weaponLayout.totalBasis" :key="line" class="weapon-basis">{{ line }}</small>
      </div>
      <p v-if="weaponLayout.note" class="gear-note" aria-live="polite">{{ weaponLayout.note }}</p>
      <small v-if="passiveFootnote" class="buff-note">{{ passiveFootnote }}</small>
      <small v-if="weaponLayout.fields.some(f=>f.manual || f.source==='stacks')" class="passive-note">被动按此处设置计算，与队伍和共鸣独立</small>
      <h3 class="passive-label">{{ weapon.passiveName || '基础武器' }}</h3>
      <p class="bow-desc skill-description">
        <ScalingText
          kind="refinement"
          :value="passiveText"
          :variants="weapon.refinements"
          :context="weapon.id"
          :show-direction="false"
          rich
          :description-terms="weapon.id === 15415 ? [{ text: '仅在以下平台生效：', tone: 'cryo' }] : undefined"
        />
      </p>
    </div>
  </section>
  <DamageDialog v-if="choosing" label="bow-pick-title" @dismiss="choosing = false"
    ><section class="bow-dialog">
      <header class="picker-title">
        <h2 id="bow-pick-title">选择武器</h2>
        <button type="button" class="picker-close" aria-label="关闭武器选择" @click="choosing = false">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M6 18 18 6" /></svg>
        </button>
      </header>
      <div class="bow-scroll" ref="bowScroll">
        <section
          v-for="group of previewGroups"
          :key="group.rarity"
          :data-rarity="group.rarity"
          :aria-label="group.rarity + ' 星' + (profile?.character.weaponType || '弓')"
          class="bow-tier"
        >
          <div class="tier-head">
            <span aria-hidden="true">{{ '★'.repeat(group.rarity) }}</span
            ><span>{{ group.items.length }} 把</span>
          </div>
          <div class="bow-grid">
            <button
              class="bow-choice"
              v-for="w of group.items"
              :key="w.id"
              type="button"
              :aria-label="w.accessibleName"
              :aria-pressed="weapon.id === w.id"
              @click="equip(w.id)"
            >
              <img alt="" :src="imageUrl(w.image, 'webp')" loading="lazy" />
              <span
                ><b>{{ w.name }}</b
                ><small>{{ w.info }}</small></span
              >
              <span class="chosen" v-if="weapon.id === w.id"
                ><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4.5 4.5L19 7" /></svg
              ></span>
            </button>
          </div>
        </section>
      </div></section
  ></DamageDialog>
</template>

<style scoped>
.weapon-sheet .bow-effects .effect-pair:has(.weapon-basis) {
  flex-wrap: wrap;
}
.bow-effects .weapon-basis {
  display: block;
  flex-basis: 100%;
  min-width: 0;
  color: var(--body);
  font-size: 11.5px;
  font-weight: 500;
  line-height: 16px;
  white-space: normal;
  text-wrap: pretty;
  font-variant-numeric: tabular-nums;
}
</style>
