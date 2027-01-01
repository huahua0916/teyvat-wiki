<script setup>
import DamageConditionList from './DamageConditionList.vue';
import { artifactGroups } from '~/calculator/damage/config/artifacts/groups';
import { artifactBenefitLines, artifactPassiveLines } from '~/calculator/damage/config/artifacts/benefits';
import { computed, ref, nextTick, h, toRaw } from 'vue';
import { slots, emptyArtifacts, mainStats, statLabels as artifactLabels } from '~/calculator/engine';
import { setById } from '~/calculator/ganyu/combat.js';
import {
  mainRank,
  rankCap,
  pieceLevel,
  displayAffix,
  fieldNumber,
  manualRow,
  fillMaxMain,
} from '~/calculator/ganyu/precision.js';
import { shortStats, equipped, relicEntries, relicSetShortName } from '~/calculator/ganyu/artifact-display.js';
import {
  allowedRanks,
  changePieceGrade,
  alignSubRows,
  applyBundle,
  subNames,
} from '~/calculator/ganyu/artifact-edit.js';
import { loadoutArtifactSets as allSets } from '~/calculator/loadout';
import { GANYU_ID } from '~/domain/my-characters';

const props = defineProps({ actorId: { type:String, default:GANYU_ID }, element: { type:String, default:'cryo' }, wearing: Array, suits: Array, panel: Object, values: Object, changed: Array, previous: Object });
const emit = defineEmits(['change']);
const imageUrl = usePublicImageUrl();
const shortSet = (id) => relicSetShortName(setById.get(id)?.name || '');
const wearing = computed(() => props.wearing);
const suits = computed(() => props.suits.map(g => {
  const groupedNote = g.note && g.items.some(c => artifactGroups[c.key]);
  const items = g.items.map(c => ({ ...c, lines: artifactBenefitLines(c, props.panel) }));
  if (groupedNote) items[0].lines = [g.note];
  const passive = g.effects.some(e => e.pieces === 4) ? artifactPassiveLines(g.set.id, props.panel) : [];
  return { ...g, items, groupedNote, passive };
}));
const clone = (item) => structuredClone(toRaw(item));
function RelicIcon({ id, slot = 0, rank }) {
  const image = relicEntries[id]?.pictures[slot];
  if (!image) return h('span', { class: 'relic-empty', 'aria-hidden': 'true' }, '＋');
  return h('img', {
    class: 'relic-icon',
    'data-rarity': rank ?? setById.get(id).rarity,
    src: imageUrl(image, 'webp'),
    loading: 'lazy',
    alt: '',
  });
}
const activeTitle = computed(() => {
  const groups = suits.value;
  if (!groups.length) return wearing.value.some(equipped) ? '散件搭配' : '未装备圣遗物';
  if (groups.length === 1) return groups[0].title;
  return groups.map((g) => shortSet(g.set.id) + ' ' + g.effects.at(-1).pieces).join(' + ');
});
const dialog = ref(null),
  dialogRoot = ref(),
  listBox = ref(),
  q = ref(''),
  savedKeep = ref(3);
const piece = ref(null),
  part = ref(0),
  notice = ref(''),
  fault = ref('');
const fullSet = ref(''),
  pair = ref([]),
  modePair = ref(false),
  keep = ref(3);
const isBundle = computed(() => dialog.value === 'bundle');
const subOptions = computed(() => Object.keys(subNames)
  .filter(value => value !== piece.value.main.stat)
  .map(value => ({ value, label: subNames[value] })));
