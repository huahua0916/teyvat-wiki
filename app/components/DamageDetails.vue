<script setup>
import { ref, computed, h } from 'vue';
import { damageTone } from '~/calculator/damage/reaction-view';
import { damageMetricOptions, formatDamage } from '~/calculator/ganyu/damage-report';
import { signed, fullLabel, scoreValue } from '~/calculator/ganyu/single-report.js';
import {
  traceTitles,
  damageDetails,
  appliedList,
  explainTrace,
  traceAura,
  tiny,
} from '~/calculator/ganyu/damage-details.js';
import '~/calculator/ganyu/details.css';

const props = defineProps({
  rows: Array,
  id: String,
  comparing: Boolean,
  sim: Boolean,
  rolls: Array,
  enemy: Object,
  trace: Object,
});
defineEmits(['select', 'close']);
const row = computed(() => props.trace?.row ?? props.rows.find((r) => r.id === props.id));
const report = computed(() => props.trace ?? damageDetails(row.value, props.comparing, props.sim));
const reason = computed(() => props.trace?.reason ?? explainTrace(report.value, props.sim, props.rolls));
const choices = computed(() =>
  props.trace?.choices ?? props.rows.map((r) => ({ label: fullLabel(r), value: r.id, disabled: props.sim && scoreValue(r) == null }))
);
const formulaCol = ref(report.value.sides.at(-1).status ? 0 : report.value.sides.length - 1);
const sideHit = (index) => props.trace?.sides.at(index)
  ?? (props.comparing && index === 0 ? row.value.previous : row.value);
