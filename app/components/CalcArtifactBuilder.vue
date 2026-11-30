<script setup lang="ts">
import { sets } from "~/calculator/gear";
import { slots } from "~/calculator/engine";
import {
  presetArtifactLayout,
  validArtifactLayout,
} from "~/calculator/artifact-layout";
import type { ArtifactMode } from "~/calculator/artifact-layout";
const props = defineProps<{ open: boolean; equipped: string[] }>();
const emit = defineEmits<{ close: []; apply: [ids: string[]] }>();
const { entries } = useCatalog();
const images = new Map(
  entries.filter((e) => e.kind === "artifacts").map((e) => [e.id, e.image]),
);
const items = sets
  .map((s) => ({ ...s, image: images.get(String(s.catalogId)) ?? "" }))
  .sort((a, b) =>
    a.id === "none"
      ? -1
      : b.id === "none"
        ? 1
        : b.rarity - a.rarity || a.catalogId - b.catalogId,
  );
const info = (id: string) => items.find((s) => s.id === id);
const dialog = ref<HTMLDialogElement>();
const mode = ref<ArtifactMode>("four");
const original = ref<string[]>([]);
const draft = ref<string[]>([]);
const chosen = ref<string[]>(["", ""]);
const spare = ref(3);
const target = ref(0);
const query = ref("");
const rarity = ref(0);
const modes = [
  { id: "four", name: "四件套" },
  { id: "two", name: "2+2" },
  { id: "custom", name: "逐件自定义" },
] as const;
const counts = computed(() =>
  draft.value.reduce<Record<string, number>>((all, id) => {
    all[id] = (all[id] ?? 0) + 1;
    return all;
  }, {}),
);
const activeEffects = computed(() =>
  items
    .filter(
      (s) => s.id !== "none" && (counts.value[s.id] ?? 0) >= (s.one ? 1 : 2),
    )
    .map((s) => ({
      id: s.id,
      name: s.name,
      description:
        s.one ||
        [s.two, (counts.value[s.id] ?? 0) >= 4 ? s.four : ""]
          .filter(Boolean)
          .join(" "),
    })),
);
const presetReady = computed(
  () =>
    mode.value === "custom" ||
    (chosen.value[0] &&
      (mode.value === "four" ||
        (chosen.value[1] && chosen.value[0] !== chosen.value[1]))),
);
const canApply = computed(
  () => !!presetReady.value && validArtifactLayout(draft.value),
);
const currentId = computed(() =>
  mode.value === "custom"
    ? draft.value[target.value]
    : chosen.value[target.value],
);
const targetName = computed(() =>
  mode.value === "custom"
    ? slots[target.value]
    : mode.value === "four"
      ? "四件套"
      : `第 ${target.value + 1} 组 · 两件套`,
);
const filtered = computed(() =>
  items.filter((s) => {
    if (
      mode.value === "custom"
        ? !s.slots.includes(target.value)
        : s.id === "none" || s.slots.length !== 5
    )
      return false;
    if (mode.value === "two" && s.id === chosen.value[1 - target.value])
      return false;
    return (
      (!rarity.value || s.rarity === rarity.value) &&
      `${s.name} ${s.one} ${s.two} ${s.four}`.includes(query.value.trim())
    );
  }),
);
const orderedSlots = computed(() =>
  [0, 1, 2, 3, 4].filter((i) => i !== spare.value),
);
function groupLabel(index: number) {
  const assigned = orderedSlots.value.filter(
    (i) => draft.value[i] === chosen.value[index],
  );
  const indices =
    presetReady.value && assigned.length
      ? assigned
      : mode.value === "four"
        ? orderedSlots.value
        : orderedSlots.value.slice(index * 2, index * 2 + 2);
  return indices.map((i) => slots[i]).join(" / ");
}
function inferChoices() {
  const eligible = Object.entries(counts.value)
    .filter(([id]) => id !== "none" && info(id)?.slots.length === 5)
    .sort((a, b) => b[1] - a[1]);
  chosen.value =
    mode.value === "four"
      ? [eligible.find(([, n]) => n >= 4)?.[0] ?? "", ""]
      : [
          eligible.filter(([, n]) => n >= 2)[0]?.[0] ?? "",
          eligible.filter(([, n]) => n >= 2)[1]?.[0] ?? "",
        ];
}
function changeMode(value: ArtifactMode) {
  mode.value = value;
  target.value = 0;
  query.value = "";
  rarity.value = 0;
  inferChoices();
}
function changeTarget(index: number) {
  target.value = index;
  query.value = "";
}
function updatePreset() {
  if (mode.value !== "custom" && presetReady.value)
    draft.value = presetArtifactLayout(
      original.value,
      mode.value,
      chosen.value.slice(0, mode.value === "four" ? 1 : 2),
      spare.value,
    );
}
function choose(id: string) {
  if (!filtered.value.some((s) => s.id === id)) return;
  if (mode.value === "custom") draft.value[target.value] = id;
  else {
    chosen.value[target.value] = id;
    updatePreset();
    if (mode.value === "two" && !chosen.value[1 - target.value])
      changeTarget(1 - target.value);
  }
}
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
      original.value = [...props.equipped];
      draft.value = [...props.equipped];
      spare.value = 3;
      target.value = 0;
      query.value = "";
      rarity.value = 0;
      const sizes = Object.entries(counts.value)
        .filter(([id]) => id !== "none")
        .map(([, n]) => n);
      mode.value = sizes.some((n) => n >= 4)
        ? "four"
        : sizes.filter((n) => n >= 2).length === 2
          ? "two"
          : sizes.length
            ? "custom"
            : "four";
      inferChoices();
      if (mode.value !== "custom" && chosen.value[0]) {
        const spareIndex = draft.value.findIndex(
          (id) => !chosen.value.includes(id),
        );
        if (spareIndex >= 0) spare.value = spareIndex;
        else if (
          mode.value === "two" &&
          (counts.value[draft.value[3]!] ?? 0) < 3
        ) {
          spare.value = draft.value.findIndex(
            (id) => (counts.value[id] ?? 0) >= 3,
          );
        }
      }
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
    class="equipment-picker artifact-builder"
    aria-labelledby="artifact-builder-title"
    aria-describedby="artifact-builder-help"
    @cancel.prevent="emit('close')"
    @click="backdrop"
  >
    <div class="picker-shell">
      <header class="picker-heading">
        <div>
          <span class="picker-eyebrow">ARTIFACT LOADOUT</span>
          <h2 id="artifact-builder-title">选择圣遗物搭配</h2>
          <p id="artifact-builder-help">
            在同一个窗口完成套装与部位分配，确认后应用，保留全部主、副词条。
          </p>
        </div>
        <button
          type="button"
          class="picker-close"
          aria-label="关闭圣遗物搭配"
          @click="emit('close')"
        >
          ×
        </button>
      </header>
      <div class="artifact-builder-body">
        <aside class="artifact-plan" aria-label="搭配方案">
          <div class="artifact-modes" aria-label="搭配方式">
            <button
              v-for="item in modes"
              :key="item.id"
              type="button"
              :aria-pressed="mode === item.id"
              @click="changeMode(item.id)"
            >
              {{ item.name }}
            </button>
          </div>
          <template v-if="mode !== 'custom'">
            <p class="artifact-plan-label">
              {{
                mode === "four" ? "选择一套，装备四件" : "选择两套，各装备两件"
              }}
            </p>
            <button
              v-for="index in mode === 'four' ? [0] : [0, 1]"
              :key="index"
              type="button"
              class="artifact-target"
              :class="{ active: target === index }"
              :aria-pressed="target === index"
              :aria-label="
                mode === 'four' ? '选择四件套' : `选择第${index + 1}组两件套`
              "
              @click="changeTarget(index)"
            >
              <ArchiveImage
                :src="info(chosen[index]!)?.image ?? ''"
                :alt="info(chosen[index]!)?.name ?? '待选择'"
              />
              <span
                ><small>{{
                  mode === "four" ? "四件套" : `第 ${index + 1} 组 · 两件套`
                }}</small
                ><strong>{{
                  info(chosen[index]!)?.name ?? "点击套装卡片选择"
                }}</strong
                ><small>{{ groupLabel(index) }}</small></span
              >
            </button>
            <label class="artifact-spare"
              >保留原装备的部位<AppSelect
                label="保留原装备的部位"
                v-model="spare"
                :options="slots.map((name, i) => ({ value: i, label: name }))"
                @change="updatePreset"
            /></label>
            <p class="artifact-spare-note">
              {{ slots[spare] }}：{{ info(original[spare]!)?.name }}
            </p>
          </template>
          <template v-else>
            <p class="artifact-plan-label">选择部位，再点击套装卡片</p>
            <button
              v-for="(name, index) in slots"
              :key="name"
              type="button"
              class="artifact-target custom-target"
              :class="{ active: target === index }"
              :aria-pressed="target === index"
              :aria-label="`配置${name}套装`"
              @click="changeTarget(index)"
            >
              <ArchiveImage
                :src="info(draft[index]!)?.image ?? ''"
                :alt="info(draft[index]!)?.name ?? ''"
              /><span
                ><small>{{ name }}</small
                ><strong>{{ info(draft[index]!)?.name }}</strong></span
              >
            </button>
          </template>
          <details class="artifact-effect-preview">
            <summary>查看已激活效果 · {{ activeEffects.length }} 套</summary>
            <p v-if="!activeEffects.length">尚未组成套装。</p>
            <div v-for="effect in activeEffects" :key="effect.id">
              <strong>{{ effect.name }}</strong>
              <p>{{ effect.description }}</p>
            </div>
          </details>
        </aside>
        <div class="artifact-library">
          <div class="picker-tools">
            <div class="artifact-library-title">
              <strong>正在选择：{{ targetName }}</strong
              ><span>{{ filtered.length }} 个选项</span>
            </div>
            <label class="picker-search"
              ><span aria-hidden="true">⌕</span
              ><input
                v-model="query"
                autofocus
                type="search"
                aria-label="搜索搭配套装"
                placeholder="搜索套装名称或效果"
            /></label>
            <div class="picker-filter" aria-label="圣遗物星级筛选">
              <button
                v-for="n in [0, 5, 4, 3]"
                :key="n"
                type="button"
                :aria-pressed="rarity === n"
                @click="rarity = n"
              >
                {{ n ? `${n} 星` : "全部" }}
              </button>
            </div>
          </div>
          <div class="picker-results">
            <div v-if="filtered.length" class="picker-grid">
              <button
                v-for="item in filtered"
                :key="item.id"
                type="button"
                class="picker-item"
                :class="{ chosen: currentId === item.id }"
                :data-rarity="item.rarity"
                :aria-label="`选用${item.name}`"
                :aria-pressed="currentId === item.id"
                @click="choose(item.id)"
              >
                <span class="picker-art"
                  ><ArchiveImage :src="item.image" :alt="item.name" /><span
                    v-if="currentId === item.id"
                    class="picker-selected"
                    >✓ 已选</span
                  ><span class="picker-stars">{{
                    "✦".repeat(item.rarity)
                  }}</span></span
                ><span class="picker-copy"
                  ><strong>{{ item.name }}</strong
                  ><span>{{
                    mode === "four" ? item.four : item.one || item.two
                  }}</span></span
                >
              </button>
            </div>
            <div v-else class="picker-empty">
              <h3>没有匹配的套装</h3>
              <p>试试其他名称或星级。</p>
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
        </div>
      </div>
      <footer class="artifact-builder-footer">
        <p role="status">
          {{
            canApply
              ? "搭配已就绪 · 所有词条保持原样"
              : mode === "two"
                ? "请选择两套不同的圣遗物"
                : "请选择一套圣遗物"
          }}
        </p>
        <div>
          <button type="button" class="artifact-cancel" @click="emit('close')">
            取消</button
          ><button
            type="button"
            class="artifact-apply"
            :disabled="!canApply"
            @click="emit('apply', [...draft])"
          >
            确认搭配
          </button>
        </div>
      </footer>
    </div>
  </dialog>