const ranks = computed(() => (piece.value ? allowedRanks(piece.value, part.value) : []));
const combo = computed(() => (modePair.value ? pair.value : fullSet.value ? [fullSet.value] : []));
const placement = computed(() => {
  const ids = combo.value;
  const free = [0, 1, 2, 3, 4].filter((i) => i !== keep.value);
  if (ids.length === 1) return [free];
  const a = [],
    b = [];
  let other = [];
  for (const i of free) {
    if (ids[0] && wearing.value[i].set === ids[0] && a.length < 2) a.push(i);
    else if (ids[1] && wearing.value[i].set === ids[1] && b.length < 2) b.push(i);
    else other.push(i);
  }
  a.push(...other.splice(0, 2 - a.length));
  b.push(...other);
  return [a.sort(), b.sort()];
});
const plan = computed(() => {
  if (!isBundle.value || combo.value.length !== (modePair.value ? 2 : 1)) return null;
  const draft = { artifacts: clone(wearing.value) };
  combo.value.forEach((id, k) => applyBundle(draft, id, props.actorId, props.element, placement.value[k]));
  return draft.artifacts;
});
// allSets already follows the artifact archive's default order.
const bundleSets = allSets.filter((o) => o.slots.length === 5 && o.two && o.four);
const optionsList = computed(() => {
  if (isBundle.value) return bundleSets;
  const search = q.value.trim().toLowerCase(),
    idx = part.value;
  return allSets.filter(
    (o) =>
      o.slots.includes(idx) &&
      (!search ||
        [o.name, shortSet(o.id), relicEntries[o.id].names[idx]].some((n) => n?.toLowerCase().includes(search)))
  );
});
const filledSubs = (p) => p.subs.filter((r) => r.value > 0);
function wornLabel(p, i) {
  if (!equipped(p)) return '未装备';
  const sub = filledSubs(p)
    .map((r) => subNames[r.stat] + ' ' + displayAffix(r))
    .join('，');
  return (
    setById.get(p.set).name +
    ' · ' +
    (relicEntries[p.set]?.names[i] ?? slots[i]) +
    '。主词条 ' +
    artifactLabels[p.main.stat].replace(' %', '') +
    ' ' +
    displayAffix(p.main) +
    '。' +
    (sub ? '副词条 ' + sub : '暂无副词条')
  );
}
function resetList() {
  q.value = '';
  if (listBox.value) listBox.value.scrollTop = 0;
}
async function showRelic(kind) {
  dialog.value = kind;
  pendingRemove.value = false;
  resetList();
  await nextTick();
  dialogRoot.value?.querySelector('.picker-close')?.focus({ preventScroll: true });
}
function bundleOpen() {
  const groups = suits.value.filter((g) => g.count >= 2);
  fullSet.value = groups.find((g) => g.count >= 4)?.set.id || '';
  pair.value = groups.filter((g) => g.count < 4).map((g) => g.set.id);
  modePair.value = pair.value.length === 2;
  keep.value = decideKeep(wearing.value, savedKeep.value);
  showRelic('bundle');
}
function decideKeep(items, current) {
  const sizes = {};
  for (const p of items) if (equipped(p)) sizes[p.set] = (sizes[p.set] || 0) + 1;
  const isExtra = (i) => !equipped(items[i]) || sizes[items[i].set] === 1;
  if (isExtra(current)) return current;
  return [3, 4, 2, 1, 0].find(isExtra) ?? current;
}
function choosePair(flag) {
  if (modePair.value === flag) return;
  modePair.value = flag;
  resetList();
}
const pendingRemove = ref(false);
const setLoss = computed(() => {
  const old = wearing.value[part.value];
  if (!piece.value || !equipped(old) || (!pendingRemove.value && piece.value.set === old.set)) return '';
  const suit = suits.value.find(g => g.set.id === old.set);
  if (!suit?.effects.some(effect => effect.pieces === suit.count)) return '';
  return suit.title + ' ' + suit.count + ' 件 → ' + (suit.count - 1) + ' 件，' + suit.count + ' 件套效果将失效';
});
function removePiece() {
  if (!pendingRemove.value) {
    pendingRemove.value = true;
    if (setLoss.value) return;
  }
  finishPiece(true);
}
function pieceOpen(i) {
  pendingRemove.value = false;
  part.value = i;
  piece.value = clone(wearing.value[i]);
  if (equipped(piece.value)) {
    const p = piece.value;
    p.rarity = mainRank(p);
    p.level = pieceLevel(p);
    alignSubRows(p.subs, p.main.stat);
  }
  notice.value = '';
  fault.value = '';
  showRelic(equipped(piece.value) ? 'editor' : 'list');
}
function dismissRelic() {
  dialog.value = null;
}
async function closeRelic() {
  if (dialog.value === 'list' && equipped(piece.value)) {
    dialog.value = 'editor';
    await nextTick();
    dialogRoot.value?.querySelector('.piece-name')?.focus({ preventScroll: true });
  } else dismissRelic();
}
function listChoose(id) {
  if (isBundle.value) {
    if (!modePair.value) {
      fullSet.value = id;
      return;
    }
    const i = pair.value.indexOf(id);
    if (i !== -1) pair.value.splice(i, 1);
    else if (pair.value.length < 2) pair.value.push(id);
    return;
  }
  const p = piece.value,
    i = part.value;
  if (!equipped(p) || p.set === 'none') {
    const b = { artifacts: emptyArtifacts() };
    if (setById.get(id).slots.length === 5) {
      applyBundle(b, id, props.actorId, props.element);
      piece.value = b.artifacts[i];
    } else {
      p.set = id;
      p.main.stat = 'cr';
      alignSubRows(p.subs, 'cr');
      grade(allowedRanks(p, i).at(-1));
    }
  } else if (p.set !== id) {
    const old = mainRank(p);
    p.set = id;
    const ranks = allowedRanks(p, i);
    if (!ranks.includes(old)) changePieceGrade(p, ranks.at(-1), rankCap(ranks.at(-1)), i);
    else fillMaxMain(p);
  }
  closeRelic();
}
function grade(rank, level) {
  const p = piece.value;
  const cap = rankCap(rank);
  const n = level ?? (pieceLevel(p) === rankCap(mainRank(p)) ? cap : Math.min(cap, pieceLevel(p)));
  changePieceGrade(p, rank, n, part.value);
}
function mainChange(stat) {
  const p = piece.value;
  const i = p.subs.findIndex((r) => r.stat === stat && r.value > 0);
  p.main.stat = stat;
  alignSubRows(p.subs, stat);
  fillMaxMain(p);
  notice.value = i >= 0 ? '「' + subNames[stat] + '」已改为主词条，请重新填写第 ' + (i + 1) + ' 条副词条。' : '';
}
function subChange(i, stat) {
  const rows = piece.value.subs;
  const j = rows.findIndex((r) => r.stat === stat);
  if (j >= 0) [rows[i], rows[j]] = [rows[j], rows[i]];
  else rows[i] = { stat, value: 0 };
  notice.value = '';
  fault.value = '';
}
function typeSub(row, i, el) {
  fault.value = '';
  if (el.validity.valid)
    piece.value.subs[i] = manualRow(piece.value, row.stat, el.value === '' ? 0 : el.valueAsNumber);
}
function validInputs() {
  const bad = dialogRoot.value?.querySelector('input:invalid');
  if (bad) {
    fault.value = '副词条数值应在 0 到 100000 之间，也可以留空。';
    bad.focus();
    return false;
  }
  return true;
}
function finishPiece(remove = false) {
  if (!remove && !validInputs()) return;
  const rows = clone(wearing.value);
  const i = part.value;
  rows[i] = remove ? emptyArtifacts()[i] : clone(piece.value);
  delete rows[i].source;
  savedKeep.value = decideKeep(rows, savedKeep.value);
  emit('change', 'relics', null, rows);
  dismissRelic();
}
function finishBundle() {
  if (!plan.value) return;
  savedKeep.value = keep.value;
  emit('change', 'relics', null, clone(plan.value));
  dismissRelic();
}
function changeAmount(c, e) {
  const n = Number(e.target.value);
  if (Number.isFinite(n)) emit('change', 'equipment', c.key, Math.max(0, Math.min(n, c.max)));
  e.target.value = String(props.values[c.key]);
}
</script>

