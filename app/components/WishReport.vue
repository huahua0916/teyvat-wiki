<script setup lang="ts">
import { analyzeWishes, wishItem, type PoolId, type WishArchive } from '~/domain/wishes';

const props = defineProps<{ archive: WishArchive }>();
const base = useRuntimeConfig().app.baseURL;
const reports = computed(() => analyzeWishes(props.archive));
const selected = ref<PoolId>();
const pool = computed(() => reports.value.find(p => p.id === selected.value) ?? reports.value[0]!);
const all = ref(false);
const query = ref('');
const rarity = ref(0);
const page = ref(1);
const pageSize = 10;
const results = computed(() => {
  const search = query.value.trim().toLowerCase();
  const rows = all.value
    ? pool.value.rows.filter(row => {
      const item = wishItem(row);
      return (!rarity.value || rarity.value === item.rarity) && item.name.toLowerCase().includes(search);
    }).map(row => ({ row, interval: null }))
    : pool.value.gold;
  return [...rows].reverse();
});
const pages = computed(() => Math.ceil(results.value.length / pageSize));
const visible = computed(() => results.value.slice((page.value - 1) * pageSize, page.value * pageSize)
  .map(hit => ({ ...hit, item: wishItem(hit.row) })));
watch([all, query, rarity, pool], () => { page.value = 1; });
watch([all, selected], () => { query.value = ''; rarity.value = 0; });
const stats = computed(() => [
  ['总抽数', pool.value.rows.length],
  ['五星', pool.value.gold.length],
  ['四星', pool.value.four],
  ['五星平均间隔', pool.value.average?.toFixed(1) ?? '—'],
]);
</script>

<template>
  <section class="wish-report" aria-label="按祈愿类型分析">
    <div class="pool-list" role="group" aria-label="选择卡池">
      <button v-for="p in reports" :key="p.id" type="button" :aria-pressed="pool.id === p.id" @click="selected = p.id">
        {{ p.name }} <span>{{ p.rows.length }}</span>
      </button>
    </div>
    <div class="pool-overview">
      <dl>
        <div v-for="[label, value] in stats" :key="label"><dt>{{ label }}</dt><dd>{{ value }}</dd></div>
      </dl>
      <div class="pool-progress">
        <div><span>{{ pool.gold.length ? '上次五星后' : '记录内未出五星' }}</span>
          <b>{{ pool.since }} 抽</b>
        </div>
        <div v-if="pool.limit" class="track"><span :style="{ width: Math.min(100, pool.since / pool.limit * 100) + '%' }" /></div>
        <small v-if="pool.gap">未在常规保底范围内出金，记录可能有缺失。</small>
        <small v-else-if="!pool.gold.length">缺少上一次五星记录，无法确定垫抽。</small>
        <small v-else-if="pool.limit">记录连续时，距 {{ pool.limit }} 抽保底还差 {{ pool.limit - pool.since }} 抽。</small>
      </div>
    </div>
    <p class="report-note">
      {{ pool.id === '301' ? '两个角色活动池共享保底。' : '' }}
      仅统计已有记录，平均间隔不含首个五星及超过保底上限的区间。
    </p>
    <div class="results-heading">
      <div role="group" aria-label="切换记录范围">
        <button :aria-pressed="!all" @click="all = false">五星历程</button>
        <button :aria-pressed="all" @click="all = true">全部记录</button>
      </div>
      <span>{{ results.length }} 条</span>
    </div>
    <div v-if="all" class="wish-search">
      <input v-model="query" type="search" aria-label="搜索角色或武器" placeholder="搜索角色或武器" />
      <select v-model="rarity" aria-label="按星级筛选">
        <option :value="0">全部星级</option>
        <option v-for="n in [5, 4, 3]" :key="n" :value="n">{{ n }} 星</option>
      </select>
    </div>
    <ol v-if="visible.length" class="wish-list">
      <li v-for="{ row, interval, item } in visible" :key="row.id">
        <NuxtLink :to="'/' + item.kind + '/' + item.id" :prefetch="false">
          <img :src="base + item.image.slice(1)" :class="'rank-' + item.rarity" width="40" height="40" alt="" />
          <span><b>{{ item.name }}</b><time>{{ row.time }}</time></span>
        </NuxtLink>
        <template v-if="!all">
          <div class="track" aria-hidden="true">
            <span v-if="interval" :style="{ width: Math.min(100, interval / (pool.limit || 20) * 100) + '%' }" />
          </div>
          <span class="interval">{{ interval ? interval + ' 抽' : row.id === pool.gold[0]?.row.id ? '首次记录' : '记录不全' }}</span>
        </template>
        <span v-else class="rank">{{ item.rarity }} 星 · {{ item.kind === 'characters' ? '角色' : '武器' }}</span>
      </li>
    </ol>
    <p v-else class="empty">{{ all ? '没有符合筛选条件的记录。' : '当前卡池的记录中还没有五星。' }}</p>
    <div v-if="pages > 1" class="wish-pager">
      <button :disabled="page <= 1" @click="page--">上一页</button>
      <span aria-live="polite">{{ page }} / {{ pages }}</span>
      <button :disabled="page >= pages" @click="page++">下一页</button>
    </div>
  </section>
