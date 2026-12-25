<script setup>
import { computed, ref } from 'vue';
const props = defineProps({ enabled: Boolean, simRows: { type: Array, required: true } });
const emit = defineEmits(['change']);
const simRows = computed(() => props.simRows);
const extra = ref(false);
const simTotals = computed(() =>
  simRows.value.reduce(
    (a, r) => {
      if (r.n > 0) a.add += r.n;
      if (r.n < 0) a.loss -= r.n;
      a.net += r.n;
      return a;
    },
    { add: 0, loss: 0, net: 0 }
  )
);
const simChanged = computed(() => simRows.value.some((r) => r.req !== 0));
const limited = computed(() =>
  simRows.value
    .filter((r) => r.req < r.min)
    .map((r) => r.label + '原设减 ' + -r.req + ' 条，当前可减 ' + -r.min + ' 条')
    .join('。')
);
function editRoll(r, raw) {
  if (raw === '' || !Number.isSafeInteger(Number(raw))) return;
  const n = Math.max(r.min, Number(raw));
  if (n !== r.req) emit('change', 'sim', r.k, n);
}
function finishRoll(r, el) {
  if (el.value === '' || +el.value !== r.n) editRoll(r, el.value || 0);
  el.value = String(simRows.value.find((row) => row.k === r.k).n);
}
</script>

<template>
  <section class="simulation" aria-label="模拟词条" :data-active="enabled">
    <div class="sim-heading">
      <span>五星副词条均值</span><small v-if="!enabled">已暂停</small>
      <button
        type="button"
        class="sim-reset"
        :disabled="!simChanged"
        @click="$emit('change', 'clearSim')"
        aria-label="重置模拟词条"
      >
        重置词条
      </button>
      <label class="setting sim-toggle"
        ><input
          type="checkbox"
          role="switch"
          aria-label="启用模拟词条"
          :checked="enabled"
          @change="$emit('change', 'sim', 'on', $event.target.checked)"
      /></label>
    </div>
    <div class="sim-line sim-head" aria-hidden="true">
      <span>属性</span><span>属性变化</span><span>词条数量</span>
    </div>
    <div
      v-for="r in simRows.slice(0, extra ? 10 : 5)"
      :key="r.k"
      role="group"
      :aria-label="r.label"
      class="sim-line sim-row"
    >
      <span>{{ r.label }}</span>
      <span :class="['sim-amount', r.n > 0 ? 'gain' : r.n < 0 ? 'loss' : '']">{{ r.delta }}</span>
      <div class="counter">
        <button
          type="button"
          :aria-label="'减少' + r.label"
          :disabled="!enabled || r.n <= r.min"
          @click="editRoll(r, r.n - 1)"
        >
          <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10h12" /></svg>
        </button>
        <input
          type="number"
          inputmode="numeric"
          step="1"
          :min="r.min"
          :disabled="!enabled"
          :aria-label="r.label + '模拟条数'"
          :value="r.n"
          @focus="$event.target.select()"
          @input="editRoll(r, $event.target.value)"
          @blur="finishRoll(r, $event.target)"
          @keydown.enter.prevent="$event.target.blur()"
        />
        <button type="button" :aria-label="'增加' + r.label" :disabled="!enabled" @click="editRoll(r, r.n + 1)">
          <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10h12M10 4v12" /></svg>
        </button>
      </div>
    </div>
    <small v-if="limited" class="sim-limit" role="status">{{ limited }}</small>
    <div class="sim-foot">
      <div class="sim-footer" aria-live="polite">
        <span
          >增加 <b :class="{ gain: simTotals.add }">{{ simTotals.add }}</b> 条</span
        ><span
          >减少 <b :class="{ loss: simTotals.loss }">{{ simTotals.loss }}</b> 条</span
        ><span
          >{{ simTotals.net < 0 ? '净减' : simTotals.net === 0 ? '净变化' : '净增' }}
          <b>{{ Math.abs(simTotals.net) }}</b> 条</span
        >
      </div>
      <button
        type="button"
        class="sim-more"
        :aria-label="extra ? '收起其他词条' : '展开其他词条'"
        :aria-expanded="extra"
        @click="extra = !extra"
      >
        {{ extra ? '收起词条' : '其他词条'
        }}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
      </button>
    </div>
  </section>
</template>
