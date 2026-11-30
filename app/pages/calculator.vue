<script setup lang="ts">
import {
  calculate,
  dataSource,
  defaultBuild,
  defaultEnemy,
  isStoredBuild,
  validateEnemy,
  demoArtifacts,
  emptyArtifacts,
  weapons,
  sets,
  statLabels,
  slots,
  mainStats,
  subStats,
  ascensionRanges,
  talentCap,
  setCounts,
  meltHitOptions,
  selectedReactionHits,
  selectedBurstReactionHits,
} from "~/calculator/engine";
import {
  auraOptions,
  isMeltAura,
  isSuperconductAura,
  isFreezeAura,
  hasReaction,
  reactionApplicability,
} from "~/calculator/reactions";
import { damageTalentValues } from "~/calculator/talent-values";
import type { Build, DamageRow, MeltHitId } from "~/calculator/engine";
import {
  newLibrary,
  cloneBuild,
  saveEquipment,
  removeEquipment,
  undoEquipmentRemoval,
  restoreLibrary,
  migrateLegacyLibrary,
} from "~/calculator/equipment";
import { applyArtifactLayout } from "~/calculator/artifact-layout";
import type { EquipmentLibrary, SavedEquipment } from "~/calculator/equipment";
import {
  damageGroups,
  damageColumns,
  defaultDamageDisplay,
  restoreDamageDisplay,
} from "~/calculator/display";
import {
  weaponRules,
  setRules,
  activeGearControls,
  gearValue,
  canSelfHeal,
} from "~/calculator/gear";
import { artifactCatalog, toCalculatorArtifact, type ArtifactInput, type OwnedArtifact } from '../domain/my-artifacts';
const artifactStore = useMyArtifacts();
const { user: accountUser, ready: accountReady } = useAccount();
const artifactPickerOpen = ref(false);
const artifactSaveDraft = ref<ArtifactInput>();
const artifactSaveError = ref('');
const artifactSaveScope = ref('');
function chooseOwnedArtifact(item: OwnedArtifact) {
  const copy = toCalculatorArtifact(item);
  build.value.artifacts[selectedArtifact.value] = { ...copy, source: { id:item.id,version:item.version,owner:artifactStore.owner.value,snapshot:JSON.stringify(copy) } };
  artifactPickerOpen.value = false;
  message.value = '已选入属性副本，修改词条不会影响仓库原件。';
}
function openArtifactSave() {
  const a = artifact.value;
  const set = artifactCatalog.find(s=>s.id===a.set);
  if(!set) { message.value='请先选择具体套装，再保存到仓库。'; return; }
  if(Math.max(...set.rarities)<4) { message.value='仓库录入仅支持四星、五星满级圣遗物，请先更换套装。'; return; }
  artifactSaveError.value='';artifactSaveScope.value=artifactStore.owner.value;
  artifactSaveDraft.value = { id:crypto.randomUUID(),set:a.set,slot:selectedArtifact.value,rarity:Math.max(...set.rarities),level:Math.max(...set.rarities)===5?20:16,main:{...a.main},subs:a.subs.filter(s=>s.value>0).map(s=>({...s})),note:'',locked:false };
}
async function saveArtifactToInventory(item:ArtifactInput) {
  try {
    if(artifactSaveScope.value!==artifactStore.owner.value)throw new Error('账号已切换，请重新保存。');
    await artifactStore.add([item]); artifactSaveDraft.value=undefined;
    message.value='已存入我的圣遗物。';
  } catch(e) { artifactSaveError.value=(e as Error).message; }
}
const artifactOriginLabel = computed(()=>{
  const a=artifact.value;
  if(!a.source)return '手动配置';
  if(a.source.owner!==artifactStore.owner.value)return '属性副本';
  const snapshot=JSON.stringify({set:a.set,main:a.main,subs:a.subs});
  if(snapshot!==a.source.snapshot)return '已自定义 · 不影响仓库原件';
  const original=artifactStore.items.value.find(x=>x.id===a.source?.id);
  if(!artifactStore.ready.value)return '来自我的圣遗物';
  if(!original)return '仓库原件已删除 · 当前副本仍保留';
  return original.version!==a.source.version?'仓库原件已更新 · 可重新选用':'来自我的圣遗物 · 属性副本';
});
useHead({ title: "甘雨单人伤害计算器 · 提瓦特图鉴" });
const { entries } = useCatalog();
const ganyu = entries.find((e) => String(e.id) === "10000037");
const library = ref<EquipmentLibrary>(newLibrary());
const build = computed({
  get: () => library.value.draft,
  set: (value: Build) => {
    library.value.draft = value;
  },
});
const enemy = computed({
  get: () => library.value.enemy,
  set: (value) => {
    library.value.enemy = value;
  },
});
const selectedHits = computed<MeltHitId[]>({
  get: () => selectedReactionHits(enemy.value),
  set: (value) => {
    if (isMeltAura(enemy.value.aura)) enemy.value.meltHits = value;
    else enemy.value.reactionHits = value;
  },
});
const burstReactiveHits = computed({
  get: () => selectedBurstReactionHits(enemy.value),
  set: (value: number) => {
    if (isMeltAura(enemy.value.aura)) enemy.value.burstMeltHits = value;
    else enemy.value.burstReactionHits = value;
  },
});
const auraInfo = computed(
  () => auraOptions.find((option) => option.id === enemy.value.aura)!,
);
const result = computed(() => calculate(build.value, enemy.value));
const lastDeleted = computed(() => library.value.deleted?.at(-1));
const currentSaved = computed(() =>
  library.value.saved.find((item) => item.id === library.value.editingId),
);
const dirty = computed(
  () =>
    !!currentSaved.value &&
    JSON.stringify(currentSaved.value.build) !== JSON.stringify(build.value),
);
const previousDraft = ref<{ draft: Build; editingId: number | null } | null>(
  null,
);
const comparisonIds = ref<number[]>([]);
const compared = computed(() =>
  comparisonIds.value
    .map((id) => library.value.saved.find((item) => item.id === id))
    .filter((item): item is SavedEquipment => !!item),
);
const results = computed(() =>
  compared.value.map((item) => calculate(item.build, enemy.value)),
);
const tab = ref("角色");
const tabs = ["角色", "武器", "圣遗物"];
const battleOpen = ref(false);
const battleTab = ref("元素反应");
const battleTabs = ["敌人", "元素反应", "自身效果"];
function navigateTabs(event: KeyboardEvent, battle = false) {
  const items = battle ? battleTabs : tabs;
  const activeTab = battle ? battleTab : tab;
  if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
  event.preventDefault();
  const index = items.indexOf(activeTab.value);
  const next =
    event.key === "Home"
      ? 0
      : event.key === "End"
        ? items.length - 1
        : (index + (event.key === "ArrowRight" ? 1 : -1) + items.length) %
          items.length;
  activeTab.value = items[next]!;
  const buttons = (
    event.currentTarget as HTMLElement
  ).querySelectorAll<HTMLButtonElement>("button");
  buttons[next]?.focus();
}
const selectedArtifact = ref(0);
const mainStatOptions = computed(() =>
  mainStats[selectedArtifact.value]!.map((stat) => ({
    value: stat,
    label: statLabels[stat],
  })),
);
const subStatOptions = subStats.map((stat) => ({
  value: stat,
  label: statLabels[stat],
}));
const artifact = computed(() => build.value.artifacts[selectedArtifact.value]!);
const count = computed(() => setCounts(build.value));
const weapon = computed(
  () => weapons.find((w) => w.id === build.value.weaponId)!,
);
const equipmentPicker = ref<"weapon" | null>(null);
const catalogByKey = new Map(
  entries.map((entry) => [`${entry.kind}:${entry.id}`, entry]),
);
const weaponItems = weapons.map((w) => ({
  id: String(w.id),
  name: w.name,
  rarity: w.rarity,
  image: catalogByKey.get(`weapons:${w.id}`)?.image ?? "",
  description: catalogByKey.get(`weapons:${w.id}`)?.secondary || "无副属性",
}));
const selectedWeaponItem = computed(
  () => weaponItems.find((w) => w.id === String(build.value.weaponId))!,
);
const artifactBuilderOpen = ref(false);
const artifactInfo = (id: string) => {
  const set = sets.find((s) => s.id === id)!;
  return {
    ...set,
    image: catalogByKey.get(`artifacts:${set.catalogId}`)?.image ?? "",
  };
};
const artifactOverview = computed(() =>
  build.value.artifacts.map((a) => artifactInfo(a.set)),
);
const artifactSummary = computed(() => {
  const active = sets.filter(
    (s) => s.id !== "none" && (count.value[s.id] ?? 0) >= (s.one ? 1 : 2),
  );
  return (
    active.map((s) => `${s.name} ${count.value[s.id]} 件`).join(" + ") ||
    (build.value.artifacts.some((a) => a.set !== "none")
      ? "散件搭配"
      : "尚未选择套装")
  );
});
function applyArtifactSelection(ids: string[]) {
  build.value = applyArtifactLayout(build.value, ids);
  artifactBuilderOpen.value = false;
}
function chooseEquipment(id: string) {
  build.value.weaponId = Number(id);
  changeWeapon();
  equipmentPicker.value = null;
}
const weaponRanges = computed(() =>
  ascensionRanges.slice(0, weapon.value.maxAscension + 1),
);
function changeWeapon() {
  build.value.weaponAscension = Math.min(
    build.value.weaponAscension,
    weapon.value.maxAscension,
  );
  build.value.refinement = Math.min(
    build.value.refinement,
    weapon.value.maxRefinement,
  );
  changeAscension(true);
}
const gearScope = ref<"current" | "skill" | "burst">("current");
const applicableControls = computed(() => activeGearControls(build.value));
const gearValues = computed(() =>
  Object.fromEntries(
    applicableControls.value.map((c) => [
      c.key,
      gearValue(
        build.value,
        c.key,
        gearScope.value === "current"
          ? undefined
          : build.value.conditions[gearScope.value],
      ),
    ]),
  ),
);
const inheritGear = computed(
  () =>
    gearScope.value !== "current" &&
    !build.value.conditions[gearScope.value].gear,
);
function changeGear(key: string, value: number) {
  const holder =
    gearScope.value === "current"
      ? build.value.conditions
      : build.value.conditions[gearScope.value];
  holder.gear ??= {};
  holder.gear[key] = value;
}
function toggleGearInheritance(event: Event) {
  if (gearScope.value === "current") return;
  if ((event.target as HTMLInputElement).checked)
    delete build.value.conditions[gearScope.value].gear;
  else build.value.conditions[gearScope.value].gear = { ...gearValues.value };
}
const equippedSets = computed(() =>
  sets.filter((s) => s.id !== "none" && (count.value[s.id] ?? 0) > 0),
);
const hasEquipmentDamage = computed(() =>
  result.value.rows.some((r) => r.group === "装备附加伤害"),
);
function showEquipmentDamage() {
  if (!display.value.groups.includes("装备附加伤害"))
    display.value.groups.push("装备附加伤害");
  display.value.collapsed = display.value.collapsed.filter(
    (g) => g !== "装备附加伤害",
  );
}
const selectedRow = ref("");
const libraryOpen = ref(false);
const focusedIds = ref<string[]>([]);
const focusOptions = computed(() => [
  ...result.value.rows.map((row) => ({
    ...row,
    key: `hit:${row.id}`,
    category: row.group,
  })),
  ...result.value.totals.map((total) => ({
    ...total,
    element: total.id === "normal" ? ("physical" as const) : ("cryo" as const),
    key: `total:${total.id}`,
    category: "命中组合",
  })),
]);
const focusedDamage = computed(() =>
  focusedIds.value
    .map((id) => focusOptions.value.find((item) => item.key === id))
    .filter((item) => !!item),
);
function toggleFocus(key: string) {
  focusedIds.value = focusedIds.value.includes(key)
    ? focusedIds.value.filter((id) => id !== key)
    : [...focusedIds.value, key];
}
function toggleLibrary() {
  libraryOpen.value = !libraryOpen.value;
  if (!libraryOpen.value) compareOpen.value = false;
}
const detail = computed(() =>
  result.value.rows.find((r) => r.id === selectedRow.value),
);
const message = ref("");
const storageStatus = ref("编辑中的配装自动保留，点击保存后加入我的套装");
const ready = ref(false);
const fmt = (n: number | undefined) =>
  n === undefined
    ? "—"
    : n.toLocaleString("zh-CN", { maximumFractionDigits: 1 });
