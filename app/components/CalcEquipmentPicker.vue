<script setup lang="ts">
interface PickerItem {
  id: string;
  name: string;
  image: string;
  rarity: number;
  description: string;
}
const props = defineProps<{
  hint?: string;
  open: boolean;
  title: string;
  subtitle: string;
  items: PickerItem[];
  selected: string;
  kind: "weapon" | "artifact";
}>();
const emit = defineEmits<{ close: []; choose: [id: string] }>();
const dialog = ref<HTMLDialogElement>();
const query = ref("");
const rarity = ref(0);
const filtered = computed(() =>
  props.items.filter(
    (item) =>
      (!rarity.value || item.rarity === rarity.value) &&
      `${item.name} ${item.description}`.includes(query.value.trim()),
  ),
);
const rarities = computed(() =>
  [...new Set(props.items.map((item) => item.rarity).filter(Boolean))].sort(
    (a, b) => b - a,
  ),
);
const current = computed(() =>
  props.items.find((item) => item.id === props.selected),
);
let oldOverflow: string | undefined;
function unlock() {
  if (oldOverflow !== undefined) {
    document.body.style.overflow = oldOverflow;
    oldOverflow = undefined;
  }
}
watch(
  () => props.open,
  async (open) => {
    if (open) {
      query.value = "";
      rarity.value = 0;
      await nextTick();
      if (!props.open || !dialog.value || dialog.value.open) return;
      oldOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      dialog.value.showModal();
    } else {
      dialog.value?.close();
      unlock();
    }
  },
  { flush: "post" },
);
onBeforeUnmount(unlock);
function backdrop(event: MouseEvent) {
  if (event.target !== dialog.value) return;
  const rect = dialog.value.getBoundingClientRect();
  if (
    event.clientX < rect.left ||
    event.clientX > rect.right ||
    event.clientY < rect.top ||
    event.clientY > rect.bottom
  )
    emit("close");
}
</script>

<template>
  <dialog
    ref="dialog"
    class="equipment-picker"
    :class="kind"
    aria-labelledby="equipment-picker-title"
    aria-describedby="equipment-picker-subtitle"
    @cancel.prevent="emit('close')"
    @click="backdrop"
  >
    <div class="picker-shell">
      <header class="picker-heading">
        <div>
          <span class="picker-eyebrow">{{
            kind === "weapon" ? "WEAPON ARCHIVE" : "ARTIFACT ARCHIVE"
          }}</span>
          <h2 id="equipment-picker-title">{{ title }}</h2>
          <p id="equipment-picker-subtitle">{{ subtitle }}</p>
        </div>
        <button
          type="button"
          class="picker-close"
          :aria-label="`关闭${title}`"
          @click="emit('close')"
        >
          ×
        </button>
      </header>
      <div class="picker-tools">
        <label class="picker-search"
          ><span aria-hidden="true">⌕</span
          ><input
            v-model="query"
            autofocus
            type="search"
            :aria-label="kind === 'weapon' ? '搜索武器' : '搜索圣遗物'"
            :placeholder="
              kind === 'weapon'
                ? '搜索名称或副属性，如：若水、暴击'
                : '搜索套装或效果，如：乐团、元素精通'
            "
        /></label>
        <div class="picker-filter" aria-label="星级筛选">
          <button
            type="button"
            :aria-pressed="rarity === 0"
            @click="rarity = 0"
          >
            全部
          </button>
          <button
            v-for="n in rarities"
            :key="n"
            type="button"
            :aria-pressed="rarity === n"
            @click="rarity = n"
          >
            {{ n }} 星
          </button>
        </div>
        <div class="picker-count" role="status">
          {{ filtered.length }} 件可选<span>点击卡片即可更换</span>
        </div>
      </div>
      <div class="picker-results">
        <div v-if="filtered.length" class="picker-grid">
          <button
            v-for="item in filtered"
            :key="item.id"
            type="button"
            class="picker-item"
            :class="{ chosen: selected === item.id }"
            :data-rarity="item.rarity"
            :aria-label="`选择${item.name}`"
            :aria-pressed="selected === item.id"
            @click="emit('choose', item.id)"
          >
            <span class="picker-art"
              ><ArchiveImage :src="item.image" :alt="item.name" /><span
                v-if="selected === item.id"
                class="picker-selected"
                >✓ 已装备</span
              ><span class="picker-stars" :aria-label="`${item.rarity} 星`">{{
                "✦".repeat(item.rarity)
              }}</span></span
            >
            <span class="picker-copy"
              ><strong>{{ item.name }}</strong
              ><span>{{ item.description }}</span></span
            >
          </button>
        </div>
        <div v-else class="picker-empty">
          <span aria-hidden="true">⌕</span>
          <h3>没有找到匹配的装备</h3>
          <p>试试其他名称，或清除星级筛选。</p>
          <button
            type="button"
            @click="
              query = '';
              rarity = 0;
            "
          >
            清除筛选
          </button>
        </div>
      </div>
      <footer class="picker-footer">
        <span
          >当前装备 <strong>{{ current?.name || "尚未选择" }}</strong></span
        ><small>{{
          hint ||
          (kind === "weapon"
            ? "保留等级与精炼，超出新武器上限时自动调整。"
            : "仅更换当前部位的套装，保留手填主、副词条。")
        }}</small>
      </footer>
    </div>
  </dialog>
</template>

<style scoped src="~/assets/equipment-picker.css"></style>
