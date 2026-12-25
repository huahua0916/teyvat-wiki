<script setup>
import { ref, computed, nextTick, watch } from 'vue';
import { weaponById } from '~/calculator/ganyu/combat.js';
import { formatDamage as fmt } from '~/calculator/ganyu/damage-report';
import { passiveLayout } from '~/calculator/ganyu/damage-weapon.js';

const props = defineProps({
  active: Boolean,
  weapon: Object,
  bowRank: Object,
  bowGroups: Array,
  refinement: Number,
  stacks: Object,
  result: Object,
});
const emit = defineEmits(['change']);
const imageUrl = usePublicImageUrl();
const expanded = ref(false);
const pct = (n) => (n * 100).toFixed(1) + '%';
const weaponGroups = [5, 4, 3, 2, 1]
  .map((rarity) => ({ rarity, items: [...weaponById.values()].filter((w) => w.rarity === rarity) }))
  .filter((g) => g.items.length);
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
  return weaponGroups.map((g) => ({
    ...g,
    items: g.items.map((w) => {
      const st = statsAtRank(w, desired);
      const label = { 元素充能效率: '充能效率', 物理伤害加成: '物伤加成' }[st.label] || st.label;
      return {
        id: w.id,
        name: w.name,
        image: w.image,
        info: label ? label + ' +' + st.bonus : '基础攻击力 ' + st.atk,
      };
    }),
  }));
});
const editingEnergy = ref(false),
  energyDraft = ref(''),
  energyInput = ref(null);