const pct = (n: number | undefined) =>
  n === undefined ? "—" : `${(n * 100).toFixed(1)}%`;
const display = ref(defaultDamageDisplay());
const visibleColumns = computed(() =>
  damageColumns.filter((column) => display.value.columns.includes(column.key)),
);
const tableGroups = computed(() =>
  damageGroups
    .filter((group) => display.value.groups.includes(group))
    .map((name) => ({
      name,
      rows: focusOptions.value.filter((row) => row.category === name),
    })),
);
function toggleGroup(group: string) {
  display.value.collapsed = display.value.collapsed.includes(group)
    ? display.value.collapsed.filter((item) => item !== group)
    : [...display.value.collapsed, group];
}
function showChargedOnly() {
  display.value.groups = ["重击"];
  display.value.collapsed = [];
}
function showAllDamage() {
  display.value = defaultDamageDisplay();
}

const compareOpen = ref(false);
const diff = (a: number, b: number) =>
  a === 0
    ? b === 0
      ? "0.0%"
      : "—"
    : `${b >= a ? "+" : ""}${((b / a - 1) * 100).toFixed(1)}%`;
function changeAscension(weaponMode = false) {
  const b = build.value,
    a = weaponMode ? b.weaponAscension : b.ascension;
  const range = ascensionRanges[a]!;
  if (weaponMode)
    b.weaponLevel = Math.min(range[1], Math.max(range[0], b.weaponLevel));
  else {
    b.level = Math.min(range[1], Math.max(range[0], b.level));
    for (const key of ["normal", "skill", "burst"] as const)
      b.talents[key] = Math.min(b.talents[key], talentCap(a));
  }
}
let equipmentStorageKey = "teyvat-equipment-library-v2";
function persist(value: EquipmentLibrary) {
  if (!accountReady.value) return false;
  try {
    // Saved-library actions remain available while the editor has unfinished input.
    const previous = restoreLibrary(
      localStorage.getItem(equipmentStorageKey) || "",
    );
    const validDraft = isStoredBuild(value.draft);
    const stored = {
      ...value,
      draft: validDraft ? value.draft : (previous?.draft ?? defaultBuild("")),
      enemy: validateEnemy(value.enemy).length
        ? (previous?.enemy ?? defaultEnemy())
        : value.enemy,
      editingId: validDraft ? value.editingId : null,
    };
    localStorage.setItem(equipmentStorageKey, JSON.stringify(stored));
    return true;
  } catch {
    storageStatus.value = "本地保存失败，请勿关闭页面";
    return false;
  }
}
function saveCurrent(asNew: boolean) {
  if (result.value.errors.length) {
    message.value = "请先修正输入后再保存。";
    return;
  }
  const next = saveEquipment(library.value, asNew);
  if (!persist(next)) {
    message.value = "保存失败，我的套装未变更；当前编辑内容仍保留在页面中。";
    return;
  }
  library.value = next;
  if (
    comparisonIds.value.length < 2 &&
    !comparisonIds.value.includes(next.editingId!)
  )
    comparisonIds.value.push(next.editingId!);
  message.value = `已${asNew ? "保存为" : "更新"}「${next.draft.name}」。`;
}
function syncComparison() {
  const ids = library.value.saved.map((item) => item.id);
  comparisonIds.value = [
    ...new Set([
      ...comparisonIds.value.filter((id) => ids.includes(id)),
      ...ids,
    ]),
  ].slice(0, 2);
  if (ids.length < 2) compareOpen.value = false;
}
function deleteEquipment(item: SavedEquipment) {
  const next = removeEquipment(library.value, item.id);
  if (!persist(next)) {
    message.value = "删除未保存，套装仍保留。";
    return;
  }
  library.value = next;
  syncComparison();
  message.value = `已删除「${item.build.name}」，可在“我的套装”中撤销。当前编辑内容保留。`;
}
function undoDelete() {
  const name = lastDeleted.value?.build.name;
  const next = undoEquipmentRemoval(library.value);
  if (!persist(next)) {
    message.value = "恢复未保存，请重试。";
    return;
  }
  library.value = next;
  syncComparison();
  message.value = `已恢复「${name}」。`;
}
function rememberDraft() {
  previousDraft.value = {
    draft: cloneBuild(build.value),
    editingId: library.value.editingId,
  };
}
function loadEquipment(item: SavedEquipment) {
  rememberDraft();
  build.value = cloneBuild(item.build);
  library.value.editingId = item.id;
  libraryOpen.value = false;
  compareOpen.value = false;
  message.value = `已载入「${item.build.name}」，修改后点击“保存修改”才会更新我的套装。`;
}
function startNew() {
  rememberDraft();
  build.value = defaultBuild("");
  library.value.editingId = null;
  tab.value = "角色";
  libraryOpen.value = false;
  compareOpen.value = false;
  message.value = "已开始新配装，圣遗物为空。";
}
function undoLoad() {
  if (!previousDraft.value) return;
  build.value = previousDraft.value.draft;
  library.value.editingId = library.value.saved.some(
    (item) => item.id === previousDraft.value!.editingId,
  )
    ? previousDraft.value.editingId
    : null;
  previousDraft.value = null;
  message.value = "已恢复上次编辑内容。";
}
function loadDemo() {
  build.value.artifacts = demoArtifacts();
  message.value =
    "已载入乐团四件示例词条；这些不是你的实际圣遗物，可逐件修改。";
}
function clearArtifacts() {
  build.value.artifacts = emptyArtifacts();
  message.value = "已清空当前配装的圣遗物。";
}
function changeMain() {
  artifact.value.main.value = 0;
}
const comparisonRows = computed(() => [
  ...new Map(
    results.value.flatMap((r) => r.rows).map((row) => [row.id, row]),
  ).values(),
]);
function rowDifference(row: DamageRow) {
  const baseline = results.value[0]?.rows.find((r) => r.id === row.id);
  const other = results.value[1]?.rows.find((r) => r.id === row.id);
  return baseline && other ? diff(baseline.expected, other.expected) : "—";
}
function restoreAccountEquipment() {
  if(!import.meta.client || !accountReady.value)return;
  ready.value=false;
  equipmentStorageKey=accountUser.value?`teyvat-equipment-library-v2:${accountUser.value.id}`:'teyvat-equipment-library-v2';
  library.value=newLibrary();comparisonIds.value=[];previousDraft.value=null;
  artifactPickerOpen.value=false;artifactSaveDraft.value=undefined;
  artifactBuilderOpen.value=false;
  message.value='';

  try {
    const raw = localStorage.getItem(equipmentStorageKey);
    const legacy = raw || accountUser.value
      ? null
      : localStorage.getItem("teyvat-solo-calculator-v1");
    const restored = raw
      ? restoreLibrary(raw)
      : legacy
        ? migrateLegacyLibrary(legacy)
        : null;
    if (restored) {
      library.value = restored;
      comparisonIds.value = restored.saved.slice(0, 2).map((item) => item.id);
      storageStatus.value = legacy
        ? "原有配装已转入我的套装"
        : "已恢复我的套装与编辑内容";
    } else if (raw || legacy)
      storageStatus.value = "本地数据格式无效，已打开初始编辑区";
  } catch {
    storageStatus.value = "浏览器存储不可用，当前编辑仅在本次页面保留";
  }
  nextTick(()=>{ready.value=true;});
}
watch([accountReady,()=>accountUser.value?.id],restoreAccountEquipment,{flush:'sync'});
onMounted(() => {
  restoreAccountEquipment();
  try {
    const savedFocus = JSON.parse(
      localStorage.getItem("teyvat-damage-focus-v1") || "[]",
    );
    if (Array.isArray(savedFocus))
      focusedIds.value = [
        ...new Set(
          savedFocus.filter(
            (id: unknown): id is string =>
              typeof id === "string" &&
              focusOptions.value.some((item) => item.key === id),
          ),
        ),
      ];
  } catch {
    /* Invalid display preferences do not affect equipment data. */
  }
  try {
    display.value = restoreDamageDisplay(
      localStorage.getItem("teyvat-damage-display-v1") || "{}",
    );
  } catch {
    /* Display preferences must not prevent the calculator from loading. */
  }
  ready.value = true;
});
watch(
  library,
  () => {
    if (!ready.value) return;
    if (result.value.errors.length) {
      storageStatus.value = "输入无效，当前编辑尚未自动保留";
      return;
    }
    if (persist(library.value))
      storageStatus.value = dirty.value
        ? "编辑已保留，我的套装中的修改尚未保存"
        : "编辑内容已自动保留在此浏览器";
  },
  { deep: true },
);
watch(
  focusedIds,
  () => {
    if (!ready.value) return;
    try {
      localStorage.setItem(
        "teyvat-damage-focus-v1",
        JSON.stringify(focusedIds.value),
      );
    } catch {
      message.value = "重点展示选择仅在本次页面保留。";
    }
  },
  { deep: true },
);
watch(
  display,
  () => {
    if (!ready.value) return;
    try {
      localStorage.setItem(
        "teyvat-damage-display-v1",
        JSON.stringify(display.value),
      );
    } catch {
      message.value = "显示设置仅在本次页面保留。";
    }
  },
  { deep: true },
);
async function toggleComparison() {
  compareOpen.value = !compareOpen.value;
  if (compareOpen.value) {
    await nextTick();
    const comparison = document.getElementById("suit-comparison");
    comparison?.focus({ preventScroll: true });
    comparison?.scrollIntoView({ block: "start" });
  }
}
</script>

