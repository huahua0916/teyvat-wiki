<script setup lang="ts">
import { domainDay } from "~/utils/domain-day";
const props = defineProps<{ days: string[] }>();
const server = ref<"asia" | "europe" | "america">("asia");
const now = ref<number>();
let timer: ReturnType<typeof setInterval> | undefined;
onMounted(() => {
  now.value = Date.now();
  timer = setInterval(() => (now.value = Date.now()), 60000);
});
onBeforeUnmount(() => clearInterval(timer));
const day = computed(() =>
  now.value === undefined ? "" : domainDay(now.value, server.value),
);
const open = computed(() => props.days.includes(day.value));
</script>
<template>
  <div class="domain-open-status">
    <label
      >服务器<AppSelect
        v-model="server"
        label="秘境开放日服务器"
        archive-menu
        :options="[
          { value: 'asia', label: '国服 / 亚服' },
          { value: 'europe', label: '欧服' },
          { value: 'america', label: '美服' },
        ]" /></label
    ><strong v-if="day" :class="{ open }"
      >{{ day }} · {{ open ? "今日开放" : "今日未开放" }}</strong
    ><small>按服务器凌晨 4 点换日</small>
  </div>
</template>
<style scoped>
.domain-open-status {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  width: 100%;
  font-size: 11px;
}
.domain-open-status label {
  display: flex;
  align-items: center;
  gap: 8px;
  white-space: nowrap;
}
.domain-open-status strong {
  color: #93763c;
}
.domain-open-status strong.open {
  color: #426750;
}
.domain-open-status small {
  color: #8b987e;
  font-size: 10px;
}
</style>
