<script setup lang="ts" generic="T extends string | number">
const props = withDefaults(
  defineProps<{
    modelValue?: T;
    options: readonly { value: T; label: string; image?: string; group?: string; disabled?: boolean }[];
    label: string;
    disabled?: boolean;
    placeholder?: string;
    searchMode?: "auto" | "off";
    compact?: boolean;
    archiveMenu?: boolean | "responsive" | "region";
    minMenuWidth?: number;
    fitOptions?: boolean;
  }>(),
  { placeholder: "请选择", searchMode: "auto", compact: false },
);
const emit = defineEmits<{
  "update:modelValue": [value: T];
  change: [value: T];
}>();
const id = useId();
const trigger = ref<HTMLButtonElement>();
const panel = ref<HTMLDivElement>();
const search = ref<HTMLInputElement>();
const host = shallowRef<Element>();
const open = ref(false);
const desktopArchive = ref(false);
const regionMenu = computed(() => props.archiveMenu === "region");
const alignToTrigger = computed(() => desktopArchive.value || props.archiveMenu === "responsive" || regionMenu.value);
const query = ref("");
const active = ref(-1);
const position = ref<Record<string, string>>({});
const searchable = computed(() => props.searchMode !== "off" && props.options.length >= 8);
const selected = computed(() =>
  props.options.find((item) => item.value === props.modelValue),
);
const filtered = computed(() =>
  props.options.filter((item) =>
    item.label
      .toLocaleLowerCase()
      .includes(query.value.trim().toLocaleLowerCase()),
  ),
);
const optionId = (index: number) => `${id}-option-${index}`;
const activeId = computed(() =>
  open.value && active.value >= 0 ? optionId(active.value) : undefined,
);
function place() {
  if (!open.value || !trigger.value || !panel.value) return;
  const rect = trigger.value.getBoundingClientRect();
  desktopArchive.value = !!props.archiveMenu && window.innerWidth > 760;
  const compact = props.compact || desktopArchive.value;
  const viewportWidth = document.documentElement.clientWidth;
  const menuWidth = alignToTrigger.value ? rect.width : Math.max(rect.width, compact ? 152 : 208);
  let width = Math.min(Math.max(menuWidth, props.minMenuWidth ?? 0), viewportWidth - 24);
  let left = Math.max(12, Math.min(rect.left, viewportWidth - width - 12));
  if (props.fitOptions) {
    const bounds = trigger.value.closest('dialog, article')?.getBoundingClientRect();
    const start = Math.max(8, (bounds?.left ?? 0) + 4);
    const end = Math.min(viewportWidth - 8, (bounds?.right ?? viewportWidth) - 4);
    const popup = panel.value;
    popup.style.width = 'max-content';
    popup.style.minWidth = Math.min(Math.max(rect.width, props.minMenuWidth ?? 0), end - start) + 'px';
    popup.style.maxWidth = (end - start) + 'px';
    width = popup.getBoundingClientRect().width;
    popup.style.width = width + 'px';
    left = Math.max(start, Math.min(rect.left, end - width));
  }
  const below = window.innerHeight - rect.bottom - 18;
  const above = rect.top - 18;
  const maxHeight = compact ? 224 : 340;
  const rowHeight = compact ? 30 : regionMenu.value ? 34 : 44;
  const desired = Math.min(
    maxHeight,
    filtered.value.length * rowHeight + (searchable.value ? 64 : 10),
  );
  const upwards = below < desired && above > below;
  position.value = {
    width: `${width}px`,
    left: `${left}px`,
    maxHeight: `${Math.max(80, Math.min(maxHeight, upwards ? above : below))}px`,
    top: upwards ? "auto" : `${rect.bottom + 6}px`,
    bottom: upwards ? `${window.innerHeight - rect.top + 6}px` : "auto",
  };
}
function reveal() {
  panel.value
    ?.querySelector(`#${CSS.escape(optionId(active.value))}`)
    ?.scrollIntoView({ block: "nearest" });
}
function close(focus = false) {
  panel.value?.hidePopover();
  open.value = false;
  if (focus) trigger.value?.focus({ preventScroll: true });
}
function enabledIndex(start: number, step = 1) {
  const items = filtered.value;
  for (let i = 0; i < items.length; i++) {
    const index = (start + i * step + items.length) % items.length;
    if (!items[index]?.disabled) return index;
  }
  return -1;
}
function selectedIndex(last = false) {
  const index = filtered.value.findIndex(item => item.value === props.modelValue && !item.disabled);
  return index >= 0 ? index : last ? enabledIndex(filtered.value.length - 1, -1) : enabledIndex(0);
}
async function show(last = false) {
  if (props.disabled || !props.options.length || open.value) return;
  host.value = trigger.value?.closest("dialog") ?? document.body;
  query.value = "";
  open.value = true;
  active.value = selectedIndex(last);
  await nextTick();
  if (!open.value || !panel.value) return;
  panel.value.showPopover();
  place();
  if (searchable.value) search.value?.focus({ preventScroll: true });
  await nextTick();
  reveal();
}
function choose(index: number) {
  const item = filtered.value[index];
  if (!item || item.disabled || props.disabled) return;
  emit("update:modelValue", item.value);
  if (item.value !== props.modelValue) emit("change", item.value);
  close(true);
}
function onKey(event: KeyboardEvent) {
  if (event.key === "Escape" && open.value) {
    event.preventDefault();
    event.stopPropagation();
    close(true);
    return;
  }
  if (event.key === "Tab") {
    if (open.value) close(true);
    return;
  }
  if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
    if (!open.value && !["ArrowDown", "ArrowUp"].includes(event.key)) return;
    event.preventDefault();
    if (!open.value) {
      void show(event.key === "ArrowUp");
      return;
    }
    const step = event.key === "ArrowDown" ? 1 : -1;
    if (event.key === "Home") active.value = enabledIndex(0);
    else if (event.key === "End") active.value = enabledIndex(filtered.value.length - 1, -1);
    else active.value = enabledIndex(active.value + step, step);
    void nextTick(reveal);
  } else if (
    (event.key === "Enter" || event.key === " ") &&
    event.target !== search.value
  ) {
    event.preventDefault();
    if (open.value) choose(active.value);
    else void show();
  } else if (event.key === "Enter" && open.value) {
    event.preventDefault();
    choose(active.value);
  }
}
function toggle(event: Event) {
  if ((event as ToggleEvent).newState === "closed") open.value = false;
}
watch(query, async () => {
  // Clearing a previous search before opening must not override the selected row.
  if (!open.value) return;
  active.value = enabledIndex(0);
  await nextTick();
  place();
  reveal();
}, { flush: "sync" });
watch(
  () => props.disabled,
  (disabled) => {
    if (disabled) close();
  },
);
watch(
  () => props.options,
  async () => {
    if (!open.value) return;
    if (!props.options.length) {
      close();
      return;
    }
    active.value = selectedIndex();
    await nextTick();
    place();
  },
);
let resizeObserver: ResizeObserver | undefined;
function onScroll(event: Event) {
  if (event.target instanceof Node && panel.value?.contains(event.target))
    return;
  place();
}
watch(open, (value) => {
  if (value) {
    window.addEventListener("resize", place);
    document.addEventListener("scroll", onScroll, true);
    resizeObserver = new ResizeObserver(place);
    if (trigger.value) resizeObserver.observe(trigger.value);
  } else cleanup();
});
function cleanup() {
  window.removeEventListener("resize", place);
  document.removeEventListener("scroll", onScroll, true);
  resizeObserver?.disconnect();
  resizeObserver = undefined;
}
onBeforeUnmount(cleanup);
</script>

