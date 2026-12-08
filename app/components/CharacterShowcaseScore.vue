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
.score-card {display:grid;grid-template-columns:minmax(115px,39%) minmax(0,1fr);margin-top:6px;border:1px solid var(--line);border-radius:5px;background:var(--paper);color:var(--ink)}
.score-card :is(dl,dd,dt,h3,p){margin:0}
.overview {display:grid;justify-content:center;align-content:center;gap:6px;padding:7px 2px;border-right:1px solid var(--line)}
.marks {display:flex;gap:clamp(6px,2.1cqw,10px)}
.marks>div {display:grid;grid-template-rows:auto 1fr;row-gap:4px}
.marks dt,.crit dt,.aggregate h3,.aggregate p {color:var(--showcase-soft);font:450 11px/1.35 "PingFang SC",system-ui,sans-serif}
.marks dd {align-self:end;font:italic 450 clamp(23px,7cqw,30px)/1.05 -apple-system,"Helvetica Neue",Arial,sans-serif;letter-spacing:-.025em}
.marks .tier {font-size:clamp(16px,4.6cqw,21px);letter-spacing:.03em}
.crit {display:flex;align-items:baseline;justify-content:space-between;padding-top:5px;border-top:1px solid var(--line)}
.crit dd {font-size:13px;font-weight:600}
.aggregate {min-width:0;padding:6px 7px}
.aggregate dl {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:9px;margin-top:3px}
.aggregate dl>div {display:flex;align-items:baseline;justify-content:space-between;gap:2px;padding:2px 0;border-top:1px solid var(--hairline);font-size:11px;line-height:1.25;white-space:nowrap}
.aggregate dd {font-weight:600}.aggregate .inactive {color:var(--showcase-soft)}.aggregate .inactive dd {font-weight:400}
@container(max-width:335px){.aggregate{padding-inline:4px}.aggregate dl{column-gap:5px}.aggregate dl>div{font-size:10px}}
</style>
