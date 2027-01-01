import { computed, ref, shallowRef, watch, toRaw, onScopeDispose } from 'vue';
import { trialRolls } from './damage-trial.ts';
import * as ganyu from './single-report.js';

const { loadoutChanged, scoreValue, panelRows, rollGain } = ganyu;

export function useSingleSession(props, emit) {
  const { createConfig, withEnvironment, updateConfig, restoreSection, changes, evaluate, buildFor, reportHits } =
    props.adapter || ganyu;
  const initialBuild = toRaw(props.build);
  const initial = createConfig(initialBuild, toRaw(props.setup));
  const now = shallowRef(initial);
  const reference = shallowRef(initial);
  const custom = computed(() => reference.value !== initial);
  const category = ref('actor'),
    sim = ref(false),
    rolls = shallowRef({});
  const mode = ref('main'),
    metric = ref('expected'),
    absolute = ref(false);
  const modal = ref(''),
    message = ref('');
  let timer;
  function notify(text) {
    clearTimeout(timer);
    message.value = text;
    timer = setTimeout(() => (message.value = ''), 2000);
  }
  onScopeDispose(() => clearTimeout(timer));
  const hasDraft = computed(() => Object.keys(rolls.value).length > 0);
  const simRows = computed(() => trialRolls(now.value.relics, rolls.value));
  const substats = computed(() =>
    sim.value && hasDraft.value ? Object.fromEntries(simRows.value.map((r) => [r.k, r.value])) : undefined
  );
  const build = computed(() => buildFor(initialBuild, now.value));
  const baseBuild = computed(() => buildFor(initialBuild, reference.value));
  const result = computed(() => evaluate(now.value, build.value, substats.value));
  const baseline = computed(() =>
    sim.value
      ? hasDraft.value
        ? evaluate(now.value, build.value)
        : result.value
      : evaluate(withEnvironment(reference.value, now.value), baseBuild.value)
  );
  const dirty = computed(() => changes(now.value, reference.value, initial, result.value, baseline.value));
  const comparing = computed(() => (sim.value ? hasDraft.value : dirty.value.gear));
  const canReset = computed(() => custom.value || hasDraft.value || dirty.value.gear || dirty.value.environment);
  const stats = computed(() =>
    props.adapter
      ? props.adapter.stats(baseline.value, result.value)
      : panelRows(baseline.value.r.panel, result.value.r.panel)
  );
  const hits = computed(() => reportHits(result.value, baseline.value, mode.value));
  const remembered = ref({});
  const selected = computed(
    () =>
      hits.value.find((r) => r.id === remembered.value[mode.value] && scoreValue(r) != null) ??
      hits.value.find((r) => scoreValue(r) != null)
  );
  function chooseHit(row, by) {
    if (!sim.value || scoreValue(row) == null) return;
    remembered.value[mode.value] = row.id;
    if (by) metric.value = by;
  }
  const gains = computed(() =>
    !sim.value
      ? []
      : props.adapter
      ? props.adapter.gains(result.value, simRows.value, selected.value, metric.value)
      : simRows.value.map((r) => rollGain(now.value, build.value, substats.value, selected.value, metric.value, r))
  );
  const net = computed(() => simRows.value.reduce((sum, r) => sum + r.n, 0));
  let origin;
  function switchMode(value) {
    if (sim.value === value) return;
    if (!value) origin = now.value;
    else if (hasDraft.value && origin && JSON.stringify(now.value) !== JSON.stringify(origin))
      notify('已基于最新配置重新模拟');
    sim.value = value;
  }
  function editRoll(row, value) {
    if (!Number.isSafeInteger(value)) return;
    const next = { ...rolls.value };
    const count = Math.max(row.min, value);
    if (count) next[row.k] = count;
    else delete next[row.k];
    rolls.value = next;
  }
  function clearRolls() {
    rolls.value = {};
    origin = undefined;
  }
  // Only a committed loadout edit invalidates a trial. Passive switches,
  // combat conditions, viewing another hit and capturing a baseline never do.
  function replace(next, feedback = '', restoring = false) {
    const clear = hasDraft.value && (restoring || loadoutChanged(now.value, next));
    if (clear) clearRolls();
    now.value = next;
    if (clear) notify((restoring ? feedback : '配装已变更') + '，模拟词条已重置');
    else if (feedback) notify(feedback);
  }
  function adjust(scope, key, value) {
    if (scope === 'bow' && key === 'id' && value !== now.value.bow.id && sim.value) {
      switchMode(false);
      category.value = 'weapon';
    }
    replace(updateConfig(now.value, scope, key, value, build.value));
  }
  function resetSection(tab) {
    const title = {
      actor: '角色',
      weapon: '武器',
      artifact: '圣遗物',
      party: '队伍',
      enemy: '敌人',
      reaction: '反应',
      hit: '攻击条件',
    }[tab];
    const restore = ['actor', 'weapon', 'artifact'].includes(tab);
    replace(
      restoreSection(tab, now.value, reference.value, initial, result.value, baseline.value),
      (restore ? '已恢复基准中的' : '已重置') + title + '设置'
    );
  }
  function restore() {
    replace(withEnvironment(reference.value, now.value), '已恢复基准配装', true);
  }
  function capture() {
    if (custom.value && modal.value !== 'overwrite') {
      modal.value = 'overwrite';
      return;
    }
    const old = evaluate(withEnvironment(initial, now.value), buildFor(initialBuild, initial));
    reference.value = changes(now.value, initial, initial, result.value, old).gear ? now.value : initial;
    modal.value = '';
    notify(custom.value ? '已将当前配装设为基准' : '已恢复初始配装基准');
  }
  function resetAll() {
    modal.value = '';
    reference.value = initial;
    replace(initial, '已恢复初始设置', true);
  }
  function resetReference() {
    modal.value = '';
    reference.value = initial;
    notify('已使用初始配置作为基准');
  }
  watch(now, (next, old) => {
    if (props.adapter) {
      if (next.scene !== old.scene) emit('update:setup', next.scene);
      return;
    }
    const { enemy, partyElements, partyTraits, shared, equipment, stacks } = next;
    if (
      enemy === old.enemy &&
      partyElements === old.partyElements &&
      partyTraits === old.partyTraits &&
      shared === old.shared &&
      equipment === old.equipment &&
      stacks === old.stacks
    )
      return;
    emit('update:setup', structuredClone({
      enemy, partyElements, partyTraits, shared, equipment: { ...equipment, ...stacks },
    }));
  });
  return {
    initial,
    now,
    reference,
    custom,
    category,
    sim,
    mode,
    metric,
    absolute,
    modal,
    message,
    hasDraft,
    simRows,
    build,
    baseBuild,
    result,
    baseline,
    dirty,
    comparing,
    canReset,
    stats,
    hits,
    selected,
    chooseHit,
    gains,
    net,
    switchMode,
    editRoll,
    clearRolls,
    adjust,
    resetSection,
    restore,
    capture,
    resetAll,
    resetReference,
  };
}