const energyInvalid = computed(
  () => !/^\d+$/.test(energyDraft.value) || Number(energyDraft.value) < 60 || Number(energyDraft.value) > 360
);
function editControl(row, e) {
  const raw = e.target.value;
  if (raw === 'custom') {
    editingEnergy.value = true;
    energyDraft.value = String(props.stacks.totalEnergy);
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
  emit('change', 'stacks', 'totalEnergy', Number(energyDraft.value));
}
const weaponLayout = computed(() => passiveLayout(props.weapon, props.refinement, props.stacks, props.result));
watch(
  () => [props.active, props.weapon.id],
  () => {
    expanded.value = false;
    editingEnergy.value = false;
  }
);
const passiveFootnote = computed(
  () =>
    ({
      15435: '两种增益合计最多 3 层',
      15437: '甘雨当前的攻击不含星烁反应伤害',
      15516: '甘雨当前的攻击不含岩伤或月结晶伤害',
    }[props.weapon.id])
);

const passiveTitle = computed(() =>
  props.weapon.passiveName ? '精炼 ' + props.refinement + ' 阶 · ' + props.weapon.passiveName : '基础武器'
);
const passiveText = computed(() => props.weapon.refinements[props.refinement - 1] || '该武器没有精炼特效。');
const hasDetails = computed(
  () => !!(weaponLayout.value.fields.length || weaponLayout.value.note || weaponLayout.value.totals.length)
);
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
  <template v-if="active">
    <div class="growth loadout" role="group" aria-label="武器选择、等级与精炼">
      <button
        type="button"
        class="pick bow-name"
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
      <label class="pick">
        <strong>Lv.{{ bowRank.level }}{{ bowRank.promoted ? '+' : '' }}</strong>
        <select
          aria-label="武器等级与突破"
          :key="weapon.maxAscension"
          :value="bowRank.key"
          @change="$emit('change', 'bow', 'rank', $event.target.value)"
        >
          <optgroup v-for="g of bowGroups" :key="g.name" :label="g.name">
            <option v-for="l of g.items" :value="l.key" :key="l.key">
              Lv.{{ l.key
              }}{{
                l.promoted ? ' · 已突破' : l.level === l.max && l.ascension < weapon.maxAscension ? ' · 未突破' : ''
              }}
            </option>
          </optgroup>
        </select>
      </label>
      <label class="pick" :class="{ fixed: weapon.maxRefinement === 1 }">
        <strong>精炼 {{ refinement }}</strong>
        <select
          aria-label="精炼等级"
          :disabled="weapon.maxRefinement === 1"
          :key="weapon.maxRefinement"
          :value="refinement"
          @change="$emit('change', 'bow', 'refinement', +$event.target.value)"
        >
          <option v-for="i of weapon.maxRefinement" :value="i" :key="i">精炼 {{ i }} 阶</option>
        </select>
      </label>
      <dl class="bow-stats" aria-label="武器属性" aria-live="polite" aria-atomic="true">
        <div v-for="st of weaponStats" :key="st.label">
          <dt>{{ st.label }}</dt>
          <dd>{{ st.value }}</dd>
        </div>
      </dl>
    </div>
    <div class="bow-effects" :key="weapon.id">
      <template v-for="row of weaponLayout.fields" :key="row.key">
        <label class="buff-field" :class="{ 'simple-tier': row.benefits.length }" :data-key="row.key">
          <span class="buff-copy">
            <b>{{ row.label }}</b>
            <span class="buff-values" v-if="row.benefits.length" aria-live="polite" aria-atomic="true">
              <span v-for="[name, value] of row.benefits" :key="name"
                >{{ name }} <strong>{{ value }}</strong></span
              >
            </span>
            <small v-if="row.hint">{{ row.hint }}</small>
          </span>
          <span class="buff-pick" :class="{ locked: row.locked }">
            <select
              :aria-label="row.label"
              :value="row.key === 'totalEnergy' && editingEnergy ? 'custom' : row.value"
              :disabled="row.locked"
              @change="editControl(row, $event)"
            >
              <option v-for="o of row.options" :key="o.n" :value="o.n" :disabled="o.disabled">{{ o.text }}</option>
            </select>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
          </span>
        </label>
      </template>
      <div v-if="weapon.id === 15416 && editingEnergy" class="energy-edit">
        <label
          >自定义总能量
          <input
            ref="energyInput"
            type="number"
            inputmode="numeric"
            min="60"
            max="360"
            step="1"
            :value="energyDraft"
            @input="energyDraft = $event.target.value"
            @blur="commitEnergy"
            @keydown.enter.prevent="commitEnergy"
            @keydown.esc.prevent="editingEnergy = false"
            :aria-invalid="energyInvalid"
        /></label>
        <small v-if="energyInvalid" role="alert">请输入 60 至 360 之间的整数</small>
      </div>
      <div
        v-if="weaponLayout.totals.length"
        class="effect-pair buff-values"
        :class="{ three: weaponLayout.totals.length === 3 }"
        aria-live="polite"
      >
        <span v-for="[label, value] of weaponLayout.totals" :key="label"
          >{{ label }} <strong>{{ value }}</strong></span
        >
      </div>
      <p v-if="weaponLayout.note" class="gear-note" aria-live="polite">{{ weaponLayout.note }}</p>
      <small v-if="passiveFootnote" class="buff-note">{{ passiveFootnote }}</small>
      <button
        v-if="passiveTitle && hasDetails"
        type="button"
        class="passive"
        :aria-controls="expanded ? 'bow-description-' + weapon.id : undefined"
        @click="expanded = !expanded"
        :aria-expanded="expanded"
        :aria-label="passiveTitle + ' · 武器被动详情'"
      >
        <b>{{ passiveTitle }}</b
        ><span
          >{{ expanded ? '收起详情' : '被动详情'
          }}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg
        ></span>
      </button>
      <h3 v-else-if="passiveTitle" class="passive-label">{{ passiveTitle }}</h3>
      <p
        v-if="passiveText && (!hasDetails || expanded)"
        class="bow-desc skill-description"
        :id="'bow-description-' + weapon.id"
      >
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
  </template>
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
          :aria-label="group.rarity + ' 星弓'"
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
              :aria-label="w.name"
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
