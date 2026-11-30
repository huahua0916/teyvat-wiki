<script setup lang="ts">
import { NuxtLink } from "#components";
const props = defineProps<{ materialId: string }>();
import entries from "#build/resource-lookup.json";
const items = new Map(entries.filter(entry => entry.kind === "materials").map(entry => [entry.id, entry]));
// ShopGoods 7.2: each fate has separate Primogem, Starglitter and monthly Stardust offers.
const prices = [{ id: "201", count: 160 }, { id: "221", count: 5 }, { id: "222", count: 75, limit: 5 }];
const rows = computed(() => ["223", "224"].flatMap(id => prices
  .filter(price => props.materialId === id || props.materialId === price.id)
  .map(price => ({ price, product: id, parts: [items.get(price.id)!, items.get(id)!] }))));
</script>
<template>
  <div class="wish-exchange">
    <div v-for="row in rows" :key="row.product + row.price.id" class="exchange-row">
      <template v-for="(item, index) in row.parts" :key="item.id">
        <span v-if="index" aria-label="兑换为">→</span>
        <component :is="item.id === materialId ? 'span' : NuxtLink"
          v-bind="item.id === materialId ? {} : { to: materialDetailRoute(item.id) }" class="exchange-item">
          <ArchiveImage :src="item.image" alt="" />{{ item.name }} ×{{ index ? 1 : row.price.count }}
        </component>
      </template>
      <small v-if="row.price.limit">每月限购 {{ row.price.limit }} 个</small>
    </div>
  </div>
</template>
<style scoped>
.exchange-row { display:flex; align-items:center; flex-wrap:wrap; gap:6px; font-size:13px; }
.exchange-row + .exchange-row { border-top:1px solid var(--line); margin-top:7px; padding-top:7px; }
.exchange-item { display:inline-flex; align-items:center; gap:5px; }
.exchange-item img { width:30px; height:30px; object-fit:contain; background:var(--drop-soft); border-radius:4px; }
a.exchange-item { color:var(--green); }
.exchange-row small { font-size:12px; color:var(--drop-muted); }
</style>
