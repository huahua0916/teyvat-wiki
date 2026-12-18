<script setup lang="ts">
import { NuxtLink } from '#components';

const { wishEntryEnabled } = useAppConfig();
const entries: { name: string; to?: string; description: string; icon: string }[] = [
  {
    name: "抽卡分析",
    to: wishEntryEnabled ? "/wishes" : undefined,
    description: "抽卡次数 · 出金统计",
    icon: "M3 3v18h18M7 17v-4m5 4V9m5 8v-6M17 2l1.2 3.3L21.5 6.5l-3.3 1.2L17 11l-1.2-3.3-3.3-1.2 3.3-1.2Z",
  },
  {
    name: "深境螺旋",
    description: "历期敌人 · 渊月祝福",
    icon: "M12 21a9 9 0 1 1 9-9 7 7 0 1 1-7-7 5 5 0 1 1-5 5 3 3 0 1 1 3 3",
  },
  {
    name: "幽境危战",
    description: "历期首领 · 挑战机制",
    icon: "M14 7l4-4h3v3L9 18l-3-3 5-5M7 13l4 4M3 21l4.5-4.5M3 18l3 3M9 12 3 6V3h3l6 6m3 3 3 3-3 3-3-3m1 2 4-4m-.5 3.5L21 21m-3 0 3-3",
  },
  {
    name: "历史卡池",
    description: "角色祈愿 · 武器祈愿",
    icon: "M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM7 3v4m10-4v4M3 10h18m-9 2 1 2.5 2.5 1-2.5 1L12 19l-1-2.5-2.5-1 2.5-1Z",
  },
];
</script>

<template>
  <HomeFeaturePanel
    anchor="history"
    title="旅途回顾"
    eyebrow="YUEHAITING HISTORY"
    description="查看祈愿与挑战记录"
    tone="history"
  >
    <div class="history-entries">
      <component
        v-for="entry in entries"
        :key="entry.name"
        :is="entry.to ? NuxtLink : 'button'"
        class="history-entry"
        v-bind="entry.to ? { to: entry.to, 'aria-label': entry.name } : {
          type: 'button', disabled: true, 'aria-label': `${entry.name}，待开放`
        }"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="entry.icon" /></svg>
        <span class="entry-status">{{ entry.to ? '导入记录' : '待开放' }}</span>
        <strong>{{ entry.name }}<span v-if="entry.to" aria-hidden="true">↗</span></strong>
        <span class="entry-description">{{ entry.description }}</span>
      </component>
    </div>
  </HomeFeaturePanel>
</template>

<style scoped>
.history-entries {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}
.history-entry {
  container-type: inline-size;
  display: grid;
  grid-template-columns: 1fr auto;
  align-items: center;
  padding: 16px 18px;
  border: 1px solid var(--panel-line);
  border-radius: 9px;
  background: #fbfcfa;
  text-align: left;
  color: #465e56;
  cursor: not-allowed;
  opacity: 1;
}
.history-entry svg {
  width: 28px;
  height: 28px;
  fill: none;
  stroke: #668578;
  stroke-width: 1.3;
  stroke-linecap: round;
  stroke-linejoin: round;
}
a.history-entry { cursor: pointer; color: #305648; background: #fffefa; }
a.history-entry:hover { border-color: #94b4a1; }
a.history-entry strong { display: flex; justify-content: space-between; }
a.history-entry strong span { color: #759582; font-weight: 400; }
a.history-entry .entry-status { color: #35654e; }
.entry-status {
  padding: 3px 7px;
  border-radius: 4px;
  background: #ecf2ee;
  color: #596e63;
  font-size: 10px;
}
.history-entry strong {
  grid-column: 1 / -1;
  margin: 9px 0 5px;
  font-size: clamp(18px, 16.5cqi, 21px);
}
.entry-description {
  grid-column: 1 / -1;
  color: #64756e;
  font-size: 12px;
  line-height: 1.6;
}
@media (max-width: 760px) {
  .history-entries { gap: 6px; }
  .history-entry {
    display: flex;
    flex-direction: column;
    padding: 8px 0;
    min-height: 88px;
    border: 0;
    background: transparent;
    text-align: center;
  }
  .history-entry svg {
    width: 40px;
    height: 40px;
    padding: 7px;
    border-radius: 12px;
    border: 1px dashed #c8d9d1;
    background: #eff5f1;
  }
  a.history-entry { background: transparent; }
  a.history-entry:hover { background: #eff5f1; }
  a.history-entry svg { border-color: transparent; background: #e6f2ec; stroke: #417960; }
  a.history-entry strong span { display: none; }
  .history-entry strong {
    margin: 7px 0 2px;
    font-size: clamp(10px, 16.5cqi, 12px);
    line-height: 1.5;
  }
  .entry-status {
    order: 1;
    padding: 0;
    background: transparent;
    font-size: 11px;
    line-height: 1.5;
  }
  .entry-description { display: none; }
}
</style>