<template>
  <span class="app-select" :class="{ 'is-open': open }">
    <button
      ref="trigger"
      type="button"
      class="app-select-trigger"
      role="combobox"
      :aria-label="label"
      aria-haspopup="listbox"
      :aria-expanded="open"
      :aria-controls="`${id}-list`"
      :aria-activedescendant="searchable ? undefined : activeId"
      :disabled="disabled || !options.length"
      :title="selected?.label"
      @click="open ? close() : show()"
      @keydown="onKey"
    >
      <span :class="{ 'is-placeholder': !selected }"><slot>{{ selected?.label ?? placeholder }}</slot></span>
      <svg
        viewBox="0 0 16 16"
        width="16"
        height="16"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="m4 6 4 4 4-4"
          stroke="currentColor"
          stroke-width="1.5"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
    </button>
    <Teleport v-if="open && host" :to="host">
      <div
        ref="panel"
        popover="auto"
        class="app-select-popup"
        :class="{ 'fits-options': fitOptions, 'is-compact': compact || desktopArchive, 'is-archive-menu': alignToTrigger, 'is-region-menu': regionMenu }"
        :style="position"
        @toggle="toggle"
        @keydown="onKey"
      >
        <div v-if="searchable" class="app-select-search">
          <svg
            viewBox="0 0 16 16"
            width="16"
            height="16"
            fill="none"
            aria-hidden="true"
          >
            <circle
              cx="7"
              cy="7"
              r="4"
              stroke="currentColor"
              stroke-width="1.5"
            />
            <path
              d="m10 10 3 3"
              stroke="currentColor"
              stroke-width="1.5"
              stroke-linecap="round"
            />
          </svg>
          <input
            ref="search"
            v-model="query"
            type="text"
            role="combobox"
            aria-autocomplete="list"
            :aria-label="`搜索${label}`"
            :aria-expanded="open"
            :aria-controls="`${id}-list`"
            :aria-activedescendant="activeId"
            placeholder="搜索选项…"
            autocomplete="off"
          />
          <span>{{ filtered.length }}</span>
        </div>
        <div
          :id="`${id}-list`"
          class="app-select-list"
          role="listbox"
          :aria-label="label"
        >
          <template v-for="(item, index) in filtered" :key="item.value">
            <div v-if="item.group && filtered[index - 1]?.group !== item.group" class="app-select-group" role="presentation">
              {{ item.group }}
            </div>
            <div
              :id="optionId(index)"
              role="option"
              class="app-select-option"
              :class="{ 'is-active': active === index }"
              :aria-selected="item.value === modelValue"
              :aria-disabled="item.disabled || undefined"
              @pointermove="!item.disabled && (active = index)"
              @mousedown.prevent
              @click.stop="choose(index)"
            >
              <span class="app-select-option-label">
                <ArchiveImage v-if="item.image" class="app-select-option-image" :src="item.image" alt="" aria-hidden="true" />
                <span>{{ item.label }}</span>
              </span>
              <svg
                v-if="item.value === modelValue"
                viewBox="0 0 16 16"
                width="16"
                height="16"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="m3 8 3 3 7-7"
                  stroke="currentColor"
                  stroke-width="1.8"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              </svg>
            </div>
          </template>
          <div v-if="!filtered.length" class="app-select-empty" role="status">
            没有匹配选项，试试其他关键词
          </div>
        </div>
      </div>
    </Teleport>
  </span>