const selectedSide = computed(() => sideHit(formulaCol.value));
const damageAttrs = (hit) => ({
  'data-damage-element': hit?.element,
  'data-damage-reaction': hit?.reactionFamily,
  'data-damage-tone': damageTone(hit),
});
const sectionsOpen = ref([]);
const all = computed(() => report.value.keys.every((k) => sectionsOpen.value.includes(k)));
const active = computed(() => report.value.sides.some((s) => !s.status));
const applied = computed(() =>
  props.trace?.sides[formulaCol.value].applied ?? appliedList(
    props.comparing && !formulaCol.value ? row.value.previous : row.value,
    report.value.sides[formulaCol.value],
    row.value.independent
  )
);
const note = computed(() => {
  if (props.trace) return props.trace.sides[formulaCol.value].note;
  const hit = row.value;
  if (hit.missed) return '霜华矢未直接命中，仅计算绽发。';
  if (hit.id === 'set-clam' && !active.value) return '记录治疗量为 0，泡沫未造成伤害。';
  if (hit.separate && hit.id !== 'set-clam') return (hit.raw || hit.previous?.raw)?.note?.split('；')[0];
  if (hit.proc?.startsWith('superconduct')) return '超导伤害单独结算。';
});
const controlIcon = (path) => h('svg', { viewBox: '0 0 24 24', 'aria-hidden': true }, [h('path', { d: path })]);
function traceSourceTitle(name) {
  const match = name.match(/^(.+) ([24]) 件套$/);
  return match ? [match[1], h('small', { class: 'piece-count' }, match[2] + '件套')] : name;
}
function TraceScore() {
  const data = report.value;
  const { row, headers, sides, compare, single } = data;
  const items = damageMetricOptions.filter(item => !single || item.value === 'expected');
  const score = (index, k) => {
    const side = sides.at(index);
    return side.status ? h('span', { class: 'missing' }, side.status)
      : h('span', { class: 'damage-value', ...damageAttrs(sideHit(index)) }, formatDamage(side[k]));
  };
  function delta(k) {
    const [b, a] = sides;
    if (a.status || b.status) return null;
    const d = a[k] - b[k];
    return h(
      'small',
      { class: tiny(d) ? 'still' : d > 0 ? 'rise' : 'fall' },
      tiny(d) ? '不变' : b[k] ? signed((100 * d) / b[k], true) : signed(d)
    );
  }
  return h(
    'div',
    { class: ['trace-result', compare ? 'pair' : '', single ? 'solo' : ''], 'aria-live': 'polite' },
    [
      ...items.map(({value: k, label: title}) =>
        h('div', { class: 'trace-metric' }, [
          h('div', { class: 'trace-metric-title' }, [title, compare ? delta(k) : null]),
          h('div', { class: 'trace-number' }, [
            compare ? h('small', null, headers[1]) : null,
            score(-1, k),
          ]),
          compare ? h('div', { class: 'trace-previous' }, [headers[0] + ' ', score(0, k)]) : null,
        ])
      ),
      single
        ? h('div', { class: 'trace-rule' }, [
            h('span', null, data.rule ?? (row.independent ? '超导 · 独立结算' : '泡沫 · 独立结算')),
            h('span', null, data.ruleNote ?? '不可暴击，忽略防御'),
          ])
        : null,
    ]
  );
}
function TraceBlock({ factor: k }) {
  const data = report.value;
  const { sides, headers, compare, changed } = data;
  const pair = sides.map((s) => s.groups[k]),
    expanded = sectionsOpen.value.includes(k);
  if (k === 'bonus' && compare) {
    pair.forEach((group, i) => {
      if (!group) return;
      const lines = {};
      for (const [label, n] of Object.entries(group.lines)) {
        if (label.startsWith('箭矢飞行 · ')) lines['箭矢飞行'] = label.split(' · ')[1].replace(' ', '') + ' ' + n;
        else lines[label] = n;
      }
      pair[i] = { ...group, lines };
    });
  }
  const sources = [...new Set(pair.flatMap((g) => Object.keys(g?.lines || {})))];
  // Insert sources exclusive to the new build near the corresponding subtotal.
  const seq = pair[1] ? Object.keys(pair[1].lines) : [];
  for (const name of seq) {
    if (pair[0]?.lines[name] != null) continue;
    const next = seq.slice(seq.indexOf(name) + 1).find((n) => pair[0]?.lines[n] != null);
    if (next) {
      sources.splice(sources.indexOf(name), 1);
      sources.splice(sources.indexOf(next), 0, name);
    }
  }
  const classes = ['trace-block', expanded ? 'expanded' : '', changed.includes(k) ? 'different' : ''];
  const shown = pair.map((g) => g?.value ?? '—');
  const label = data.titles?.[k] ?? (k === 'crit' ? '暴伤加成' : traceTitles[k]);
  const toggle = () => {
    sectionsOpen.value = expanded ? sectionsOpen.value.filter((a) => a !== k) : [...sectionsOpen.value, k];
  };
  const hasCalc = pair.some((g) => g?.calc);
  const sameCalc = pair.every((g) => g?.calc === pair[0]?.calc);
  return h('section', { class: classes, key: k }, [
    h('button', { type: 'button', class: 'trace-grid trace-toggle', 'aria-expanded': expanded, onClick: toggle }, [
      h('span', { class: 'trace-name' }, [controlIcon(expanded ? 'm6 9 6 6 6-6' : 'm9 6 6 6-6 6'), label]),
      compare ? null : h('span', { class: 'trace-hint' }, pair[0]?.note),
      ...shown.map((v) => h('span', { class: 'trace-val' }, v)),
    ]),
    expanded
      ? h('div', { class: 'trace-open' }, [
          ...sources.map((name) => {
            const values = pair.map((g) => g?.lines[name] ?? '—');
            const emphasis = compare && values[0] !== values[1];
            const subtotal = name.endsWith('合计') || /^(基础|本段|实际)/.test(name);
            return h(
              'div',
              { class: ['trace-grid', 'trace-source', emphasis ? 'touched' : '', subtotal ? 'subtotal' : ''] },
              [
                h('span', null, traceSourceTitle(name)),
                ...values.map((v) =>
                  h('span', { class: [v === '—' ? 'empty' : '', v.length >= 9 ? 'long-stat' : ''] }, v)
                ),
              ]
            );
          }),
          hasCalc
            ? h(
                'div',
                { class: 'trace-substitution' },
                pair.map((g, i) =>
                  g?.calc && (!i || !sameCalc)
                    ? h('div', null, [
                        compare && !sameCalc ? h('small', null, headers[i]) : null,
                        h('span', null, g.calc),
                      ])
                    : null
                )
              )
            : null,
        ])
      : null,
  ]);
}
function TraceFormula() {
  const data = report.value;
  const { headers, sides, compare } = data;
  const idx = sides[formulaCol.value]?.formula.length
    ? formulaCol.value
    : sides.findIndex((x) => x.formula.length);
  if (idx < 0) return null;
  const side = sides[idx];
  const multiple = side.formula.length > 1;
  const indexBadge = (i) =>
    multiple ? h('span', { class: 'trace-idx', 'aria-hidden': 'true' }, String(i + 1)) : null;
  const expressionParts = (value) => {
    const groups = [];
    let start = 0,
      depth = 0;
    for (let i = 0; i < value.length; i++) {
      if (value[i] === '(') depth++;
      if (value[i] === ')') depth--;
      if (!depth && value[i] === '×') {
        groups.push(value.slice(start, i).trim());
        start = i;
      }
    }
    groups.push(value.slice(start).trim());
    return groups.map((part) =>
      h('span', { class: 'trace-term' }, part.replaceAll('× ', '× ').replaceAll('+ ', '+ '))
    );
  };
  return h('section', { class: 'trace-math', 'aria-label': '完整公式' }, [
    h('div', { class: 'trace-math-head' }, [
      h('h4', null, '完整公式'),
      compare
        ? h(
            'div',
            { class: 'trace-switch', role: 'group', 'aria-label': '选择公式对应的配置' },
            headers.map((title, i) =>
              h(
                'button',
                {
                  type: 'button',
                  disabled: !sides[i].formula.length,
                  'aria-pressed': idx === i,
                  onClick: () => (formulaCol.value = i),
                },
                title
              )
            )
          )
        : null,
    ]),
    h('div', { class: ['trace-steps', multiple ? 'multi' : 'single'] }, [
      h(
        'div',
        { class: 'trace-words' },
        side.formula.map(([label, , , words], i) =>
          h('div', { class: 'trace-line' }, [
            indexBadge(i),
            h('span', { class: 'trace-lhs' }, label),
            h('span', { class: 'trace-rhs' }, expressionParts(words)),
          ])
        )
      ),
      h(
        'div',
        { class: 'trace-numbers', role: 'group', 'aria-label': '代入数值' },
        side.formula.map(([label, expression, result, , element, proc], i) =>
          h('div', { class: 'trace-step', role: 'group', 'aria-label': label }, [
            indexBadge(i),
            h('span', { class: 'trace-equation' }, expressionParts(expression)),
            h('span', { class: 'trace-approx' }, '≈'),
            h('span', { class: 'trace-total damage-value',
              ...damageAttrs(proc ? { element, reactionTag: proc, split: 'reaction' } : sideHit(idx)) }, result),
          ])
        )
      ),
    ]),
  ]);
}
</script>
<template>
  <DamageModal
    title="计算详情"
    class="hit-details"
    :class="{ 'trace-compare': comparing }"
    v-bind="damageAttrs(selectedSide)"
    @close="$emit('close')"
  >
    <template #heading
      ><AppSelect
        class="detail-select"
        compact
        fit-options
        search-mode="off"
        label="查看伤害项"
        :model-value="id"
        :options="choices"
        @change="$emit('select', $event)"
    /></template>
    <div class="damage-context">
      <span>{{ selectedSide?.damageName ?? trace?.element ?? row.kind }}</span
      ><span>敌人 Lv.{{ enemy.level }}</span
      ><span>{{ selectedSide?.aura ?? traceAura(selectedSide ?? row, enemy) }}</span>
      <small v-if="selectedSide?.reactionTag" class="damage-reaction-tag"
        :data-reaction="selectedSide.reactionTag" :data-damage-element="selectedSide.element" :data-damage-reaction="selectedSide.reactionFamily">{{ selectedSide.reactionTag }}</small>
    </div>
    <TraceScore />
    <div v-if="reason" class="trace-reason">
      <svg viewBox="0 0 24 24"><path d="M2 12h5l3-8 4 16 3-8h5" /></svg>{{ reason }}
    </div>
    <p v-if="note" class="detail-note">{{ note }}</p>
    <details v-if="applied.length" class="applied">
      <summary>
        <span class="applied-title"
          ><b>生效条件</b><span v-if="comparing">{{ report.headers[formulaCol] }} · </span
          >{{ applied.length }} 项<svg viewBox="0 0 24 24"><path d="m6 9 6 6 6-6" /></svg
        ></span>
        <span class="applied-short"
          ><span v-for="[name] of applied" :key="name">{{ name }}</span></span
        >
      </summary>
      <dl>
        <div v-for="[name, effect] of applied" :key="name">
          <dt>{{ name }}</dt>
          <dd>{{ effect }}</dd>
        </div>
      </dl>
    </details>
    <TraceFormula />
    <section v-if="active" class="trace-factors" aria-label="乘区拆解">
      <div class="trace-grid trace-caption">
        <button @click="sectionsOpen = all ? [] : report.keys.slice()">
          <b>乘区拆解</b><span>{{ all ? '全部收起' : '全部展开' }}</span>
        </button>
        <template v-if="comparing"
          ><span v-for="title in report.headers" :key="title">{{ title }}</span></template
        >
      </div>
      <TraceBlock v-for="key of report.keys" :key="key" :factor="key" />
    </section>
  </DamageModal>
</template>