<template>
  <div class="relic-panel">
    <div class="relic-heading">
      <div aria-live="polite">
        <b>{{ activeTitle }}</b
        ><span v-if="suits.length === 1">{{ suits[0].effects.at(-1).pieces }} 件套</span>
      </div>
      <button type="button" class="change-kit" aria-haspopup="dialog" @click="bundleOpen">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16l-4-4M20 17H4l4 4" /></svg>更换套装
      </button>
    </div>
    <div class="relic-row" role="group" aria-label="单件更换">
      <button
        type="button"
        class="slot-item" :data-edited="changed[i]"
        v-for="(p, i) of wearing"
        :key="i"
        @click="pieceOpen(i)"
        :aria-label="'更换' + slots[i]"
        aria-haspopup="dialog"
        :aria-describedby="'wearing-' + i"
      >
        <span class="slot-pic">
          <RelicIcon :id="p.set" :slot="i" :rank="p.rarity" />
          <span v-if="equipped(p)" class="enhance">+{{ p.level }}</span>
        </span>
        <span class="slot-name"
          >{{ slots[i] }}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg
        ></span>
        <template v-if="equipped(p)">
          <span class="slot-detail"
            ><span>{{ shortStats[p.main.stat] }}</span
            ><strong>{{ displayAffix(p.main) }}</strong></span
          >
          <span class="slot-subs">
            <span
              class="slot-sub"
              v-for="sub in filledSubs(p)"
              :key="sub.stat"
              :class="{ extended: displayAffix(sub).length > 5 }"
              :style="{ '--digits': displayAffix(sub).length }"
            >
              <span>{{ shortStats[sub.stat] }}</span
              ><strong>{{ displayAffix(sub) }}</strong>
            </span>
            <small v-if="!filledSubs(p).length">无副词条</small>
          </span>
        </template>
        <small v-else>未装备</small>
        <span hidden :id="'wearing-' + i">{{ wornLabel(p, i) }}</span>
      </button>
    </div>
    <div
      class="set-bonus"
      :class="{
        duo: suits.length === 2 && suits.every((x) => x.effects.length === 1 && !x.items.length && !x.note),
      }"
      v-for="g of suits"
      :key="g.set.id"
    >
      <div v-if="suits.length > 1" class="relic-subtitle">{{ g.title }}</div>
      <DamageConditionList :rows="g.items" :links="artifactGroups">
        <template #default="{ row: c, sub, expanded }">
          <label :data-key="c.key" class="setting relic-control" :data-edited="values[c.key]!==previous[c.key]">
            <span>
              <b>{{ sub?.label ?? c.label }}</b>
              <small v-if="sub?.hint ?? c.singleHint ?? c.hint">{{ sub?.hint ?? c.singleHint ?? c.hint }}</small>
              <template v-if="!expanded">
                <small v-for="line in c.lines" :key="line" class="current-benefit" :data-benefit="c.key">{{ line }}</small>
              </template>
            </span>
            <input
              v-if="c.max === 1 && !c.choices"
              type="checkbox"
              role="switch"
              :aria-label="c.label"
              :disabled="c.locked"
              :checked="!!values[c.key]"
              @change="$emit('change', 'equipment', c.key, +$event.target.checked)"
            />
            <input
              v-else-if="c.max > 100"
              class="amount"
              type="number"
              :min="0"
              :max="c.max"
              :value="values[c.key]"
              :disabled="c.locked"
              :aria-label="c.label"
              @change="changeAmount(c, $event)"
              @keydown.enter="$event.target.blur()"
            />
            <AppSelect v-else compact fit-options search-mode="off" :label="c.label"
              :model-value="values[c.key]" :disabled="c.locked"
              :options="Array.from({ length: c.max + 1 }, (_, value) => ({
                value, label: c.choices?.[value] ?? value + (c.unit ?? (c.key === 'reverie' ? ' 档' : ' 层')),
                disabled: value > (c.limit ?? c.max),
              }))"
              @change="$emit('change', 'equipment', c.key, $event)" />
          </label>
        </template>
        <template #benefits="{ rows }">
          <div v-if="rows[0].lines.length" class="condition-benefits" aria-live="polite">
            <small v-for="line in rows[0].lines" :key="line" class="current-benefit" :class="{ 'relic-note': g.groupedNote }" :data-benefit="rows[0].key">{{ line }}</small>
          </div>
        </template>
      </DamageConditionList>
      <p v-if="g.note && !g.groupedNote" class="relic-note">{{ g.note }}</p>
      <div v-if="g.passive.length" class="condition-benefits" aria-live="polite">
        <small v-for="line in g.passive" :key="line" class="current-benefit" :data-benefit="g.set.id">{{ line }}</small>
      </div>
      <div v-for="eff of g.effects" class="effect" :key="eff.pieces">
        <b>{{ eff.pieces }} 件套</b><span>{{ eff.description }}</span>
      </div>
    </div>
    <p v-if="!suits.length" class="relic-none">当前未触发套装效果</p>
  </div>
  <DamageDialog v-if="dialog" label="relic-title" @dismiss="closeRelic">
    <section class="bow-dialog relic-dialog" ref="dialogRoot" :data-view="dialog">
      <header class="picker-title">
        <button
          v-if="dialog === 'list' && equipped(piece)"
          class="relic-back"
          aria-label="返回单件编辑"
          @click="closeRelic"
        >
          <svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" /></svg>
        </button>
        <h2 id="relic-title">{{ isBundle ? '更换套装' : (dialog === 'list' ? '选择' : '更换') + slots[part] }}</h2>
        <button type="button" class="picker-close" aria-label="关闭圣遗物弹窗" @click="dismissRelic">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M6 18 18 6" /></svg>
        </button>
      </header>
      <template v-if="dialog === 'editor'">
        <div class="piece-body bow-scroll" @input="pendingRemove = false" @change="pendingRemove = false">
          <button
            type="button"
            class="piece-name"
            aria-label="选择圣遗物"
            @click="validInputs() && showRelic('list')"
          >
            <RelicIcon :id="piece.set" :slot="part" :rank="piece.rarity" />
            <span
              ><b>{{ relicEntries[piece.set]?.names[part] ?? '散件' }}</b
              ><small>{{ setById.get(piece.set).name }}</small></span
            >
            <span class="name-action"
              >更换<svg viewBox="0 0 24 24"><path d="m9 5 7 7-7 7" /></svg
            ></span>
          </button>
          <div class="grade">
            <label>星级
              <AppSelect compact fit-options search-mode="off" label="圣遗物星级" :model-value="piece.rarity"
                :options="ranks.map(value => ({ value, label: value + ' 星' }))" @change="grade($event)" />
            </label>
            <label>强化
              <AppSelect compact fit-options search-mode="off" label="圣遗物强化等级" :model-value="piece.level"
                :options="Array.from({ length: rankCap(piece.rarity) + 1 }, (_, value) => ({ value, label: '+' + value }))"
                @change="grade(piece.rarity, $event)" />
            </label>
          </div>
          <h3>主词条</h3>
          <div class="affix">
            <span v-if="mainStats[part].length === 1" class="fixed-main">{{
              artifactLabels[piece.main.stat]
            }}</span>
            <AppSelect v-else compact fit-options search-mode="off" label="主词条类型" :model-value="piece.main.stat"
              :options="mainStats[part].map(value => ({ value, label: artifactLabels[value] }))" @change="mainChange" />
            <output aria-label="主词条数值" aria-live="polite">{{ displayAffix(piece.main) }}</output>
          </div>
          <h3>副词条</h3>
          <div v-for="(row, j) of piece.subs" :key="j" class="affix">
            <AppSelect compact fit-options search-mode="off" :label="'第 ' + (j + 1) + ' 条副词条属性'"
              :model-value="row.stat" :options="subOptions" @change="subChange(j, $event)" />
            <label :key="row.stat" class="sub-value"
              ><input
                type="number"
                inputmode="decimal"
                min="0"
                max="100000"
                step="any"
                :aria-label="subNames[row.stat] + '数值'"
                placeholder="数值"
                :value="row.value > 0 ? fieldNumber(row) : ''"
                @input="typeSub(row, j, $event.target)"
                @keydown.enter.prevent="$event.target.blur()"
              /><span v-if="artifactLabels[row.stat].includes('%')">%</span></label
            >
          </div>
          <p v-if="notice" class="warning" role="status">{{ notice }}</p>
          <p v-if="fault" class="warning" role="alert">{{ fault }}</p>
        </div>
        <div v-if="setLoss" class="set-warning" role="status">
          <span>{{ setLoss }}</span>
          <button v-if="pendingRemove" type="button" @click="pendingRemove = false">取消</button>
        </div>
        <footer class="relic-actions">
          <button v-if="equipped(wearing[part])" class="unwear" @click="removePiece">{{ pendingRemove ? "确认卸下" : "卸下" }}</button>
          <button class="relic-confirm" @click="finishPiece()">确认更换</button>
        </footer>
      </template>
      <template v-else>
        <div class="relic-tools">
          <template v-if="isBundle">
            <div class="bundle-mode" role="group" aria-label="套装搭配">
              <button :aria-pressed="!modePair" @click="choosePair(false)">四件套</button>
              <button :aria-pressed="modePair" @click="choosePair(true)">2 + 2</button>
            </div>
            <label class="keep-row">
              <span>保留散件</span>
              <AppSelect compact fit-options search-mode="off" label="保留散件部位" v-model="keep"
                :options="wearing.map((p, value) => ({
                  value, label: slots[value] + ' · ' + (equipped(p) ? setById.get(p.set).name : '未装备'),
                }))" />
            </label>
          </template>
          <label v-if="!isBundle" class="relic-search">
            <svg viewBox="0 0 24 24">
              <circle cx="10" cy="10" r="6.5" />
              <path d="m15 15 5 5" />
            </svg>
            <input
              type="search"
              v-model="q"
              aria-label="搜索套装或部件"
              placeholder="搜索套装或部件名称"
              @input="listBox.scrollTop = 0"
            />
            <button v-if="q" aria-label="清空搜索" @click="resetList()">
              <svg viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18" /></svg>
            </button>
          </label>
        </div>
        <div class="bow-scroll relic-list" ref="listBox">
          <div class="relic-grid">
            <button
              v-for="item of optionsList"
              :key="item.id"
              class="set-choice"
              :data-set="item.id"
              :disabled="isBundle && modePair && pair.length === 2 && !pair.includes(item.id)"
              :aria-label="isBundle ? item.name : relicEntries[item.id].names[part] + '，' + item.name"
              :aria-pressed="isBundle ? combo.includes(item.id) : piece.set === item.id"
              @click="listChoose(item.id)"
            >
              <RelicIcon :id="item.id" :slot="isBundle ? 0 : part" />
              <span class="choice-label"
                ><b>{{ isBundle ? item.name : relicEntries[item.id].names[part] }}</b
                ><small v-if="!isBundle">{{ item.name }}</small></span
              >
              <span
                v-if="isBundle ? combo.includes(item.id) : piece.set === item.id"
                class="chosen"
                aria-hidden="true"
                ><svg viewBox="0 0 24 24"><path d="m5 12 4.5 4.5L19 7" /></svg
              ></span>
            </button>
          </div>
          <p v-if="!optionsList.length" role="status" class="no-buffs">
            没有匹配的{{ isBundle ? '套装' : slots[part] }}
          </p>
        </div>
        <footer v-if="isBundle" class="relic-actions">
          <div aria-live="polite" class="bundle-status">
            <div v-if="modePair" class="selected-pair">
              <span v-if="!pair.length">请选择两套圣遗物</span>
              <button
                type="button"
                v-for="id in pair"
                :key="id"
                :aria-label="'取消选择' + setById.get(id).name"
                @click="listChoose(id)"
              >
                {{ shortSet(id)
                }}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M6 18 18 6" /></svg>
              </button>
              <small v-if="pair.length === 1">再选一套</small>
            </div>
            <b v-else>{{ fullSet ? setById.get(fullSet).name + ' 4 件' : '请选择四件套' }}</b>
            <small>{{
              plan?.some((p, i) => p.rarity !== wearing[i].rarity && i !== keep)
                ? '星级不兼容的部位按新套装满级计算'
                : '保留原有主副词条'
            }}</small>
          </div>
          <button class="relic-confirm" :disabled="!plan" @click="finishBundle">确认更换</button>
        </footer>
      </template>
    </section>
  </DamageDialog>
</template>

<style scoped>
:is(.setting,.condition-benefits) small.current-benefit {
  display: block;
  color: var(--y-link);
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}
</style>