</template>

<style scoped src="~/assets/equipment-picker.css"></style>
<style scoped>
.artifact-builder .picker-heading {
  padding: 19px 24px 15px;
  border-bottom: 1px solid #dfe6dc;
}
.artifact-builder .picker-heading h2 {
  font-size: 24px;
  margin: 4px 0 6px;
}
.artifact-builder-body {
  display: grid;
  grid-template-columns: 270px minmax(0, 1fr);
  flex: 1;
  min-height: 0;
}
.artifact-plan {
  padding: 18px;
  background: #eef3ec;
  border-right: 1px solid #dce5d7;
  overflow: auto;
  overscroll-behavior: contain;
}
.artifact-modes {
  display: flex;
  gap: 4px;
  padding: 3px;
  background: #e1e9df;
  border-radius: 8px;
}
.artifact-modes button {
  flex: 1;
  white-space: nowrap;
  padding: 9px 4px;
  border: 0;
  border-radius: 6px;
  background: none;
  color: #6a7a69;
  font-size: 11px;
  font-family: inherit;
  cursor: pointer;
}
.artifact-modes button[aria-pressed="true"] {
  background: var(--action-soft-hover);
  color: var(--action-text);
  font-weight: 600;
  box-shadow: inset 0 0 0 1px var(--action-border);
}
.artifact-plan-label {
  font-size: 11px;
  color: #74816f;
  line-height: 1.6;
  margin: 18px 0 10px;
}
.artifact-target {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 10px 8px;
  border: 1px solid #d6dfd1;
  background: #fffefa;
  border-radius: 9px;
  text-align: left;
  color: #355d4f;
  margin-bottom: 10px;
  font-family: inherit;
  cursor: pointer;
}
.artifact-target.active {
  border-color: #54765c;
  box-shadow: 0 0 0 1px #54765c;
}
.artifact-target :deep(img),
.artifact-target :deep(.image-placeholder) {
  width: 48px;
  height: 54px;
  object-fit: contain;
  flex-shrink: 0;
}
.artifact-target > span {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}
.artifact-target small {
  font-size: 10px;
  line-height: 1.6;
  color: #7a8775;
}
.artifact-target strong {
  font-size: 12px;
  line-height: 1.6;
}
.custom-target {
  padding: 7px 8px;
}
.custom-target :deep(img),
.custom-target :deep(.image-placeholder) {
  width: 34px;
  height: 38px;
}
.artifact-spare {
  display: flex;
  flex-direction: column;
  gap: 8px;
  font-size: 11px;
  color: #74816f;
  margin-top: 18px;
}
.artifact-spare-note {
  font-size: 10px;
  line-height: 1.6;
  color: #86917f;
  margin: 8px 0;
}
.artifact-effect-preview {
  margin-top: 18px;
  padding-top: 14px;
  border-top: 1px solid #d5dfd0;
  font-size: 11px;
  line-height: 1.8;
}
.artifact-effect-preview summary {
  cursor: pointer;
  color: #607b61;
}
.artifact-effect-preview div {
  margin-top: 12px;
}
.artifact-effect-preview p {
  margin-top: 5px;
  color: #7d8877;
}
.artifact-library {
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  background: #f8f9f4;
}
.artifact-library .picker-tools {
  padding: 15px 20px 0;
  background: #fffefa;
}
.artifact-library-title {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 12px;
  font-size: 11px;
  color: #82907e;
}
.artifact-library-title strong {
  font-weight: 500;
  color: #45654c;
}
.artifact-library .picker-filter {
  margin: 10px 0;
}
.artifact-library .picker-results {
  padding: 18px 20px;
}
.artifact-library .picker-grid {
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}
.artifact-library .picker-art {
  height: 95px;
}
.artifact-library .picker-art :deep(img) {
  width: 82px;
  height: 82px;
}
.artifact-library .picker-copy {
  padding: 10px;
  gap: 6px;
}
.artifact-library .picker-copy strong {
  font-size: 12px;
}
.artifact-library .picker-copy > span {
  font-size: 10px;
}
.artifact-builder-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 24px;
  background: #fffefa;
  border-top: 1px solid #dce4d6;
}
.artifact-builder-footer p {
  font-size: 11px;
  color: #75846f;
  margin: 0;
}
.artifact-builder-footer > div {
  display: flex;
  gap: 10px;
}
.artifact-builder-footer button {
  padding: 10px 22px;
  border: 1px solid #d3decd;
  border-radius: 7px;
  font-size: 12px;
  font-family: inherit;
  cursor: pointer;
}
.artifact-cancel {
  background: #fffefa;
  color: #617960;
}
.artifact-apply {
  background: #355d4f;
  color: white;
  border-color: #355d4f !important;
}
.artifact-apply:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
@media (max-width: 850px) {
  .artifact-builder-body {
    grid-template-columns: 235px minmax(0, 1fr);
  }
  .artifact-plan {
    padding: 14px;
  }
  .artifact-library .picker-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
@media (max-width: 600px) {
  .artifact-builder .picker-heading {
    padding: 14px 16px 12px;
  }
  .artifact-builder .picker-heading h2 {
    font-size: 20px;
  }
  .artifact-builder .picker-heading p {
    font-size: 10px;
  }
  .artifact-builder-body {
    display: flex;
    flex-direction: column;
    overflow: auto;
    overscroll-behavior: contain;
  }
  .artifact-plan {
    padding: 12px 14px;
    border-right: 0;
    border-bottom: 1px solid #dce5d7;
    overflow: visible;
    flex-shrink: 0;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }
  .artifact-modes,
  .artifact-plan-label,
  .artifact-spare-note,
  .artifact-effect-preview {
    grid-column: 1/-1;
  }
  .artifact-plan-label {
    margin: 3px 0 0;
  }
  .artifact-target {
    margin: 0;
    gap: 5px;
    padding: 8px 5px;
  }
  .artifact-target :deep(img),
  .artifact-target :deep(.image-placeholder) {
    width: 34px;
    height: 40px;
  }
  .artifact-target strong {
    font-size: 11px;
  }
  .artifact-target small {
    font-size: 9px;
  }
  .artifact-target small:last-child {
    display: none;
  }
  .custom-target small:last-child {
    display: block;
  }
  .artifact-spare {
    margin: 0;
    gap: 4px;
    font-size: 10px;
  }
  .artifact-spare-note {
    margin: 0;
  }
  .artifact-effect-preview {
    margin: 0;
    padding-top: 6px;
  }
  .artifact-library {
    flex-shrink: 0;
    min-height: 280px;
  }
  .artifact-library .picker-tools {
    padding: 12px 14px 0;
  }
  .artifact-library .picker-results {
    overflow: visible;
    padding: 14px;
  }
  .artifact-library .picker-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .artifact-library .picker-art {
    height: 110px;
  }
  .artifact-library .picker-art :deep(img) {
    width: 96px;
    height: 96px;
  }
  .artifact-builder-footer {
    padding: 11px 14px;
    align-items: center;
  }
  .artifact-builder-footer p {
    max-width: 130px;
    font-size: 10px;
    line-height: 1.6;
  }
  .artifact-builder-footer button {
    padding: 10px 14px;
  }
  .artifact-builder-footer > div {
    gap: 6px;
  }
}
</style>
