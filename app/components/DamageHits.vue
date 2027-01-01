<script setup>
import { computed, ref, nextTick, watch } from 'vue';
import { formatSupport } from '~/calculator/damage/support/view';
import { damageTone } from '~/calculator/damage/reaction-view';
import { formatDamage as fmt, damageMetrics } from '~/calculator/ganyu/damage-report';
import { useHitScroll } from '~/calculator/ganyu/use-damage-scroll.js';
import {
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
const { thumb, scrollable, onScroll, startDrag, moveDrag, stopDrag } = useHitScroll(windowEl);
const hasSupport = computed(() => props.rows.some(r => r.support));
const onlySupport = computed(() => hasSupport.value && props.rows.every(r => r.support));
const columns = computed(() => props.comparing ? [36, 21, 22, 21] : [42, 29, 29]);
function choose(row, by) {
  if (props.sim) emit('choose', row, row.support || noCrit(row) ? undefined : by);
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
    element: hit?.element,
    tone: state ? undefined : damageTone(hit),
    reactionFamily: hit?.reactionFamily,
    state,
    text: state || (hit.support ? formatSupport(hit.support) : fmt(value)),
    size: value >= 999999.5 ? 'seven' : value >= 99999.5 ? 'six' : '',
  };
}
function formLabel(row) {
  const before = row.previous?.raw?.formQuantity, after = row.raw?.formQuantity;
  if (props.comparing && before && after && before.value !== after.value) {
    return after.tag + ' · ' + before.value + ' → ' + after.value + ' ' + after.unit;
  }
  return row.formTag;
}
function tags(row) {
  const current = row.vanished || row.missed ? '' : row.reactionTag;
  const previous = props.comparing && !row.previous?.missed && row.previous?.reactionTag;
  if (current && previous && (current !== previous ||
      (row.reactionFamily === 'stellar' && row.element !== row.previous.element))) {
    const labels = props.sim ? ['模拟前', '模拟后'] : ['基准', '当前'];
    return [
      { name: previous, prefix: labels[0], family: row.previous.reactionFamily, element: row.previous.element },
      { name: current, prefix: labels[1], family: row.reactionFamily, element: row.element },
    ];
  }
  if (current) return [{
    name: current,
    prefix: props.comparing && row.previous && !previous ? (props.sim ? '模拟后' : '当前') : '',
    family: row.reactionFamily,
    element: row.element,
  }];
  if (previous) return [{
    name: previous,
    prefix: row.vanished ? '' : props.sim ? '模拟前' : '基准',
    family: row.previous.reactionFamily,
    element: row.previous.element,
  }];
  return [];
}
const entries = computed(() =>
  props.rows.map((row) => {
    const by = noCrit(row) ? 'expected' : metric.value;
    const cells = props.comparing
      ? [cell(row, row.previous, by), cell(row, row, by)]
      : row.support ? [cell(row, row, 'expected')] : [cell(row, row, 'expected'), cell(row, row, 'crit')];
    const diff = difference(row, by, absolute.value);
    const tone =
      diff === '新增' || diff.includes('+') ? 'plus' : diff === '移除' || diff.includes('−') ? 'minus' : 'equal';
    const selectable = props.sim && scoreValue(row) != null;
    return { row, cells, diff, tone, form: formLabel(row), reactions: tags(row), selectable, active: selectable && props.selected?.id === row.id };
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
  <div
    ref="windowEl"
    class="hit-window"
    :class="{ 'hit-comparison': comparing }"
    role="region"
    :aria-label="hasSupport ? '计算数据' : '伤害数据'"
    :tabindex="scrollable ? 0 : undefined"
    @scroll.passive="onScroll"
  >
    <div class="hit-rail" aria-hidden="true">
      <span
        ref="thumb"
        class="hit-thumb"
        :hidden="!scrollable"
        @pointerdown="startDrag"
        @pointermove="moveDrag"
        @lostpointercapture="stopDrag"
      ></span>
    </div>
    <table aria-live="polite" :aria-label="onlySupport ? '技能效果' : comparing ? damageMetrics[metric] + '对比' : '期望伤害与暴击伤害'">
      <colgroup>
        <col v-for="(width, i) of columns" :key="i" :style="{ width: width + '%' }" />
      </colgroup>
      <thead>
        <tr>
          <th scope="col">{{ hasSupport ? '计算项' : '伤害项' }}</th>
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
          <th v-else-if="onlySupport" colspan="2" class="support-column" scope="col">数值</th>
          <template v-else>
            <th scope="col" v-for="(label, key) of damageMetrics" :key="key">
              <button v-if="sim" class="gain-metric" :aria-pressed="metric === key" @click="metric = key">
                {{ label }}</button
              ><template v-else>{{ label }}</template>
            </th></template
          >
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="{ row, cells, diff, tone, form, reactions, selectable, active } of entries"
          :key="row.id"
          :data-hit="row.id"
          :data-support="row.support?.kind"
          :class="{ 'gain-focus': active, 'pick-hit': selectable }"
          @click="choose(row)"
        >
          <th scope="row" :class="{ 'wrap-hit': row.support || row.raw?.group }">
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
              <span v-if="reactions.length || form" class="hit-with-reaction">
                <span>{{ row.id === 'arrow' ? '霜华矢' : row.reactionTitle ?? hitLabel(row) }}</span>
                <small v-if="form" class="damage-form-tag">{{ form }}</small>
                <small v-for="tag in reactions" :key="tag.prefix + tag.name" class="damage-reaction-tag"
                  :data-reaction="tag.name" :data-damage-reaction="tag.family" :data-damage-element="tag.element"
                  >{{ tag.prefix ? tag.prefix + ' ' : '' }}{{ tag.name }}</small>
              </span>
              <span v-else-if="!row.support && (row.independent || row.separate)" class="reaction-line"
                >{{ row.label
                }}<small>{{
                  noCrit(row) && comparing && metric === 'crit'
                    ? (!row.unit || row.unit === '单次' ? '' : row.unit + ' · ') + '不可暴击'
                    : row.unit
                }}</small></span
              >
              <template v-else>{{ row.missed && row.id === 'arrow' ? '霜华矢' : hitLabel(row) }}</template>
            </span>
          </th>
          <td
            v-for="(c, i) of cells"
            :key="i"
            :colspan="row.support && !comparing ? 2 : undefined"
            :data-damage-element="c.state ? undefined : c.element"
            :data-damage-reaction="c.state ? undefined : c.reactionFamily"
            :class="[
              c.size,
              { 'support-column': row.support && !comparing, 'state-text': c.state, 'picked-value': active && !row.support && !comparing && c.by === metric && !noCrit(row) },
            ]"
          >
            <button
              v-if="!sim || (!comparing && !c.state)"
              class="hit-amount"
              :aria-label="
                (sim ? '选择' : '查看') +
                fullLabel(row) +
                (comparing ? (i ? (sim ? '模拟后' : '当前') : sim ? '模拟前' : '基准') : '') +
                (row.support ? '' : damageMetrics[c.by]) +
                c.text
              "
              @click.stop="choose(row, c.by)"
            >
              <span v-if="row.support && c.tone" class="damage-value" :data-damage-element="row.element">{{ c.text }}</span>
              <span v-else-if="c.tone" class="damage-value" :data-damage-tone="c.tone">{{ c.text }}</span>
              <template v-else>{{ c.text }}</template>
            </button>
            <span v-else-if="c.tone" class="damage-value" :data-damage-tone="row.support ? undefined : c.tone" :data-damage-element="row.support ? row.element : undefined">{{ c.text }}</span>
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