</template>

<style scoped>
.wish-report { font-size: 13px; font-variant-numeric: tabular-nums; }
.pool-list, .wish-search, .wish-pager, .results-heading, .results-heading div { display: flex; gap: 8px; align-items: center; }
.pool-list { flex-wrap: wrap; margin-block: 18px 14px; }
button { background: transparent; color: #54675f; }
.pool-list button, .wish-pager button, input, select {
  min-height: 38px; border: 1px solid var(--line); border-radius: 8px;
  padding: 7px 12px; color: #425f55; background: #fff;
}
.pool-list button[aria-pressed=true] { background: #365f55; border-color: #365f55; color: white; }
.pool-list span { margin-left: 3px; font-size: 12px; }
.pool-overview {
  display: grid; grid-template-columns: 1.8fr 1fr; align-items: center; gap: 20px;
  padding: 20px; border-radius: 10px; background: #f1f6f3; color: #3d5e54;
}
dl { margin: 0; display: grid; grid-template-columns: repeat(4,1fr); gap: 8px; }
dt, small, .report-note, .results-heading span, .empty { color: #607168; font-size: 12px; }
dd { font: 600 28px/1.3 var(--serif); margin: 4px 0 0; }
dl > div:nth-child(2) dd { color: #966429; }
dl > div:nth-child(3) dd { color: #786189; }
.pool-progress { border-left: 1px solid #d8e3db; padding-left: 20px; }
.pool-progress > div:first-child { display: flex; align-items: center; justify-content: space-between; }
.track { background: #dce7e1; height: 7px; border-radius: 20px; margin: 9px 0; }
.track span { display: block; height: 100%; background: #609382; border-radius: inherit; }
.report-note { margin: 10px 0 20px; line-height: 1.65; }
.results-heading { justify-content: space-between; border-bottom: 1px solid var(--line); }
.results-heading button { font-weight: 600; padding: 10px 4px; font-size: 15px; border-bottom: 2px solid transparent; }
.results-heading button[aria-pressed=true] { border-color: #477866; color: #2f594a; }
.wish-search { margin: 12px 0 4px; }
input { flex: 1; min-width: 0; }
.wish-list { list-style: none; margin: 0; padding: 0; }
.wish-list li { display: flex; align-items: center; gap: 12px; padding: 11px 0; border-bottom: 1px solid #e9ede6; }
.wish-list a { display: flex; gap: 10px; align-items: center; width: 200px; }
.wish-list a:hover b { text-decoration: underline; }
.wish-list img { border-radius: 8px; background: linear-gradient(140deg,#63859d,#90b2cc); }
img.rank-5 { background: linear-gradient(140deg,#ac763f,#e7b670); }
img.rank-4 { background: linear-gradient(140deg,#78659a,#aa8bc7); }
time { display: block; font-size: 11px; color: #64776e; margin-top: 4px; }
li .track { flex: 1; background: #f3f0e9; height: 9px; }
li .track span { background: linear-gradient(90deg,#cba665,#dfbd82); }
.interval, .rank { min-width: 64px; margin-left: auto; text-align: right; color: #865e30; font-weight: 600; }
.rank { color: #51685f; }
.empty { text-align: center; padding: 26px 0; }
.wish-pager { justify-content: center; margin-top: 16px; gap: 18px; }
button:disabled { opacity: .55; }
@media(max-width: 850px) {
  .pool-overview { grid-template-columns: 1fr; gap: 14px; padding: 14px; }
  .pool-progress { padding: 12px 0 0; border: 0; border-top: 1px solid #d8e3db; }
}
@media(max-width: 600px) {
  .pool-list { margin: 12px 0; gap: 6px; }
  .pool-list button { font-size: 12px; padding: 6px 9px; }
  .pool-list span { font-size: 11px; margin: 0; }
  dl { grid-template-columns: 1fr .8fr .8fr 1.35fr; text-align: center; gap: 2px; }
  dt { font-size: 11px; }
  dd { font-size: 22px; }
  .wish-list li { gap: 8px; }
  .wish-list a { width: 164px; gap: 7px; }
  .wish-list img { width: 35px; height: 35px; }
  .interval { font-size: 12px; min-width: 48px; }
  .wish-search input, select { font-size: 16px; }
}
</style>