</template>

<style scoped>
.app-select {
  display: inline-block;
  min-width: 0;
  width: 100%;
  vertical-align: middle;
  text-align: left;
  font-size: 12px;
}
.app-select-trigger {
  width: 100%;
  min-height: 42px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 12px;
  border: 1px solid #d8e2d4;
  border-radius: 8px;
  background: #fcfdf9;
  color: #385545;
  font: inherit;
  line-height: 1.5;
  text-align: left;
  transition:
    border-color 0.15s,
    background 0.15s,
    box-shadow 0.15s;
  cursor: pointer;
}
.app-select-trigger > span {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.app-select-trigger > svg {
  flex-shrink: 0;
  color: #7d927e;
  transition: transform 0.15s;
}
.app-select-trigger:hover:not(:disabled) {
  background: #f1f6ee;
  border-color: #9bb39c;
}
.app-select-trigger:focus-visible,
.is-open .app-select-trigger {
  outline: 0;
  border-color: #6b9279;
  box-shadow: 0 0 0 3px #537b6414;
}
.is-open .app-select-trigger > svg {
  transform: rotate(180deg);
}
.app-select-trigger:disabled {
  opacity: 0.5;
  cursor: not-allowed;
  background: #f0f2ec;
}
.is-placeholder {
  color: #93a08d;
}
.app-select-popup {
  position: fixed;
  inset: auto;
  margin: 0;
  padding: 5px;
  border: 1px solid #d4dfcd;
  border-radius: 11px;
  background: #fffefa;
  color: #365441;
  box-shadow:
    0 12px 36px #233e3824,
    0 2px 6px #233e380d;
  overflow: hidden;
  font-family: inherit;
  font-size: 12px;
  box-sizing: border-box;
}
.app-select-popup:popover-open {
  display: flex;
  flex-direction: column;
}
.app-select-search {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
  padding: 8px 9px;
  margin: 2px 2px 6px;
  background: #f0f4ec;
  border: 1px solid #e0e7d9;
  border-radius: 7px;
  color: #8a9a81;
}
.app-select-search input {
  font: inherit;
  line-height: 1.5;
  min-width: 0;
  width: 100%;
  padding: 0;
  border: 0;
  background: transparent;
  color: #365441;
  outline: 0;
  height: 24px;
}
.app-select-search > svg {
  flex-shrink: 0;
}
.app-select-search > span {
  font-size: 10px;
  color: #8a9a81;
}
.app-select-list {
  min-height: 0;
  overflow: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scrollbar-color: #c4d3bd transparent;
  scroll-padding: 4px;
}
.app-select-option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 40px;
  padding: 10px 11px 10px 14px;
  margin: 2px 0;
  border-radius: 6px;
  line-height: 1.6;
  cursor: pointer;
  overflow-wrap: anywhere;
}
.app-select-option-label {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.app-select-option-image {
  width: 28px;
  height: 28px;
  flex: 0 0 28px;
  object-fit: contain;
}
.app-select-option > svg {
  flex-shrink: 0;
}
.app-select-option.is-active {
  background: #f0f5ea;
}
.app-select-option[aria-selected="true"] {
  background: #e5efe2;
  color: #305b40;
  font-weight: 600;
}
.app-select-option.is-active[aria-selected="true"] {
  background: #dcebd8;
}
.app-select-group {
  padding: 6px 10px 4px;
  font-size: 11px;
  font-weight: 600;
  color: #637963;
  background: #f3f6ef;
  border-radius: 5px;
}
.app-select-option[aria-disabled="true"] {
  color: #8b998e;
  cursor: not-allowed;
}
.app-select-popup.is-compact {
  padding: 4px;
  border-radius: 8px;
}
.is-archive-menu .app-select-list {
  scrollbar-gutter: stable;
}
.is-archive-menu .app-select-option {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 16px;
  white-space: nowrap;
}
.is-archive-menu .app-select-search input {
  flex: 1;
  width: 0;
}
.is-compact .app-select-option {
  min-height: 30px;
  padding: 4px 8px 4px 10px;
  margin: 0;
  line-height: 1.4;
}
@media (min-width: 761px) {
  .is-compact .app-select-option-label {
    white-space: nowrap;
  }
}
@media (max-width: 760px) {
  .app-select-popup.is-archive-menu {
    padding-inline: 1px 0;
  }
  .is-archive-menu .app-select-option {
    grid-template-columns: minmax(0, 1fr) 12px;
    column-gap: 2px;
    padding-inline: 8px 10px;
    font-size: 11px;
  }
  .is-archive-menu .app-select-option > svg {
    width: 12px;
  }
}
.app-select-empty {
  padding: 22px 14px;
  text-align: center;
  color: #87947d;
  font-size: 11px;
  line-height: 1.8;
}
@media (max-width: 600px) {
  .app-select-trigger {
    min-height: 44px;
  }
  .app-select-option {
    min-height: 44px;
  }
  .app-select-search input {
    font-size: 16px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .app-select-trigger,
  .app-select-trigger > svg {
    transition: none;
  }
}
.app-select-popup.is-region-menu {
  padding: 3px;
}
.is-region-menu .app-select-option {
  min-height: 30px;
  padding: 3px 8px;
  margin: 0;
  column-gap: 4px;
  font-size: 14px;
  line-height: 1.4;
  font-variant-numeric: tabular-nums;
}
.is-region-menu .app-select-option-label {
  white-space: normal;
}
@media (max-width: 760px) {
  .is-region-menu .app-select-option { min-height: 34px; }
}
</style>