<template>
  <div class="calculator-page has-quick-nav tool-page">
    <DetailQuickNav section="tools" title="单人伤害计算" />
    <div class="calc-heading">
      <div>
        <p class="calc-eyebrow">甘雨 · 单人伤害计算器</p>
        <h1>角色伤害计算</h1>
        <p class="calc-intro">
          配置角色与装备，实时查看每一段伤害。满意后保存为自己的套装。
        </p>
      </div>
      <div class="calc-character">
        <ArchiveImage :src="ganyu?.image || ''" alt="甘雨" eager />
        <div>
          <strong>甘雨</strong><span>冰元素 / 弓</span
          ><small>单人模式 · 无队友增益</small>
        </div>
      </div>
    </div>
    <nav class="calc-jump-nav" aria-label="计算器区域导航">
      <NuxtLink :to="{ hash: '#build-settings' }" replace>01 配装设置</NuxtLink>
      <NuxtLink :to="{ hash: '#damage-results' }" replace
        >02 伤害计算 ↓</NuxtLink
      >
    </nav>
    <CharacterPlanBridge :artifacts="build.artifacts" :ready="ready && accountReady" @apply="(pieces, name) => { build.artifacts=pieces; library.editingId=null; message='已载入角色配装：'+name; }" />
    <div class="calc-workspace">
      <section
        id="build-settings"
        class="calc-config-zone"
        aria-labelledby="build-title"
        tabindex="-1"
      >
        <header class="calc-zone-heading">
          <span class="calc-zone-number" aria-hidden="true">01</span>
          <div>
            <h2 id="build-title">配装设置</h2>
            <p>在这里配置角色、武器与圣遗物</p>
          </div>
        </header>
        <div class="calc-toolbar">
          <div class="calc-draft-title">
            <strong>{{
              currentSaved
                ? `正在编辑 · ${currentSaved.build.name}`
                : "我的配装"
            }}</strong
            ><small>{{
              dirty
                ? "有未保存到我的套装的修改"
                : currentSaved
                  ? "已载入保存的套装方案"
                  : "配好后保存为套装1、套装2……"
            }}</small>
          </div>
          <div class="calc-toolbar-actions">
            <button
              class="calc-button"
              :aria-expanded="libraryOpen"
              aria-controls="saved-suits"
              @click="toggleLibrary"
            >
              {{ libraryOpen ? "收起套装" : "我的套装"
              }}<span v-if="library.saved.length"
                >（{{ library.saved.length }}）</span
              >
            </button>
            <button class="calc-button" @click="startNew">新建配装</button>
            <button
              v-if="currentSaved"
              class="calc-button"
              :disabled="!!result.errors.length"
              @click="saveCurrent(true)"
            >
              另存为新套装
            </button>
            <button
              class="calc-button primary"
              :disabled="!!result.errors.length"
              @click="saveCurrent(!currentSaved)"
            >
              {{ currentSaved ? "保存修改" : "保存套装" }}
            </button>
          </div>
        </div>
        <p class="calc-save-status">{{ storageStatus }}</p>
        <p v-if="message" class="calc-message" role="status">
          {{ message }}
          <button
            v-if="previousDraft"
            class="calc-text-button"
            @click="undoLoad"
          >
            恢复上次编辑
          </button>
        </p>
        <section
          v-if="libraryOpen"
          id="saved-suits"
          class="calc-card calc-library"
          aria-label="已保存套装"
        >
          <div class="calc-section-heading">
            <h2>
              我的套装 <small>{{ library.saved.length }} 套</small>
            </h2>
            <button
              v-if="library.saved.length >= 2"
              class="calc-button"
              @click="toggleComparison"
            >
              {{ compareOpen ? "收起对比" : "选择套装对比" }}
            </button>
          </div>
          <p v-if="!library.saved.length" class="calc-help">
            还没有保存的套装。配置角色、武器和圣遗物，完成后点击“保存套装”。
          </p>
          <div v-else class="calc-equipment-list">
            <article
              v-for="item in library.saved"
              :key="item.id"
              class="calc-equipment-card"
              :class="{ selected: library.editingId === item.id }"
            >
              <button
                class="calc-equipment-load"
                :aria-label="`载入 ${item.build.name}`"
                @click="loadEquipment(item)"
              >
                <strong>{{ item.build.name }}</strong>
                <span
                  >{{
                    weapons.find((w) => w.id === item.build.weaponId)?.name
                  }}
                  · {{ item.build.weaponLevel }} 级 · 精
                  {{ item.build.refinement }}</span
                >
                <small
                  >甘雨 {{ item.build.level }} 级 /
                  {{ item.build.constellation }} 命 <b>载入编辑 ↗</b></small
                >
              </button>
              <button
                class="calc-equipment-delete"
                :aria-label="`删除 ${item.build.name}`"
                @click="deleteEquipment(item)"
              >
                删除套装
              </button>
            </article>
          </div>
          <div v-if="lastDeleted" class="calc-delete-notice" role="status">
            <span>已删除「{{ lastDeleted.build.name }}」</span
            ><button class="calc-button" @click="undoDelete">撤销删除</button>
          </div>
        </section>
        <div class="calc-card calc-editor" aria-label="配装编辑">
          <div
            class="calc-editor-tabs"
            role="tablist"
            aria-label="配置分类"
            @keydown="navigateTabs($event)"
          >
            <button
              v-for="item in tabs"
              :id="`tab-${item}`"
              :key="item"
              role="tab"
              :aria-selected="tab === item"
              :tabindex="tab === item ? 0 : -1"
              :aria-controls="`panel-${item}`"
              :class="{ selected: tab === item }"
              @click="tab = item"
            >
              {{ item }}
            </button>
          </div>
          <div
            :id="`panel-${tab}`"
            role="tabpanel"
            :aria-labelledby="`tab-${tab}`"
            class="calc-editor-body"
          >
            <template v-if="tab === '角色'">
              <div class="calc-section-heading">
                <h2>角色与天赋</h2>
                <span>01 / CHARACTER</span>
              </div>
              <label class="calc-field"
                >套装名称（选填）<input
                  v-model="build.name"
                  maxlength="40"
                  :placeholder="`保存时自动命名：套装${library.nextId}`"
              /></label>
              <label class="calc-field"
                >计算角色<AppSelect
                  label="计算角色"
                  model-value="ganyu"
                  :options="[
                    { value: 'ganyu', label: '甘雨 · 已接入完整直接伤害段' },
                  ]"
                  disabled
              /></label>
              <div class="calc-fields">
                <label class="calc-field"
                  >角色等级<input
                    v-model.number="build.level"
                    type="number"
                    :min="ascensionRanges[build.ascension]![0]"
                    :max="ascensionRanges[build.ascension]![1]"
                    step="1" /></label
                ><label class="calc-field"
                  >角色突破<AppSelect
                    label="角色突破"
                    v-model="build.ascension"
                    :options="
                      ascensionRanges.map((range, i) => ({
                        value: i,
                        label: `${i} 阶 · ${range[0]}–${range[1]} 级`,
                      }))
                    "
                    @change="changeAscension()"
                /></label>
              </div>
              <label class="calc-field"
                >命之座<AppSelect
                  label="命之座"
                  v-model="build.constellation"
                  :options="
                    Array.from({ length: 7 }, (_, i) => ({
                      value: i,
                      label: `${i} 命`,
                    }))
                  "
              /></label>
              <h3 class="calc-subheading">基础天赋等级</h3>
              <div class="calc-fields three">
                <label
                  v-for="(name, key) in {
                    normal: '普通攻击',
                    skill: '元素战技',
                    burst: '元素爆发',
                  }"
                  :key="key"
                  class="calc-field"
                  >{{ name
                  }}<AppSelect
                    :label="`${name}天赋等级`"
                    v-model="build.talents[key]"
                    :options="
                      Array.from(
                        { length: talentCap(build.ascension) },
                        (_, i) => ({ value: i + 1, label: `${i + 1} 级` }),
                      )
                    "
                /></label>
              </div>
              <p class="calc-help">
                命座加成自动计算：战技 {{ result.panel?.skillLevel ?? "—" }} 级
                / 爆发
                {{ result.panel?.burstLevel ?? "—" }}
                级。二命增加战技使用次数，六命改变蓄力时间，两者不直接增加单次伤害。
              </p>
              <CalcTalentValues
                :talents="build.talents"
                :constellation="build.constellation"
              />
              <div class="calc-note">
                先选择突破阶段，再输入该阶段等级。同为 80
                级，突破前后的基础属性不同。
              </div>
            </template>
            <template v-else-if="tab === '武器'">
              <div class="calc-section-heading">
                <h2>武器配置</h2>
                <span>02 / WEAPON</span>
              </div>
              <p class="calc-help">
                已接入图鉴全部
                {{ weapons.length }}
                把弓。选择武器后，可在右侧设置被动触发条件。
              </p>
              <button
                type="button"
                class="calc-equipped-card"
                aria-label="更换武器"
                aria-haspopup="dialog"
                @click="equipmentPicker = 'weapon'"
                :data-rarity="weapon.rarity"
              >
                <span class="calc-equipped-art"
                  ><ArchiveImage
                    :src="selectedWeaponItem.image"
                    :alt="weapon.name"
                /></span>
                <span class="calc-equipped-copy"
                  ><small
                    >当前武器
                    <span class="calc-equipped-stars">{{
                      "✦".repeat(weapon.rarity)
                    }}</span></small
                  ><strong>{{ weapon.name }}</strong
                  ><span
                    >{{ selectedWeaponItem.description }} ·
                    {{ build.weaponLevel }} 级 · 精 {{ build.refinement }}</span
                  ></span
                >
                <span class="calc-equipped-action"
                  >更换 <span aria-hidden="true">↗</span></span
                >
              </button>
              <div class="calc-fields">
                <label class="calc-field"
                  >武器等级<input
                    v-model.number="build.weaponLevel"
                    type="number"
                    :min="ascensionRanges[build.weaponAscension]![0]"
                    :max="ascensionRanges[build.weaponAscension]![1]"
                    step="1" /></label
                ><label class="calc-field"
                  >武器突破<AppSelect
                    label="武器突破"
                    v-model="build.weaponAscension"
                    :options="
                      weaponRanges.map((range, i) => ({
                        value: i,
                        label: `${i} 阶 · ${range[0]}–${range[1]} 级`,
                      }))
                    "
                    @change="changeAscension(true)"
                /></label>
              </div>
              <label class="calc-field"
                >精炼等级<AppSelect
                  label="精炼等级"
                  v-model="build.refinement"
                  :options="
                    Array.from({ length: weapon.maxRefinement }, (_, i) => ({
                      value: i + 1,
                      label: `精炼 ${i + 1} 阶`,
                    }))
                  "
              /></label>
              <p class="calc-help">
                等级上限 {{ weapon.maxAscension === 4 ? 70 : 90 }} ·
                {{ weapon.maxRefinement === 1 ? "不可精炼" : "可精炼至 5 阶" }}
              </p>
              <ScalingLegend
                v-if="weapon.maxRefinement > 1"
                kind="refinement"
              />
              <div class="calc-note">
                <ScalingText
                  :value="weapon.refinements[build.refinement - 1] ?? ''"
                  :variants="weapon.refinements"
                  kind="refinement"
                  :context="build.weaponId"
                />
              </div>
              <p class="calc-note">{{ weaponRules[build.weaponId]?.note }}</p>
              <p class="calc-help">
                武器被动的触发状态在右侧「伤害计算条件 → 自身效果」中设置。
              </p>
              <p v-if="build.weaponId === 15512" class="calc-help">
                单人队伍仅甘雨自身符合相同元素条件，固定 1 层「手法」、0
                层「演技」。
              </p>
            </template>
            <template v-else-if="tab === '圣遗物'">
              <div class="calc-section-heading">
                <h2>圣遗物配置</h2>
                <span>03 / ARTIFACTS</span>
              </div>
              <p class="calc-help">
                逐件输入游戏内实际主、副词条。百分比填 46.6，不填
                0.466。未装备的部位保持数值为
                0；不自动补主词条，也不推测强化次数。
              </p>
              <button
                type="button"
                class="calc-artifact-overview"
                aria-label="选择圣遗物搭配"
                aria-haspopup="dialog"
                @click="artifactBuilderOpen = true"
              >
                <span class="calc-artifact-overview-heading"
                  ><strong>圣遗物搭配</strong><span>选择搭配 ↗</span></span
                >
                <span class="calc-artifact-overview-summary">{{
                  artifactSummary
                }}</span>
                <span class="calc-artifact-overview-slots">
                  <span
                    v-for="(item, i) in artifactOverview"
                    :key="i"
                    :title="`${slots[i]} · ${item.name}`"
                  >
                    <ArchiveImage :src="item.image" :alt="item.name" />
                    <small>{{ slots[i] }}</small>
                  </span>
                </span>
                <span class="calc-artifact-overview-hint"
                  >四件套 / 2+2 / 逐件自定义 · 点击统一配置</span
                >
              </button>
              <div class="calc-inline-actions">
                <button class="calc-button" :disabled="!artifactStore.ready.value" @click="artifactPickerOpen=true">从我的圣遗物选择</button>
                <button class="calc-button" :disabled="!artifactStore.ready.value" @click="openArtifactSave">将当前单件存入仓库</button>
              </div>
              <p class="calc-help">{{ artifactOriginLabel }}</p>
              <p v-if="artifactStore.error.value" class="calc-help" role="alert">{{ artifactStore.error.value }} <button @click="artifactStore.load">重试加载仓库</button></p>
              <h3 class="calc-subheading">词条编辑</h3>
              <p class="calc-help">
                选择下方部位填写词条；更换套装请点击上方搭配卡片。
              </p>
              <div class="calc-artifact-tabs">
                <button
                  v-for="(name, i) in slots"
                  :key="name"
                  :class="{ selected: selectedArtifact === i }"
                  :aria-pressed="selectedArtifact === i"
                  @click="selectedArtifact = i"
                >
                  {{ name }}
                </button>
              </div>
              <p class="calc-artifact-edit-label">
                {{ slots[selectedArtifact]
                }}<span>{{ artifactOverview[selectedArtifact]!.name }}</span>
              </p>
              <div class="calc-affix">
                <label class="calc-field"
                  >主词条<AppSelect
                    label="主词条"
                    v-model="artifact.main.stat"
                    :options="mainStatOptions"
                    @change="changeMain" /></label
                ><label class="calc-field"
                  >主词条数值<input
                    v-model.number="artifact.main.value"
                    type="number"
                    min="0"
                    max="100000"
                    step="any"
                /></label>
              </div>
              <div
                v-for="(sub, i) in artifact.subs"
                :key="i"
                class="calc-affix"
              >
                <label class="calc-field"
                  >副词条 {{ i + 1
                  }}<AppSelect
                    :label="`副词条 ${i + 1}`"
                    v-model="sub.stat"
                    :options="subStatOptions" /></label
                ><label class="calc-field"
                  >副词条 {{ i + 1 }} 数值<input
                    v-model.number="sub.value"
                    type="number"
                    min="0"
                    max="100000"
                    step="any"
                /></label>
              </div>
              <div class="calc-inline-actions">
                <button class="calc-button" @click="loadDemo">
                  载入乐团示例</button
                ><button class="calc-button" @click="clearArtifacts">
                  清空五件
                </button>
              </div>
              <h3 class="calc-subheading">已激活套装</h3>
              <p v-if="!result.sets.length" class="calc-help">
                尚未激活套装效果。套装效果按五个部位的选择自动统计。
              </p>
              <div v-for="set in result.sets" :key="set.id" class="calc-set">
                <strong>{{ set.name }} · {{ count[set.id] }} 件</strong>
                <p v-if="set.one">1 件：{{ set.one }}</p>
                <p v-if="set.two">2 件：{{ set.two }}</p>
                <p v-if="count[set.id]! >= 4">4 件：{{ set.four }}</p>
                <p class="calc-note">{{ setRules[set.id]?.note }}</p>
              </div>
            </template>
          </div>
        </div>
      </section>
      <section
        id="damage-results"
        class="calc-results"
        aria-labelledby="damage-title"
        tabindex="-1"
      >
        <header class="calc-zone-heading">
          <span class="calc-zone-number" aria-hidden="true">02</span>
          <div>
            <h2 id="damage-title">伤害计算</h2>
            <p>设置战斗条件，查看实时伤害</p>
          </div>
          <span class="calc-live-badge">{{
            result.errors.length ? "待修正" : "实时计算"
          }}</span>
        </header>
        <p class="calc-result-context">
          甘雨 · {{ build.level }} 级 / {{ build.constellation }} 命
          <span>· {{ weapon.name }} / 精 {{ build.refinement }}</span>
        </p>
        <section
          class="calc-card calc-battle-settings"
          aria-labelledby="battle-title"
        >
          <div class="calc-battle-heading">
            <div>
              <h3 id="battle-title">伤害计算条件</h3>
              <p>
                敌人 {{ enemy.level }} 级 · 冰抗 {{ enemy.cryoRes }}% · 物抗
                {{ enemy.physicalRes }}%
              </p>
            </div>
            <button
              class="calc-button"
              :aria-expanded="battleOpen"
              aria-controls="battle-settings-body"
              @click="battleOpen = !battleOpen"
            >
              {{ battleOpen ? "收起设置" : "展开设置" }}
            </button>
          </div>
          <div
            class="calc-reaction-summary"
            :class="{ active: hasReaction(enemy.aura) }"
          >
            <span
              >{{ auraInfo.name
              }}<small>{{
                isSuperconductAura(enemy.aura)
                  ? "各段合计已含额外超导；可展开“反应附加”列查看"
                  : isFreezeAura(enemy.aura)
                    ? "冻结不产生额外伤害，区分首击与已冻结状态"
                    : isMeltAura(enemy.aura)
                      ? "仅标记的冰伤计入融化，无队友增益"
                      : "按所选目标状态计算 · 无队友增益"
              }}</small></span
            >
          </div>

          <div id="battle-settings-body" v-show="battleOpen">
            <div
              class="calc-editor-tabs calc-battle-tabs"
              role="tablist"
              aria-label="伤害计算条件分类"
              @keydown="navigateTabs($event, true)"
            >
              <button
                v-for="item in battleTabs"
                :id="`battle-tab-${item}`"
                :key="item"
                role="tab"
                :aria-selected="battleTab === item"
                :tabindex="battleTab === item ? 0 : -1"
                :aria-controls="`battle-panel-${item}`"
                :class="{ selected: battleTab === item }"
                @click="battleTab = item"
              >
                {{ item }}
              </button>
            </div>
            <div
              :id="`battle-panel-${battleTab}`"
              role="tabpanel"
              :aria-labelledby="`battle-tab-${battleTab}`"
              class="calc-editor-body"
            >
              <template v-if="battleTab === '敌人'">
                <div class="calc-section-heading">
                  <h3>目标属性</h3>
                  <span>ENEMY</span>
                </div>
                <p class="calc-help">
                  当前计算与套装对比共用此目标。默认是 90 级、10%
                  抗性的自定义目标，可按目标怪物实际状态修改。
                </p>
                <label class="calc-field"
                  >敌人等级<input
                    v-model.number="enemy.level"
                    type="number"
                    min="1"
                    max="200"
                    step="1"
                /></label>
                <div class="calc-fields">
                  <label class="calc-field"
                    >冰元素抗性 %<input
                      v-model.number="enemy.cryoRes"
                      type="number"
                      min="-100"
                      max="1000"
                      step="any" /></label
                  ><label class="calc-field"
                    >物理抗性 %<input
                      v-model.number="enemy.physicalRes"
                      type="number"
                      min="-100"
                      max="1000"
                      step="any"
                  /></label>
                </div>
                <label class="calc-check"
                  ><input v-model="enemy.cryoImmune" type="checkbox" /><span
                    >目标免疫冰元素伤害</span
                  ></label
                >
                <label class="calc-check">
                  <input v-model="enemy.freezeImmune" type="checkbox" />
                  <span
                    >目标免疫冻结（如多数首领）<small
                      >不会因这次水冰反应获得冻结状态或冰套冻结暴击率。</small
                    ></span
                  >
                </label>
              </template>
              <template v-else-if="battleTab === '元素反应'">
                <label class="calc-field"
                  >反应 / 命中前敌人状态<AppSelect
                    label="反应 / 命中前敌人状态"
                    v-model="enemy.aura"
                    :options="
                      auraOptions.map((option) => ({
                        value: option.id,
                        label: option.name,
                      }))
                    "
                /></label>
                <p class="calc-note">{{ auraInfo.note }}</p>
                <label class="calc-check">
                  <input v-model="enemy.superconductActive" type="checkbox" />
                  <span
                    >此前已触发超导 · 物理抗性 −40%<small
                      >仅改变物理伤害与物理抗性。当前这一次超导不会倒推增益到先前的普攻。</small
                    ></span
                  >
                </label>
                <div
                  v-if="hasReaction(enemy.aura)"
                  class="calc-reaction-settings"
                >
                  <h3 class="calc-subheading">选择本次触发反应的伤害段</h3>
                  <label
                    v-for="option in meltHitOptions"
                    :key="option.id"
                    class="calc-check"
                  >
                    <input
                      v-model="selectedHits"
                      type="checkbox"
                      :value="option.id"
                    />
                    <span>{{ option.name }}</span>
                  </label>
                  <p class="calc-help">
                    每一项预设本段有足够附着、可触发反应。箭矢与绽发分开选择；水附着时额外处理箭矢先冻结、绽发再命中的顺序。其他动作独立计算，不模拟元素量与反应冷却时间轴。
                  </p>
                  <p v-if="isMeltAura(enemy.aura)" class="calc-formula">
                    冰触发融化倍率 = 1.5 × (1 + 2.78 × 精通 / (1400 + 精通) +
                    套装反应加成)。
                  </p>
                  <p v-if="isSuperconductAura(enemy.aura)" class="calc-formula">
                    额外超导冰伤 = 1.5 × 角色等级系数 × (1 + 16 × 精通 / (2000 +
                    精通) + 套装反应加成) ×
                    冰抗乘区。不能暴击，不受攻击力、天赋、防御或普通冰伤加成影响。
                  </p>
                </div>
                <details class="calc-reaction-guide">
                  <summary>查看全部反应的适用范围 · 甘雨</summary>
                  <p class="calc-help">
                    以甘雨单人、目标预先具备条件为准。其他元素来源的伤害不归入甘雨；不适用的反应不会虚构数值。
                  </p>
                  <div v-for="entry in reactionApplicability" :key="entry.name">
                    <strong
                      >{{ entry.name }}
                      <small>{{ entry.status }}</small></strong
                    >
                    <p>{{ entry.detail }}</p>
                  </div>
                </details>
                <label class="calc-field"
                  >冰棱实际命中数<input
                    v-model.number="enemy.burstHits"
                    type="number"
                    min="1"
                    max="50"
                    step="1"
                /></label>
                <label
                  v-if="
                    hasReaction(enemy.aura) && selectedHits.includes('burst')
                  "
                  class="calc-field"
                >
                  其中可触发反应的冰棱数
                  <input
                    v-model.number="burstReactiveHits"
                    type="number"
                    min="0"
                    :max="enemy.burstHits"
                    step="1"
                  />
                </label>
                <p v-if="hasReaction(enemy.aura)" class="calc-help">
                  爆发有附着冷却，不默认每枚触发反应。合计按指定反应枚数与其余直伤冰棱分别相加；单枚行在反应数大于
                  0
                  时展示反应样本。冻结之后的连续命中，请切换到“已冻结”状态另行计算。
                </p>
                <p v-else class="calc-help">
                  爆发合计 = 单枚冰棱 ×
                  命中数，假设这些命中的增益与抗性条件保持不变。总共落下 50
                  枚不等于单个目标命中 50 枚，也不是四命从 0
                  层逐渐增长的完整模拟。
                </p>
              </template>
              <template v-else>
                <div class="calc-section-heading">
                  <h3>自身效果与命中条件</h3>
                  <span>CONDITIONS</span>
                </div>
                <p class="calc-help">
                  只启用甘雨自身与所装备物品产生的效果。未解锁的被动和未组成的套装不会生效。
                </p>
                <section class="calc-gear-settings">
                  <h3 class="calc-subheading">当前装备的触发条件</h3>
                  <p class="calc-note">
                    {{ weapon.name }}：{{ weaponRules[build.weaponId]?.note }}
                  </p>
                  <p
                    v-for="set in equippedSets"
                    :key="set.id"
                    class="calc-help"
                  >
                    {{ set.name }} · {{ count[set.id] }} 件：{{
                      setRules[set.id]?.note
                    }}
                  </p>
                  <template v-if="applicableControls.length">
                    <label class="calc-field"
                      >装备条件采用时点<AppSelect
                        label="装备条件采用时点"
                        v-model="gearScope"
                        :options="
                          [
                            {
                              value: 'current',
                              label: '当前命中 / 普攻 / 重击 / 下落',
                            },
                            { value: 'skill', label: '元素战技施放时' },
                            { value: 'burst', label: '元素爆发施放时' },
                          ] as const
                        "
                    /></label>
                    <label v-if="gearScope !== 'current'" class="calc-check"
                      ><input
                        type="checkbox"
                        :checked="inheritGear"
                        @change="toggleGearInheritance"
                      /><span
                        >沿用当前装备条件<small
                          >取消勾选后独立配置，避免将施放后才获得的增益倒推到本次技能。</small
                        ></span
                      ></label
                    >
                    <CalcGearControls
                      :controls="applicableControls"
                      :values="gearValues"
                      :disabled="inheritGear"
                      :self-heal="canSelfHeal(build)"
                      @change="changeGear"
                    />
                    <p class="calc-help">
                      攻击力、暴击等面板属性可单独设置施放时状态；伤害类型增益与反应精通使用当前命中条件。不自动模拟叠层、持续时间与冷却，独立追击不计入技能合计。
                    </p>
                  </template>
                </section>
                <h3
                  v-if="[15502, 15508].includes(build.weaponId)"
                  class="calc-subheading"
                >
                  武器效果
                </h3>
                <template v-if="build.weaponId === 15502"
                  ><label class="calc-field"
                    >阿莫斯 · 箭矢飞行增伤层数<AppSelect
                      label="阿莫斯 · 箭矢飞行增伤层数"
                      v-model="build.conditions.amosStacks"
                      :options="
                        Array.from({ length: 6 }, (_, i) => ({
                          value: i,
                          label: `${i} 层`,
                        }))
                      "
                  /></label>
                  <p class="calc-help">
                    普攻与瞄准箭采用所选层数；霜华绽发额外加 3 层，合计
                    {{ Math.min(5, build.conditions.amosStacks + 3) }} 层，上限
                    5。战技、爆发与下落攻击不享受阿莫斯增伤。这里按层数计算，不将距离直接换算为层数。
                  </p></template
                >
                <label v-if="build.weaponId === 15508" class="calc-check"
                  ><input
                    v-model="build.conditions.aqua"
                    type="checkbox"
                  /><span
                    >若水：施放至命中期间，附近持续有敌人<small
                      >统一固定触发状态；不模拟途中进出被动范围。</small
                    ></span
                  ></label
                >

                <h3 class="calc-subheading">角色与圣遗物效果</h3>
                <label class="calc-check"
                  ><input
                    v-model="build.conditions.arrowHits"
                    type="checkbox"
                  /><span
                    >霜华矢箭矢命中目标<small
                      >关闭后，二段蓄力合计仅计绽发；一命也不会由这支箭矢先触发。</small
                    ></span
                  ></label
                >
                <label class="calc-check"
                  ><input
                    v-model="build.conditions.weakspot"
                    type="checkbox"
                  /><span
                    >瞄准箭命中可暴击要害<small
                      >各级瞄准箭按必暴计算，绽发仍按实际暴击率计算。</small
                    ></span
                  ></label
                >
                <label class="calc-check"
                  ><input
                    v-model="build.conditions.a1"
                    type="checkbox"
                    :disabled="build.ascension < 1"
                  /><span
                    >唯此一心 · 5 秒内的后续霜华矢<small
                      >箭矢与绽发暴击率 +20%；首次发射不享受。突破 1
                      解锁。</small
                    ></span
                  ></label
                >
                <label class="calc-check"
                  ><input
                    v-model="build.conditions.c1"
                    type="checkbox"
                    :disabled="build.constellation < 1"
                  /><span
                    >目标已经受到一命减抗<small
                      >所有冰伤段均采用 -15%
                      冰抗；关闭时单独处理箭矢先命中的绽发。</small
                    ></span
                  ></label
                >
                <label class="calc-field"
                  >四命 · 目标受伤加成层数<AppSelect
                    label="四命 · 目标受伤加成层数"
                    v-model="build.conditions.c4"
                    :disabled="build.constellation < 4"
                    :options="
                      Array.from({ length: 6 }, (_, i) => ({
                        value: i,
                        label: `${i} 层 · ${i * 5}%`,
                      }))
                    "
                /></label>
                <label class="calc-check"
                  ><input
                    v-model="build.conditions.shimenawa"
                    type="checkbox"
                    :disabled="(count.shimenawa || 0) < 4"
                  /><span
                    >追忆四件效果生效中<small
                      >假设施放战技时已成功消耗能量，且伤害处于 10
                      秒增益内。</small
                    ></span
                  ></label
                >
                <h3 class="calc-subheading">施放时属性与当前属性</h3>
                <p class="calc-help">
                  战技和爆发会记录施放时的自身属性。首次爆发不能从本次爆发获得天地交泰增伤；宗室四件也不默认计入本次爆发。
                </p>
                <div
                  v-for="(name, key) in {
                    current: '普攻 / 重击 / 下落攻击时',
                    skill: '元素战技施放时',
                    burst: '元素爆发施放时',
                  }"
                  :key="key"
                  class="calc-snapshot"
                >
                  <strong>{{ name }}</strong
                  ><label class="calc-check"
                    ><input
                      v-model="build.conditions[key].a4"
                      type="checkbox"
                      :disabled="build.ascension < 4"
                    /><span>处于已有的爆发领域 · 冰伤 +20%</span></label
                  ><label class="calc-check"
                    ><input
                      v-model="build.conditions[key].noblesse"
                      type="checkbox"
                      :disabled="(count.noblesse || 0) < 4"
                    /><span>自身宗室四件增益已生效 · 攻击 +20%</span></label
                  >
                </div>
              </template>
            </div>
          </div>
        </section>
        <div
          v-if="result.errors.length"
          class="calc-card calc-validation"
          role="alert"
        >
          <h2>请先修正输入</h2>
          <ul>
            <li v-for="error in result.errors" :key="error">{{ error }}</li>
          </ul>
          <p>当前输入无效，暂不展示旧伤害结果。</p>
        </div>
        <template v-else>
          <details
            v-if="result.panel"
            class="calc-card calc-stat-card"
            aria-label="角色属性面板"
          >
            <summary>角色属性面板 <span>查看当前配装属性</span></summary>
            <div class="calc-panel">
              <div>
                <span>生命值</span><strong>{{ fmt(result.panel.hp) }}</strong>
              </div>
              <div>
                <span>攻击力</span><strong>{{ fmt(result.panel.atk) }}</strong>
              </div>
              <div>
                <span>防御力</span><strong>{{ fmt(result.panel.def) }}</strong>
              </div>
              <div>
                <span>元素精通</span><strong>{{ fmt(result.panel.em) }}</strong>
              </div>
              <div>
                <span>面板暴击率</span
                ><strong>{{ pct(result.panel.cr) }}</strong>
              </div>
              <div>
                <span>暴击伤害</span><strong>{{ pct(result.panel.cd) }}</strong>
              </div>
              <div>
                <span>冰伤加成</span
                ><strong>{{ pct(result.panel.cryo) }}</strong>
              </div>
              <div>
                <span>元素充能效率</span
                ><strong>{{ pct(result.panel.er) }}</strong>
              </div>
            </div>
            <p class="calc-help">
              条件暴击率、攻击类型增伤和敌人减抗，按各伤害段单独应用。
            </p>
          </details>
          <section
            v-if="focusedDamage.length"
            class="calc-focus"
            aria-label="重点展示"
          >
            <div class="calc-section-heading">
              <h2>
                重点展示 <small>{{ focusedDamage.length }} 项</small>
              </h2>
              <button class="calc-text-button" @click="focusedIds = []">
                清空重点展示
              </button>
            </div>
            <div class="calc-focus-grid">
              <article
                v-for="item in focusedDamage"
                :key="item.key"
                class="calc-focus-card"
                :aria-label="`重点：${item.name}`"
              >
                <div class="calc-focus-title">
                  <span
                    >{{ item.category }} · {{ item.name
                    }}<small
                      class="calc-reaction-tag"
                      :class="{ melt: item.reactionLabel !== '直伤' }"
                      >{{ item.reactionLabel }}</small
                    ></span
                  ><button
                    :aria-label="`取消重点：${item.name}`"
                    @click="toggleFocus(item.key)"
                  >
                    ×
                  </button>
                </div>
                <span class="calc-focus-caption">期望伤害</span
                ><strong
                  ><span
                    class="damage-number"
                    :data-damage-element="item.element"
                    >{{ fmt(item.expected) }}</span
                  ></strong
                >
                <div class="calc-focus-numbers">
                  <span
                    >非暴击
                    <b
                      class="damage-number"
                      :data-damage-element="item.element"
                      >{{ fmt(item.nonCrit) }}</b
                    ></span
                  ><span
                    >暴击
                    <b
                      class="damage-number"
                      :data-damage-element="item.element"
                      >{{ fmt(item.crit) }}</b
                    ></span
                  >
                </div>
              </article>
            </div>
            <p class="calc-help">
              按所选各项独立展示，不相加为角色总伤害。期望值按各段暴击概率计算。
            </p>
          </section>
          <div
            v-if="
              hasEquipmentDamage && !display.groups.includes('装备附加伤害')
            "
            class="calc-note"
          >
            当前装备有独立追击伤害。<button
              class="calc-button"
              @click="showEquipmentDamage"
            >
              显示装备附加伤害
            </button>
          </div>
          <div class="calc-card calc-damage-table">
            <div class="calc-section-heading">
              <h2>
                伤害明细
                <small class="calc-visible-count"
                  >{{ tableGroups.length }} /
                  {{ damageGroups.length }} 类</small
                >
              </h2>
              <span>点 ☆ 放大展示 · 可多选</span>
            </div>
            <p class="calc-help">
              点 ☆ 将伤害放大展示，可多选；点击伤害名称查看计算过程。
            </p>
            <details class="calc-display-settings">
              <summary>显示设置 · 分类 / 数值列</summary>
              <fieldset>
                <legend>显示哪些伤害类型</legend>
                <label v-for="group in damageGroups" :key="group"
                  ><input
                    v-model="display.groups"
                    type="checkbox"
                    :value="group"
                  />{{ group }}</label
                >
              </fieldset>
              <fieldset>
                <legend>显示哪些数值列（至少一列）</legend>
                <label v-for="column in damageColumns" :key="column.key"
                  ><input
                    v-model="display.columns"
                    type="checkbox"
                    :value="column.key"
                    :disabled="
                      display.columns.length === 1 &&
                      display.columns.includes(column.key)
                    "
                  />{{ column.label }}</label
                >
              </fieldset>
              <p class="calc-help">
                直伤期望去掉融化倍率及额外反应伤害，但保留相同目标状态。反应附加为已包含在合计中的额外超导，不能再加一次；融化不是额外伤害段。筛选与折叠仅影响展示，已星标的伤害仍保留。
              </p>
            </details>
            <div class="calc-display-actions">
              <button class="calc-button" @click="showChargedOnly">
                只看重击
              </button>
              <button
                class="calc-button"
                @click="
                  display.collapsed = tableGroups.map((group) => group.name)
                "
              >
                全部收起
              </button>
              <button class="calc-button" @click="display.collapsed = []">
                全部展开
              </button>
              <button class="calc-text-button" @click="showAllDamage">
                恢复默认显示
              </button>
            </div>
            <p
              v-if="!tableGroups.length"
              class="calc-empty-display"
              role="status"
            >
              所有伤害类型均已隐藏。可在显示设置中重新勾选，或恢复默认显示。
            </p>
            <p v-else class="calc-mobile-table-hint">
              左右滑动查看全部数值，也可在显示设置中减少列数 →
            </p>
            <div
              v-if="tableGroups.length"
              class="calc-table-wrap"
              tabindex="0"
              role="region"
              aria-label="伤害数据，可横向滚动"
            >
              <table>
                <thead>
                  <tr>
                    <th class="calc-pin-col">关注</th>
                    <th>伤害段</th>
                    <th
                      v-for="column in visibleColumns"
                      :key="column.key"
                      :class="{
                        'calc-expected-col': column.key === 'expected',
                      }"
                    >
                      {{ column.label }}
                    </th>
                  </tr>
                </thead>
                <tbody v-for="group in tableGroups" :key="group.name">
                  <tr class="calc-group-row">
                    <th :colspan="2 + visibleColumns.length">
                      <button
                        class="calc-group-toggle"
                        :aria-expanded="!display.collapsed.includes(group.name)"
                        :aria-label="`${group.name}：${display.collapsed.includes(group.name) ? '展开' : '收起'}`"
                        @click="toggleGroup(group.name)"
                      >
                        <span
                          >{{
                            display.collapsed.includes(group.name) ? "▸" : "▾"
                          }}
                          {{ group.name }}
                          <small>{{ group.rows.length }} 项</small></span
                        ><span>{{
                          display.collapsed.includes(group.name)
                            ? "展开"
                            : "收起"
                        }}</span>
                      </button>
                    </th>
                  </tr>
                  <template v-if="!display.collapsed.includes(group.name)">
                    <tr
                      v-for="row in group.rows"
                      :key="row.key"
                      :class="{ selected: row.key === `hit:${selectedRow}` }"
                    >
                      <td class="calc-pin-col">
                        <button
                          class="calc-pin"
                          :class="{ pinned: focusedIds.includes(row.key) }"
                          :aria-label="`重点展示：${row.name}`"
                          :aria-pressed="focusedIds.includes(row.key)"
                          @click="toggleFocus(row.key)"
                        >
                          {{ focusedIds.includes(row.key) ? "★" : "☆" }}
                        </button>
                      </td>
                      <td class="calc-damage-name">
                        <button
                          v-if="row.key.startsWith('hit:')"
                          :aria-pressed="selectedRow === row.id"
                          @click="selectedRow = row.id"
                        >
                          {{ row.name }}
                        </button>
                        <span v-else>{{ row.name }}</span>
                        <small
                          v-if="enemy.aura !== 'none'"
                          class="calc-reaction-tag"
                          :class="{ melt: row.reactionLabel !== '直伤' }"
                          >{{ row.reactionLabel }}</small
                        >
                      </td>
                      <td
                        v-for="column in visibleColumns"
                        :key="column.key"
                        :class="{
                          'calc-expected-col': column.key === 'expected',
                        }"
                      >
                        <span
                          class="damage-number"
                          :data-damage-element="row.element"
                          >{{ fmt(row[column.key]) }}</span
                        >
                      </td>
                    </tr>
                  </template>
                </tbody>
              </table>
            </div>
          </div>
          <div v-if="detail" class="calc-card calc-breakdown">
            <div class="calc-section-heading">
              <h2>{{ detail.name }}</h2>
              <button class="calc-text-button" @click="selectedRow = ''">
                收起明细
              </button>
            </div>
            <dl>
              <div>
                <dt>采用{{ detail.scaling }}</dt>
                <dd>{{ fmt(detail.atk) }}</dd>
              </div>
              <div>
                <dt>伤害倍率</dt>
                <dd>
                  <ScalingText
                    :value="pct(detail.ratio)"
                    :variants="damageTalentValues(detail.id)"
                    kind="talent"
                    :element="detail.element"
                    :context="detail.id"
                  />
                </dd>
              </div>
              <div v-if="detail.flatDamage">
                <dt>加算基础伤害</dt>
                <dd>{{ fmt(detail.flatDamage) }}</dd>
              </div>
              <div>
                <dt>适用伤害加成</dt>
                <dd>{{ pct(detail.bonus) }}</dd>
              </div>
              <div>
                <dt>有效暴击率</dt>
                <dd>{{ pct(detail.cr) }}</dd>
              </div>
              <div>
                <dt>防御乘区</dt>
                <dd>{{ detail.defense.toFixed(4) }}</dd>
              </div>
              <div>
                <dt>采用元素精通</dt>
                <dd>{{ fmt(detail.em) }}</dd>
              </div>
              <div>
                <dt>
                  {{
                    detail.reaction === "melt"
                      ? "融化乘区"
                      : "增幅反应乘区（不适用）"
                  }}
                </dt>
                <dd>{{ detail.reactionMultiplier.toFixed(4) }}</dd>
              </div>
              <div>
                <dt>反应效果</dt>
                <dd>{{ detail.reactionLabel }}</dd>
              </div>
              <div>
                <dt>额外反应伤害（不暴击）</dt>
                <dd>{{ fmt(detail.reactionDamage) }}</dd>
              </div>
              <div v-if="detail.reactionDamage">
                <dt>反应冰抗乘区</dt>
                <dd>{{ detail.reactionResistance.toFixed(4) }}</dd>
              </div>
              <div>
                <dt>不计反应的直伤期望</dt>
                <dd>{{ fmt(detail.directExpected) }}</dd>
              </div>
              <div>
                <dt>抗性乘区</dt>
                <dd>{{ detail.resistance.toFixed(4) }}</dd>
              </div>
            </dl>
            <p class="calc-formula">
              非暴击 = (采用属性 × 伤害倍率 + 加算基础伤害) × (1 + 伤害加成) ×
              防御乘区 × 抗性乘区 × 增幅反应乘区 + 额外反应伤害
            </p>
            <p class="calc-help">
              {{ detail.note || "采用当前选定的固定条件。" }}
              计算使用未四舍五入的原始数据，显示数值保留一位小数。
            </p>
          </div>
          <p class="calc-help calc-result-note">
            命中组合按注明的次数计算；不同动作互不相加。冰莲继承生命值
            {{ fmt(result.panel?.lotusHp) }}，属于召唤物属性，不是伤害。
          </p>
        </template>
      </section>
    </div>
    <section
      v-if="libraryOpen && compareOpen && library.saved.length >= 2"
      id="suit-comparison"
      class="calc-card calc-comparison"
      tabindex="-1"
      aria-label="配装对比"
    >
      <div class="calc-section-heading">
        <h2>两套配装，同一目标</h2>
        <NuxtLink
          class="calc-return-link"
          :to="{ hash: '#build-settings' }"
          replace
          >返回配装设置 ↑</NuxtLink
        >
      </div>
      <div class="calc-fields calc-compare-selectors">
        <label class="calc-field"
          >基准套装<AppSelect
            label="基准套装"
            v-model="comparisonIds[0]"
            :options="
              library.saved.map((item) => ({
                value: item.id,
                label: item.build.name,
              }))
            " /></label
        ><label class="calc-field"
          >对比套装<AppSelect
            label="对比套装"
            v-model="comparisonIds[1]"
            :options="
              library.saved.map((item) => ({
                value: item.id,
                label: item.build.name,
              }))
            "
        /></label>
      </div>
      <p class="calc-help">
        当前反应：{{
          auraInfo.name
        }}。变化表示对比套装相对基准套装的增减。使用我的套装中已保存的配置，编辑中的改动需要保存后才会参与对比；敌人设置共用。
      </p>
      <p
        v-if="compared.length !== 2 || results.some((r) => r.errors.length)"
        class="calc-validation"
        role="alert"
      >
        请选择两套已保存套装，并修正敌人输入后进行对比。
      </p>
      <template v-else
        ><div class="calc-compare-cards">
          <div v-for="(total, i) in results[0]!.totals" :key="total.id">
            <span>{{ total.name }}</span
            ><strong>{{
              diff(total.expected, results[1]!.totals[i]!.expected)
            }}</strong
            ><small
              >{{ fmt(total.expected) }} →
              {{ fmt(results[1]!.totals[i]!.expected) }}</small
            >
          </div>
        </div>
        <details>
          <summary>展开所有伤害段对比</summary>
          <div class="calc-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>伤害段</th>
                  <th>{{ compared[0]!.build.name }}</th>
                  <th>{{ compared[1]!.build.name }}</th>
                  <th>变化</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in comparisonRows" :key="row.id">
                  <td>{{ row.name }}</td>
                  <td>
                    {{
                      fmt(
                        results[0]!.rows.find((r) => r.id === row.id)?.expected,
                      )
                    }}
                  </td>
                  <td>
                    {{
                      fmt(
                        results[1]!.rows.find((r) => r.id === row.id)?.expected,
                      )
                    }}
                  </td>
                  <td>{{ rowDifference(row) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </details></template
      >
    </section>
    <details class="calc-method">
      <summary>计算范围、数据来源与后续扩展</summary>
      <p>
        计算固定条件下的单次命中，已支持甘雨触发融化、超导和冻结状态；不模拟其他角色的反应伤害、循环
        DPS、护盾和远距离箭矢衰减。
      </p>
      <p>
        当前支持甘雨 1–90 级、图鉴全部 {{ weapons.length }} 把弓与
        {{ sets.length - 1 }}
        套圣遗物。武器遵循各自等级、突破与精炼上限；只启用甘雨单人能够使用的效果。圣遗物词条是手动输入，不校验掉落和强化组合是否合法。敌人按命中前固定状态计算；没有队友、共鸣、食物、深渊祝福和循环时间轴。
      </p>
      <p>
        数值来源
        <a
          href="https://github.com/theBowja/genshin-db"
          target="_blank"
          rel="noreferrer"
          >{{ dataSource.replace("@", " ") }}</a
        >；机制参考
        <a
          href="https://library.keqingmains.com/characters/cryo/ganyu"
          target="_blank"
          rel="noreferrer"
          >KQM 甘雨研究</a
        >、<a
          href="https://library.keqingmains.com/damage/"
          target="_blank"
          rel="noreferrer"
          >伤害公式</a
        >与
        <a
          href="https://keqingmains.com/ganyu/"
          target="_blank"
          rel="noreferrer"
          >甘雨装备说明</a
        >、<a
          href="https://library.keqingmains.com/equipment/weapons/bows"
          target="_blank"
          rel="noreferrer"
          >弓武器机制</a
        >、<a
          href="https://library.keqingmains.com/equipment/artifacts"
          target="_blank"
          rel="noreferrer"
          >圣遗物机制</a
        >。融化机制参考
        <a
          href="https://github.com/KQM-git/TCL/blob/master/docs/combat-mechanics/_formulas/amplifying.md"
          target="_blank"
          rel="noreferrer"
          >KQM 增幅反应公式</a
        >，以及
        <a
          href="https://library.keqingmains.com/combat-mechanics/elemental-effects/transformative-reactions"
          target="_blank"
          rel="noreferrer"
          >KQM 剧变反应规则</a
        >。超导采用更新后的 1.5
        系数与角色等级曲线，按指定附着条件计算，不自动模拟元素量消耗。这是规则版本
        3，未声称与当前正式服所有新增机制一致。
      </p>
    </details>
    <LazyCalcEquipmentPicker
      v-if="equipmentPicker !== null"
      kind="weapon"
      title="选择武器"
      :subtitle="`甘雨 · 弓 · 共 ${weapons.length} 把武器`"
      :items="weaponItems"
      :selected="String(build.weaponId)"
      @close="equipmentPicker = null"
      @choose="chooseEquipment"
    />
    <LazyMyArtifactPicker v-if="artifactPickerOpen" :slot="selectedArtifact" @select="chooseOwnedArtifact" @close="artifactPickerOpen=false" />
    <LazyMyArtifactEditor v-if="artifactSaveDraft" :initial="artifactSaveDraft" :busy="artifactStore.busy.value" :error="artifactSaveError" @save="saveArtifactToInventory" @close="artifactSaveDraft=undefined" />
    <LazyCalcArtifactBuilder
      v-if="artifactBuilderOpen"
      :equipped="build.artifacts.map((a) => a.set)"
      @close="artifactBuilderOpen = false"
      @apply="applyArtifactSelection"
    />
  </div>
</template>

<style scoped src="~/assets/calculator.css"></style>
