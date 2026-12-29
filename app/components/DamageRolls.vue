<script setup>
import { computed, ref } from 'vue';
import { formatDamage as fmt } from '~/calculator/ganyu/damage-report';
import { hitLabel, noCrit, metrics, signed, scoreValue } from '~/calculator/ganyu/single-report.js';
const props = defineProps({
  rows: Array,
  stats: Array,
  gains: Array,
  selected: Object,
  metric: String,
  ledger: Boolean,
});
const emit = defineEmits(['edit', 'clear', 'detail', 'close']);
const help = ref(false);
const changed = computed(() => props.rows.filter((r) => r.n));
const added = computed(() => changed.value.reduce((s, r) => s + Math.max(0, r.n), 0));
const removed = computed(() => changed.value.reduce((s, r) => s - Math.min(0, r.n), 0));
const sample = computed(() => props.gains.findIndex((g) => g?.delta > 0));
const number = (k) => props.stats.find((x) => x.key === k.replace('Pct', ''))?.value;
const average = (r) => Number(r.avg.toFixed(4)) + (r.percent ? '%' : '');
const amount = (r) => (r.n > 0 ? '+' : '−') + Number(Math.abs(r.value).toFixed(4)) + (r.percent ? '%' : '');
const definitions = [
  ['无收益', '再加一条不会提高选中的这项伤害，其他伤害仍可能受益。'],
  ['仅影响期望', '暴击率会影响期望伤害，单次暴击的数值不受影响。'],
  ['必定暴击', '这次命中已保证暴击，不需要额外的暴击率。'],
  ['已满暴', '该伤害的实际暴击率已达 100%，包括本次攻击生效的加成。'],
  ['不适用', '该伤害不能暴击，暴击率和暴击伤害都不参与计算。'],
  ['—', '当前伤害未触发或无法计算提升幅度。'],
];
function input(row, el, finish = false) {
  if (!finish && el.value === '') return;
  const val = Number(el.value);
  if (Number.isSafeInteger(val)) emit('edit', row, val);
  if (finish) el.value = String(Number.isSafeInteger(val) ? Math.max(row.min, val) : row.n);
}
</script>
<template>
  <section class="simulation" aria-label="模拟词条">
    <div class="roll-heading">
      <div class="roll-view-bar">
        <button
          class="gain-target"
          :disabled="!selected"
          @click="$emit('detail', selected)"
          aria-label="查看所选伤害的计算详情"
        >
          <template v-if="selected"
            >{{ hitLabel(selected) }} · {{ noCrit(selected) ? selected.unit : metrics[metric].slice(0, 2)
            }}<span class="target-link">详情 ›</span></template
          >
          <template v-else>无有效伤害项</template>
        </button>
        <span class="gain-tip"
          ><svg viewBox="0 0 24 24">
            <path
              d="M9 11V5a2 2 0 0 1 4 0v6-2a2 2 0 0 1 4 0v3-1a2 2 0 0 1 4 0v4c0 4-2 7-7 7h-1c-3 0-4-1-6-4l-3-4c-1-2 1-4 3-2l2 2v-3M5 7A6 6 0 0 1 7 2"
            /></svg
          >点上方伤害项切换</span
        >
      </div>
      <div class="sim-line roll-grid-heading">
        <span>属性</span><span>模拟面板</span>
        <button class="gain-help" aria-label="单条收益说明" @click="help = true">
          单条收益<svg viewBox="0 0 24 24">
            <path d="M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v5m0-9v.35" />
          </svg>
        </button>
        <span>模拟条数</span
        ><button class="clear-rolls" aria-label="清空模拟词条" :disabled="!changed.length" @click="$emit('clear')">
          清空
        </button>
      </div>
    </div>
    <div
      v-for="(r, i) of rows"
      :key="r.k"
      role="group"
      :aria-label="r.label"
      class="sim-line sim-row"
      :class="{ modified: r.n }"
    >
      <span>{{ r.k === 'er' ? '充能效率' : r.label }}</span
      ><strong>{{ number(r.k) }}</strong>
      <span
        class="origin-stat"
        :class="gains[i]?.delta > 0 ? 'raised-stat' : gains[i]?.delta < 0 ? 'reduced-stat' : 'gain-message'"
        >{{ gains[i]?.delta ? signed(gains[i].delta, true) : gains[i] }}</span
      >
      <div class="counter">
        <button :aria-label="'减少' + r.label" :disabled="r.n <= r.min" @click="$emit('edit', r, r.n - 1)">
          −
        </button>
        <label
          ><span v-if="r.n > 0" aria-hidden="true">+{{ r.n }}</span>
          <input
            type="number"
            inputmode="numeric"
            step="1"
            :min="r.min"
            :aria-label="r.label + '模拟条数'"
            :value="r.n"
            @focus="$event.target.select()"
            @input="input(r, $event.target)"
            @blur="input(r, $event.target, true)"
            @keydown.enter.prevent="$event.target.blur()"
          />
        </label>
        <button :aria-label="'增加' + r.label" @click="$emit('edit', r, r.n + 1)">+</button>
      </div>
      <button class="reset-one" :disabled="!r.n" :aria-label="'重置' + r.label" @click="$emit('edit', r, 0)">
        <svg viewBox="0 0 24 24"><path d="M3.5 4v6h6M4 10a8.25 8.25 0 1 1 .8 6.2" /></svg>
      </button>
    </div>
    <DamageModal v-if="ledger" title="模拟词条明细" class="ledger" @close="$emit('close')">
      <template v-if="changed.length">
        <p>增加 {{ added }} 条　减少 {{ removed }} 条　净变化 {{ signed(added - removed) }} 条</p>
        <table>
          <thead>
            <tr>
              <th>属性</th>
              <th>条数</th>
              <th>词条值</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="r of changed" :key="r.k">
              <th>{{ r.label }}</th>
              <td>{{ signed(r.n) }}</td>
              <td :class="r.n > 0 ? 'raised-stat' : 'reduced-stat'">{{ amount(r) }}</td>
            </tr>
          </tbody>
        </table>
      </template>
      <p v-else>尚未调整词条</p>
      <table>
        <thead>
          <tr>
            <th>面板属性</th>
            <th>模拟前</th>
            <th>模拟后</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="stat in stats" :key="stat.key">
            <th>{{ stat.label }}</th>
            <td>{{ stat.prior }}</td>
            <td :class="stat.tone">{{ stat.value }}</td>
          </tr>
        </tbody>
      </table>
      <h4>五星副词条均值</h4>
      <dl class="average">
        <div v-for="r of rows" :key="r.k">
          <dt>{{ r.label }}</dt>
          <dd>{{ average(r) }}</dd>
        </div>
      </dl>
      <p>按五星圣遗物各档数值的平均值计算。可减少的条数取决于当前装备。模拟不会更改配置。</p>
    </DamageModal>
    <DamageModal v-if="help" title="单条收益说明" class="ledger" @close="help = false">
      <p>在当前模拟面板上，再加一条五星圣遗物的平均副词条，计算选中伤害项的提升幅度。</p>
      <div v-if="sample >= 0" class="gain-demo">
        {{ hitLabel(selected) }} · {{ noCrit(selected) ? selected.unit : metrics[metric] }}<br />再加 1 条{{
          rows[sample].label
        }}（+{{ average(rows[sample]) }}）<br />{{ fmt(scoreValue(selected, metric)) }} →
        {{ fmt(gains[sample].after) }}　<b>{{ signed(gains[sample].delta, true) }}</b>
      </div>
      <dl class="definitions">
        <div v-for="[name, text] of definitions" :key="name">
          <dt>{{ name }}</dt>
          <dd>{{ text }}</dd>
        </div>
      </dl>
    </DamageModal>
  </section>
</template>
