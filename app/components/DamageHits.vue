<script setup>
import { computed, ref, nextTick, watch } from 'vue';
import { formatDamage as fmt } from '~/calculator/ganyu/damage-report';
import {
  metrics,
  noCrit,
  scoreValue,
  hitLabel,
  fullLabel,
  difference,
  inactive,
} from '~/calculator/ganyu/single-report.js';

const props = defineProps({ rows: Array, selected: Object, sim: Boolean, comparing: Boolean, view: String });
const emit = defineEmits(['detail', 'choose']);
const metric = defineModel('metric');
const absolute = defineModel('absolute');
const windowEl = ref();
const columns = computed(() =>
  !props.comparing ? [40, 30, 30] : props.sim ? [35, 20.5, 23, 21.5] : [32.5, 21.5, 24, 22]
);
function choose(row, by) {
  if (props.sim) emit('choose', row, noCrit(row) ? undefined : by);
  else emit('detail', row);
}
function cell(row, hit, by) {
  const value = scoreValue(hit, by);
  const state = hit?.missed
    ? '未命中'
    : row.separate && (!hit || hit.vanished)
    ? '无此项'
    : inactive(hit) || value == null
    ? '未触发'
    : noCrit(hit) && by === 'crit'
    ? '不可暴击'
    : '';
  return {
    by,
    kind: hit?.kind,
    state,
    text: state || fmt(value),
    size: value >= 999999.5 ? 'seven' : value >= 99999.5 ? 'six' : '',
  };
}
const entries = computed(() =>
  props.rows.map((row) => {
    const by = noCrit(row) ? 'expected' : metric.value;
    const cells = props.comparing
      ? [cell(row, row.previous, by), cell(row, row, by)]
      : [cell(row, row, 'expected'), cell(row, row, 'crit')];
    const diff = difference(row, by, absolute.value);
    const tone =
      diff === '新增' || diff.includes('+') ? 'plus' : diff === '移除' || diff.includes('−') ? 'minus' : 'equal';
    const proc = row.missed ? '' : row.tag === '融化' ? '融化' : row.proc?.includes('freeze') ? '冻结' : '';
    const selectable = props.sim && scoreValue(row) != null;
    return { row, cells, diff, tone, proc, selectable, active: selectable && props.selected?.id === row.id };
  })
);
watch(
  () => [props.view, props.sim, props.selected?.id],
  async ([view, sim], [prev, wasSim]) => {
    await nextTick();
    const box = windowEl.value;
    if (!box) return;
    if (view !== prev) box.scrollTop = 0;
    if (!sim) return;
    const row = box.querySelector('.gain-focus');
    if (!row) return;
    const top = box.querySelector('thead').getBoundingClientRect().bottom;
    const rect = row.getBoundingClientRect();
    if (rect.bottom > box.getBoundingClientRect().bottom)
      box.scrollTop += rect.bottom - box.getBoundingClientRect().bottom;
    else if (rect.top < top) box.scrollTop += rect.top - top;
    if (!wasSim && !matchMedia('(prefers-reduced-motion: reduce)').matches)
      row.animate?.([{ opacity: 0.56 }, { opacity: 1 }], { duration: 350 });
  }
);
</script>
<template>
  <div class="hit-window" ref="windowEl" role="region" aria-label="伤害数据">
    <table aria-live="polite" :aria-label="comparing ? metrics[metric] + '对比' : '期望伤害与暴击伤害'">
      <colgroup>
        <col v-for="(width, i) of columns" :key="i" :style="{ width: width + '%' }" />
      </colgroup>
      <thead>
        <tr>
          <th scope="col">伤害项</th>
          <template v-if="comparing">
            <th scope="col">{{ sim ? '模拟前' : '基准' }}</th>
            <th scope="col">{{ sim ? '模拟后' : '当前' }}</th>
            <th scope="col">
              <button class="diff-unit" aria-label="切换变化率与伤害差值" @click="absolute = !absolute">
                {{ absolute ? '差值' : '变化率'
                }}<svg viewBox="0 0 24 24"><path d="M3 8h17l-4-4M21 16H4l4 4" /></svg>
              </button>
            </th>
          </template>
          <template v-else>
            <th scope="col" v-for="(label, key) of metrics" :key="key">
              <button v-if="sim" class="gain-metric" :aria-pressed="metric === key" @click="metric = key">
                {{ label }}</button
              ><template v-else>{{ label }}</template>
            </th></template
          >
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="{ row, cells, diff, tone, proc, selectable, active } of entries"
          :key="row.id"
          :data-hit="row.id"
          :class="{ 'gain-focus': active, 'pick-hit': selectable }"
          @click="choose(row)"
        >
          <th scope="row">
            <span :class="{ 'pick-hit-name': selectable }">
              <input
                v-if="selectable"
                type="radio"
                name="gain-target"
                :aria-label="'查看' + fullLabel(row) + '的单条收益'"
                :checked="active"
                @click.stop
                @change="choose(row)"
              />
              <span v-if="row.independent || row.separate" class="reaction-line"
                >{{ row.label
                }}<small>{{
                  noCrit(row) && comparing && metric === 'crit'
                    ? (row.unit === '单次' ? '' : row.unit + ' · ') + '不可暴击'
                    : row.unit
                }}</small></span
              >
              <span v-else-if="proc" class="hit-with-reaction"
                ><span>{{ row.id === 'arrow' ? '霜华矢' : hitLabel(row) }}</span
                ><small :data-reaction="proc">{{ proc }}</small></span
              >
              <template v-else>{{ row.missed ? '霜华矢' : hitLabel(row) }}</template>
            </span>
          </th>
          <td
            v-for="(c, i) of cells"
            :key="i"
            :data-kind="c.kind"
            :class="[
              c.size,
              { 'state-text': c.state, 'picked-value': active && !comparing && c.by === metric && !noCrit(row) },
            ]"
          >
            <button
              v-if="!sim || (!comparing && !c.state)"
              class="hit-amount"
              :aria-label="
                (sim ? '选择' : '查看') +
                fullLabel(row) +
                (comparing ? (i ? (sim ? '模拟后' : '当前') : sim ? '模拟前' : '基准') : '') +
                metrics[c.by] +
                c.text
              "
              @click.stop="choose(row, c.by)"
            >
              {{ c.text }}
            </button>
            <template v-else>{{ c.text }}</template>
          </td>
          <td v-if="comparing" class="diff" :class="[tone, { 'long-difference': diff.length >= 8 }]">
            <template v-if="sim">{{ diff }}</template>
            <button
              v-else
              @click.stop="absolute = !absolute"
              :aria-label="hitLabel(row) + '变化 ' + diff + '，切换单位'"
            >
              {{ diff }}
            </button>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
