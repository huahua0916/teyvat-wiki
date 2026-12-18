<script setup lang="ts">
import type { showcaseScore } from '~/domain/showcase-score';

defineProps<{ report: ReturnType<typeof showcaseScore> }>();
const flat = new Intl.NumberFormat('zh-CN', {maximumFractionDigits:1});
</script>
<template>
  <section class="score-card" aria-label="圣遗物评分">
    <div class="overview">
      <dl class="marks">
        <div><dt>圣遗物总分</dt><dd class="total">{{ report.total?.toFixed(1) ?? '—' }}</dd></div>
        <div><dt>评级</dt><dd class="tier" :data-grade="report.tier">{{ report.tier ?? '—' }}</dd></div>
      </dl>
      <dl class="crit"><dt>双爆分</dt><dd>{{ report.crit?.toFixed(1) ?? '—' }}</dd></dl>
    </div>
    <div class="aggregate">
      <h3>副词条合计</h3>
      <dl v-if="report.subs.length">
        <div v-for="row in report.subs" :key="row.key" :class="{inactive: !row.weight}">
          <dt>{{ row.label }}</dt><dd>+{{ row.percent ? row.value.toFixed(1)+'%' : flat.format(row.value) }}</dd>
        </div>
      </dl>
      <p v-else>暂无副词条</p>
    </div>
  </section>
</template>
<style scoped>
.score-card {display:grid;grid-template-columns:minmax(115px,39%) minmax(0,1fr);min-height:96px;margin-top:6px;border:1px solid var(--line);border-radius:5px;background:var(--paper);color:var(--ink)}
.score-card :is(dl,dd,dt,h3,p){margin:0}
.overview {display:grid;justify-content:center;align-content:center;gap:5px;padding:5px 2px;border-right:1px solid var(--line)}
.marks {display:flex;gap:6px}
.marks>div {display:grid;grid-template-rows:auto 1fr;row-gap:2px}
.marks dt,.crit dt,.aggregate h3,.aggregate p {color:var(--showcase-soft);font:550 11px/1.4 "PingFang SC",system-ui,sans-serif}
.marks dd {align-self:end;font:650 24px/1.1 system-ui,sans-serif;letter-spacing:-.045em}
.marks .tier {font-size:17px;font-weight:600;letter-spacing:normal}
.crit {display:flex;align-items:baseline;justify-content:space-between;padding-top:4px;border-top:1px solid var(--line)}
.crit dd {font-size:13px;font-weight:600}
.aggregate {min-width:0;padding:4px 7px}
.aggregate h3 {line-height:18px}
.aggregate dl {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:9px}
.aggregate dl>div {display:flex;align-items:center;justify-content:space-between;gap:2px;min-height:17px;border-top:1px solid var(--hairline);font-size:11px;line-height:1.2;white-space:nowrap}
.aggregate dd {font-weight:600}.aggregate .inactive {color:var(--showcase-soft)}.aggregate .inactive dd {font-weight:400}
@container(max-width:335px){
  .aggregate{padding-inline:4px}.aggregate dl{column-gap:5px}.aggregate dl>div{font-size:10px}
  .marks dd{font-size:22px}.marks .tier{font-size:15px}
}
</style>
