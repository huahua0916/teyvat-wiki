import { allowedRanks, changePieceGrade, subNames, alignSubRows, applyBundle } from './artifact-edit.js';
import { hasActiveFirstChoice, loadoutArtifactSets, loadoutLayers, loadoutWeaponStats, newLoadout, pruneLoadoutConditions } from '../loadout.ts';
import { scalingNumbers } from '../../utils/scaling-numbers.ts';
import { damageTalents, partyRequirementsFor } from './talent-groups.js';
import { auras, migrateBowConditions, enemyLevels, enemyResistanceFields, restoreEnemy, weaponById as bowById, setById, activeArtifactSets, partyElementTypes, elementSlots, equipmentParty, fullBuffDamage, buffValues, sharedBuffControls, comparisonBuffControls } from './combat.js';
import { weaponPartyFor } from './damage-weapon.js';
import { mainRank, rankCap, pieceLevel, fieldNumber, displayAffix, manualRow, prepareBuild, fillMaxMain } from './precision.js';
import { passiveBreakdown, artifactPassiveTables } from './passive-tables.js';
import { createApp, h, ref } from 'vue';
import ArchiveSelect from '../../components/AppSelect.vue';
import panelData from '../data.json' with { type: 'json' };
import { equipmentEffects, gearValue } from '../gear.ts';
import { talentTableMax, characterBase, calculate, defaultEnemy, emptyArtifacts, sets, slots, statLabels, mainStats, subStats, ascensionRanges, validateBuild, validateEnemy, isStoredBuild } from '../engine.ts';
import { equipped, relicEntries, shortStats } from './artifact-display.js';
import { panelChanges } from './panel-changes.js';
import { reportIcon, damageTable } from './report-view.js';
import { loadoutArtifactSummary } from './loadout-store.js';
import { loadoutMoonSign, partyPresets, soloParty } from '../equipment-party.ts';
import { elementKeys, weaponConditionsFor } from '../weapon-passive.ts';
const elementBonuses = Object.fromEntries(sets.flatMap(set => {
  const match = set.two.match(/获得([0-9.]+)%([火水雷冰风岩草])元素伤害加成/);
  return match ? [[set.id, {
    key: elementKeys[match[2]],
    value: Number(match[1]) / 100
  }]] : [];
}));
const storageKey = 'teyvat.calculator.ganyu.v1';
export function mountGanyuCalculator(root, imageUrl, { profile, initial, readOnly = false, managed = false, startOnDamage = false, onDraftChange }) {
  const { character, damage, weapons } = profile;
  const report = damage && readOnly;
  const weaponById = damage ? bowById : profile.weaponById;
  const portrait = imageUrl(character.image);
  const body = root.querySelector('.df-body');
  const events = new AbortController();
  const listen = (type, handler, capture = false) => root.addEventListener(type, handler, {
    capture,
    signal: events.signal
  });
  let picking = false,
    searchTerm = '';
  const s = {
    a: newLoadout(profile),
    b: null,
    draft: null,
    enemy: defaultEnemy(),
    view: 'build',
    origin: 'build',
    returnTo: 'result',
    part: 0,
    piece: null,
    collapsedTalents: {},
    metric: 'expected',
    teamOpen: false,
    teamEnabled: false,
    partyElements: elementSlots(),
    partyTraits: {},
    enemyOpen: false
  };
  const clone = x => structuredClone(x);
  const format = new Intl.NumberFormat('zh-CN', {
    maximumFractionDigits: 1
  });
  const fmt = x => format.format(x);
  const stars = Array.from({
    length: 7
  }, (_, i) => i);
  const indexes = n => Array.from({
    length: n
  }, (_, i) => i + 1);
  const metrics = {
    expected: '期望',
    crit: '暴击'
  };
  const esc = x => String(x).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
  const count = b => b.artifacts.filter(equipped).length;
  const current = () => s.view === 'variant' || s.view === 'piece' && s.origin === 'variant' ? s.draft : s.a;
  function syncCharacter(b) {
    return {
      ...b,
      level: s.a.level,
      ascension: s.a.ascension,
      constellation: s.a.constellation,
      talents: {
        ...s.a.talents
      }
    };
  }
  function button(label, act, css = 'df-link', extra = '') {
    return '<button type="button" class="' + css + '" data-act="' + act + '" ' + extra + '>' + label + '</button>';
  }
  function choice(val, text, selected) {
    return '<option value="' + esc(val) + '"' + (String(val) === String(selected) ? ' selected' : '') + '>' + esc(text) + '</option>';
  }
  function select(key, title, opts) {
    return '<select class="df-pick" data-key="' + key + '" aria-label="' + title + '">' + opts + '</select>';
  }
  const options = (values, selected, label = String) => values.map(x => choice(x, label(x), selected)).join('');
  function number(key, label, v, min, max, step = 'any') {
    return '<input type="number" inputmode="' + (step === '1' ? 'numeric' : 'decimal') + '" data-key="' + key + '" aria-label="' + label + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + esc(v) + '">';
  }
  function levelSelect(key, title, asc, level, maxAsc, format = (level, asc) => level + ' 级 · ' + asc + ' 阶') {
    const value = asc + '/' + level;
    return select(key, title, ascensionRanges.slice(0, maxAsc + 1).map(([lo, hi], i) => '<optgroup label="' + i + ' 阶突破">' + Array.from({
      length: hi - lo + 1
    }, (_, j) => choice(i + '/' + (lo + j), format(lo + j, i), value)).join('') + '</optgroup>').join(''));
  }
  function heading(label, right = '', primary = false) {
    return '<div class="df-head"><h3' + (primary ? ' class="df-title"' : '') + '>' + label + '</h3>' + right + '</div>';
  }
  function bowPicture(id) {
    return '<img loading="lazy" alt="" src="' + esc(imageUrl(weaponById.get(id).image)) + '">';
  }
  function weaponResults() {
    if (picking === 'bundle') return bundleOptions();
    const equippedId = pendingGear?.build.weaponId ?? current().weaponId;
    const query = searchTerm.trim().toLowerCase();
    const matches = weapons.filter(w => w.name.toLowerCase().includes(query)).sort((a, b) => Number(b.id === equippedId) - Number(a.id === equippedId) || b.rarity - a.rarity || a.id - b.id);
    if (!matches.length) return '<p role="status" class="df-note">没有匹配的' + esc(character.weaponType) + '，试试名称中的一个字。</p>';
    return matches.map(w => {
      const active = w.id === equippedId,
        name = esc(w.name);
      const picture = '<span class="gm-bow-picture" data-archive-rarity="' + w.rarity + '">' + bowPicture(w.id) + '</span>';
      const text = '<span class="gm-bow-name">' + name + '</span>';
      return button(picture + text, 'equip-' + w.id, 'n-option', 'aria-label="' + name + (active ? '，已装备' : '') + '" aria-pressed="' + active + '"');
    }).join('');
  }
  const slotGlyph = ['花', '羽', '沙', '杯', '冠'];
  const talents = [['normal', '普攻'], ['skill', '战技'], ['burst', '爆发']];
  function person(detail, act = '', txt = '编辑') {
    return '<div class="fw-person"><img src="' + esc(portrait) + '" alt=""><div><h3>' + esc(character.name) + '</h3><small>' + detail + '</small></div>' +
      (act ? button(txt, act, 'fw-mode-btn') : '') + '</div>';
  }
  function artIcon(p, i) {
    return equipped(p) ? pieceImage(p.set, i) : '＋';
  }
  const affixValue = displayAffix;
  function shortSet(p) {
    return setById.get(p.set)?.name || '';
  }
  const passiveExpanded = new Map();
  function gearDetails(key, titles, label, content) {
    const names = titles.map(title => '<span>' + esc(title) + '</span>').join('');
    const total = titles.length > 1 ? '<span class="pf-set-count">已激活 ' + titles.length + ' 套</span>' : '';
    return '<details class="pf-gear-details" data-passive-key="' + key + '"' + (passiveExpanded.get(key) ? ' open' : '') + '>' +
      '<summary>' + total + '<span class="pf-gear-titles">' + names + '</span>' +
      '<span class="pf-stat-toggle">' + label + '<i aria-hidden="true"></i></span></summary>' +
      content + '</details>';
  }
  function weaponDetails(b) {
    const weapon = weaponById.get(b.weaponId);
    if (!weapon.passiveName) return '';
    const text = scalingNumbers(weapon.refinements[b.refinement - 1], weapon.refinements)
      .map(part => part.scales ? '<mark class="scaling-number refinement" title="随武器精炼变化">' + esc(part.text) + '</mark>' : esc(part.text)).join('');
    return gearDetails('weapon', [weapon.passiveName], '被动详情', '<p class="wp-description">' + text + '</p>');
  }
  function setLabel({ set, effects }) {
    return set.name + ' ' + effects.at(-1).pieces + '件';
  }
  function setSummary(b) {
    return activeArtifactSets(b).map(setLabel).join(' · ') || '已装 ' + count(b) + ' / 5';
  }
  function setEffectRows(effects) {
    return effects.map(({ pieces, description }) => '<div class="ap-threshold" data-set-threshold="' + pieces +
      '"><strong>' + pieces + ' 件套</strong><p class="wp-description">' + esc(description) + '</p></div>').join('');
  }
  function artifactDetails(b) {
    const groups = activeArtifactSets(b).sort((a, b) => b.count - a.count);
    if (!groups.length) return '';
    const content = groups.map(({ set, effects }) =>
      (groups.length > 1 ? '<h4>' + esc(set.name) + '</h4>' : '') + setEffectRows(effects)).join('');
    return gearDetails('artifacts', groups.map(setLabel), '套装效果', content);
  }
  function relics(b) {
    const items = b.artifacts.map((piece, index) => {
      const slot = slots[index],
        filled = equipped(piece),
        descId = 'pf-slot-info-' + index;
      const icon = '<span class="fw-art" data-archive-rarity="' + mainRank(piece) + '">' + artIcon(piece, index) + '</span>';
      const main = filled ? '<span>' + shortStats[piece.main.stat] + '</span><b>' + affixValue(piece.main) + '</b>' : '待装配';
      const substats = filled ? piece.subs.filter(sub => sub.value > 0) : [];
      const lines = substats.map(sub => '<span class="pf-relic-affix' + (report && ['cr','cd'].includes(sub.stat) ? ' du-crit' : '') + '"><span>' + shortStats[sub.stat] + '</span><b>' + affixValue(sub) + '</b></span>').join('');
      const details = filled ? '<span class="pf-relic-subs">' + (lines || '<span class="pf-no-subs">未填副词条</span>') + '</span>' : '';
      const description = filled ? '主词条 ' + statLabels[piece.main.stat].replace(' %', '') + ' ' + affixValue(piece.main) + '。副词条 ' + (substats.map(sub => subNames[sub.stat] + ' ' + affixValue(sub)).join('、') || '未填写') : '待装配';
      const card = icon + '<span class="pf-relic-slot">' + slot + '</span><span class="pf-relic-main">' + main + '</span>' + details + '<span id="' + descId + '" class="pf-slot-a11y">' + description + '</span>';
      if (readOnly) return '<div class="fw-item pf-relic-tile" role="group" aria-label="' + esc(relicEntries[piece.set]?.names[index] || slot) + '">' + card + '</div>';
      return button(card, 'slot-' + index, 'fw-item pf-relic-tile', 'aria-label="更换' + slot + '" aria-describedby="' + descId + '"');
    }).join('');
    const hint = readOnly ? '' : damage ? '<span class="pf-relic-hint">点击部位更换</span>' :
      button('整套更换 ›', 'pick-bundle', 'lp-link');
    return (report ? heading(reportIcon('flower') + '圣遗物', '<small>已装备 ' + count(b) + ' / 5</small>') :
      heading('圣遗物 <small>已装 ' + count(b) + ' / 5</small>', hint)) +
      '<div class="pf-relic-scroll"><div class="fw-items pf-relic-grid">' + items + '</div></div>' + artifactDetails(b);
  }
  function weaponStats(b) {
    const { attack, secondary } = loadoutWeaponStats(b);
    const field = (label, value) => '<span><span>' + label + '</span> <b>' + value + '</b></span>';
    let fields = field('基础攻击力', panelInteger.format(attack));
    if (secondary) {
      const { stat, value } = secondary;
      const label = { er: '元素充能效率', physical: '物理伤害加成' }[stat] || statLabels[stat].replace(' %', '');
      fields += field(label, (statLabels[stat].includes('%') ? panelPercent : panelInteger).format(value));
    }
    return '<span id="pf-weapon-stats" class="pf-weapon-stats">' + fields + '</span>';
  }
  function bow(b) {
    const weapon = weaponById.get(b.weaponId);
    const name = esc(weapon.name);
    const identity = bowPicture(b.weaponId) + '<span class="loadout-weapon-name">' + name + '</span>';
    const rarity = 'data-archive-rarity="' + weapon.rarity + '"';
    if (readOnly) return '<div class="loadout-weapon-row" ' + rarity + '>' + identity +
      '<small>' + (report ? '<b>Lv.' + b.weaponLevel + '</b> · 精炼 <b>' + b.refinement + '</b> 阶' :
        b.weaponLevel + ' 级 · 精 ' + b.refinement) + '</small>' + weaponStats(b) + '</div>';
    const link = '<span class="loadout-weapon-change" aria-hidden="true">更换<i></i></span>';
    return button(identity + link + weaponStats(b), 'pick-weapon', 'fw-name loadout-weapon-row',
      'aria-label="更换武器，当前' + name + '" aria-describedby="pf-weapon-stats" ' + rarity);
  }
  const action = (label, act) => '<div class="df-actions">' + button(label, act, 'df-primary') + '</div>';
  const errLine = '<p class="df-error" data-errors role="alert" hidden></p>';
  function nav(at) {
    if (!damage) return '';
    if (report) {
      const b = s.a;
      const panel = at === 'build';
      const levels = '<b>Lv.' + b.level + '</b>' + (panel ? ' · <b>' + b.ascension + '</b> 阶' : '') + ' · <b>' + b.constellation + '</b> 命';
      const info = panel ? talents.map(([key, label]) => '<span>' + label + ' <b>' + b.talents[key] + '</b></span>').join('') :
        esc(weaponById.get(b.weaponId).name + ' · ' + loadoutArtifactSummary(b));
      const header = '<section class="qc-person"><img class="y-portrait" src="' + esc(portrait) + '" alt=""><div>' +
        '<div class="qc-name"><h2>' + esc(character.name) + '</h2><span class="qc-level">' + levels + '</span></div>' +
        '<p class="' + (panel ? 'qc-talents' : 'qc-kit') + '">' + info + '</p></div></section>';
      return header + '<nav class="fw-nav" aria-label="计算器页面">' +
        button(reportIcon('build') + '面板', 'open-build', '', 'aria-current="' + (panel ? 'page' : 'false') + '"') +
        button(reportIcon('sword') + '伤害', 'result', '', 'aria-current="' + (panel ? 'false' : 'page') + '"') + '</nav>';
    }
    return '<nav class="fw-nav" aria-label="计算器页面">' + [['build', '配装', 'open-build'], ['result', '伤害', 'result']].map(([id, title, act]) => button(title, act, '', 'aria-current="' + (at === id ? 'page' : 'false') + '"')).join('') + '</nav>';
  }
  const panelInteger = new Intl.NumberFormat('zh-CN', {
    maximumFractionDigits: 0
  });
  const panelPercent = new Intl.NumberFormat('zh-CN', {
    style: 'percent',
    minimumFractionDigits: 1,
    maximumFractionDigits: 1
  });
  const elementStat = elementKeys[character.element];
  const summaryStats = [['hp', '生命值上限'], ['atk', '攻击力'], ['def', '防御力'], ['em', '元素精通'], ['cr', '暴击率'], ['cd', '暴击伤害'], ['er', '充能效率'], [elementStat, character.element + '伤加成']];
  const elementLabels = {
    pyro: '火元素',
    hydro: '水元素',
    electro: '雷元素',
    anemo: '风元素',
    geo: '岩元素',
    dendro: '草元素',
    physical: '物理'
  };
  function panelDetails(b, p, activeSets) {
    const r = b.refinement;
    const allElements = b.weaponId === 15511 ? 0.12 * (1 + 0.25 * (r - 1)) : b.weaponId === 15427 ? gearValue(b, 'rangeGauge', b.conditions.current) * (0.07 + 0.015 * (r - 1)) : 0;
    const elements = {};
    for (const key of Object.keys(elementLabels)) elements[key] = allElements;
    let healing = equipmentEffects(b, s.enemy, b.conditions.current).stats.healing || 0;
    for (const artifact of b.artifacts) {
      const {
        stat,
        value
      } = artifact.main;
      if (Object.hasOwn(elements, stat)) elements[stat] += value / 100;
      if (stat === 'healing') healing += value / 100;
    }
    for (const set of activeSets) {
      const rule = elementBonuses[set.id];
      if (rule) elements[rule.key] += rule.value;
    }
    elements.physical = p.physical;
    const bonuses = Object.entries(elementLabels).map(([key, label]) => panelStat(key + '-detail', label, panelPercent.format(elements[key]))).join('');
    return '<h4>其他伤害加成</h4><dl class="pf-stat-list">' + bonuses + '</dl>' + '<dl class="pf-stat-heal">' + panelStat('healing', '治疗加成', panelPercent.format(healing)) + '</dl>';
  }
  function panelStat(key, label, value) {
    return '<div class="pf-stat"><dt>' + label + '</dt><dd data-panel-stat="' + key + '">' + value + '</dd></div>';
  }
  function bonusStat(key, label, value) {
    if (!value || panelPercent.format(Math.abs(value)) === panelPercent.format(0)) return '';
    return panelStat(key, label, panelPercent.format(value));
  }
  function passiveField(control, prefix = 'passive-') {
    const { key, label, max, unit, value, choices } = control;
    const name = prefix + key;
    const binary = max === 1 && !choices;
    const caption = '<span class="bf-caption">' + esc(label) + '</span>';
    const display = n => choices?.[n] ?? n + (unit ? ' ' + unit : '');
    if (readOnly) {
      const selected = binary ? (value ? '已开启' : '未开启') : display(value);
      return '<div class="bf-row">' + caption + '<span>' + esc(selected) + '</span></div>';
    }
    if (binary) {
      return '<label class="bf-row">' + caption + '<input type="checkbox" class="bf-toggle" data-key="' + name +
        '" aria-label="' + esc(label) + '"' + (value ? ' checked' : '') + '></label>';
    }
    if (choices || max <= 14) {
      return '<label class="bf-row">' + caption + select(name, esc(label),
        options(Array.from({ length: max + 1 }, (_, i) => i), value, display)) + '</label>';
    }
    const field = number(name, esc(label), value, 0, max, '1') + (unit || '');
    return '<div class="bf-row">' + caption + '<span class="lp-field">' + field + '</span></div>';
  }
  function effectRow({ name, bonuses, other }) {
    const values = { ...bonuses };
    const elements = Object.values(elementKeys);
    const common = Math.min(...elements.map(key => values[key] || 0));
    const signed = n => (n > 0 ? '+' : '') + Number(n.toFixed(2));
    const applied = [];
    if (common > 0) {
      applied.push('所有元素伤害 +' + Number((common * 100).toFixed(2)) + '%');
      for (const key of elements) values[key] -= common;
    }
    for (const [key, amount] of Object.entries(values)) {
      if (Math.abs(amount) < 1e-8) continue;
      const label = statLabels[key].replace(' %', '');
      const bonus = statLabels[key].includes('%') ? signed(amount * 100) + '%' : signed(Math.round(amount));
      applied.push(label + ' ' + bonus);
    }
    for (const [label, amount] of Object.entries(other)) {
      if (amount) applied.push(label + ' ' + signed(amount) + '%');
    }
    return '<p><span>' + esc(name) + '</span><b>' + applied.map(esc).join(' · ') + '</b></p>';
  }
  const specialNumber = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2, signDisplay: 'exceptZero' });
  function specialDetails(rows) {
    if (!rows.length) return '';
    const list = rows.map(({ label, value, unit, sources }) => {
      const formatValue = n => specialNumber.format(n) + unit;
      const breakdown = sources.map(source => '<span>' + esc(source.name) +
        (sources.length > 1 ? ' ' + formatValue(source.value) : '') + '</span>').join('');
      return '<div><dt>' + esc(label) + '</dt>' +
        '<dd data-special-bonus="' + esc(label) + '">' + formatValue(value) + '</dd>' +
        '<dd class="lp-sources">' + breakdown + '</dd></div>';
    }).join('');
    return '<section class="lp-special" aria-label="特殊伤害加成"><h4>特殊加成合计</h4><dl>' + list + '</dl></section>';
  }
  function partyCheckbox(key, label) {
    const checked = s.partyTraits?.[key] === 1;
    const field = readOnly ? (checked ? '是' : '否') :
      '<input type="checkbox" class="bf-toggle" data-key="party-' + key + '"' + (checked ? ' checked' : '') + '>';
    return '<label class="bf-row"><span>' + label + '</span>' + field + '</label>';
  }
  function accountFields({ passive, visited, specialNeeds }, b) {
    let fields = passive.controls.map(control => passiveField(control)).join('');
    if (visited.length) {
      const unlocked = s.partyTraits?.travelerUnlocked === 1;
      fields += partyCheckbox('travelerUnlocked', '已完成「空月之歌」第八幕');
      if (unlocked || (b.weaponId === 11521 && b.refinement >= 2)) {
        const picks = partyElementTypes.map(el => '<label><input type="checkbox" data-key="party-visited' + el + '"' +
          (visited.includes(el) ? ' checked' : '') + (el === character.element ? ' disabled' : '') + '>' + el + '</label>');
        fields += '<p class="bf-equipment-note">旅行者曾共鸣的元素（含当前元素）</p><div class="lp-visited">' +
          (readOnly ? visited.join(' · ') : picks.join('')) + '</div>';
      }
    }
    if (specialNeeds.witch) fields += partyCheckbox('witch', '已完成「魔女的课业」');
    return fields;
  }
  const otherStats = Object.entries({ ...elementLabels, cryo: '冰元素', healing: '治疗' })
    .filter(([key]) => key !== elementStat).map(([key, label]) => [key, label + '加成']);
  const comparedStats = [...summaryStats, ...otherStats];
  const presets = partyPresets(character.element);

  function liveChanges(before, after, title) {
    const rows = panelChanges(before, after, comparedStats);
    if (!rows.length) return '';
    return '<div class="lp-changes" aria-live="polite"><strong>' + esc(title) + '</strong>' +
      rows.map(row => '<div><span>' + esc(row.label) + '</span><span>' + row.before + '</span><span>→</span><b>' +
        row.after + '</b><b class="' + row.tone + '">' + row.change + '</b></div>').join('') + '</div>';
  }
  function weaponChange(before, after) {
    function changed(from, to) {
      const entries = [...new Set([...Object.keys(from), ...Object.keys(to)])];
      return Object.fromEntries(entries.map(key => [key, (to[key] ?? 0) - (from[key] ?? 0)])
        .filter(([, value]) => Math.abs(value) > 1e-8));
    }
    const bonuses = changed(before.bonuses, after.bonuses);
    const other = { ...changed(before.other, after.other), ...changed(before.special, after.special) };
    if (!Object.keys(bonuses).length && !Object.keys(other).length) return '';
    return '<div class="lp-effects">' + effectRow({ name: after.name, bonuses, other }) + '</div>';
  }
  function loadoutConditions({ team, current, combat }, b) {
    const { passive, conditions } = current;
    const triggers = passive.triggers;
    if (!triggers.length && !conditions.length) return '';
    const active = b.weaponTriggers?.enabled;
    const master = hasActiveFirstChoice(triggers);
    let controls = '';
    let total = 0;
    if (triggers.length) {
      controls += '<h4>' + esc(weaponById.get(b.weaponId).name) + '</h4>';
      if (master) controls += passiveField({ key: 'enabled', label: '计入武器条件被动', max: 1, value: Number(active) }, 'enable-');
      if (!master || active) {
        controls += triggers.map(control => passiveField({ ...control, value: active ? control.value : 0 }, 'trigger-')).join('');
      }
      if (active) total += Math.max(1, triggers.filter(t => t.value).length);
      if (active) controls += weaponChange(team.passive, passive);
      if (!passive.needs.elements && !passive.needs.energy) {
        controls += passive.notes.map(note => '<p class="bf-equipment-note">' + esc(note) + '</p>').join('');
      }
    }
    for (const control of conditions) {
      if (!control.linked) {
        controls += '<h4>' + esc(control.name) + '</h4>' + passiveField(control, 'sim-');
        if (control.value) total++;
      }
      const hint = [
        ...Object.entries(control.bonuses ?? {}).filter(([, n]) => n).map(([key, value]) =>
          statLabels[key].replace(' %', '') + ' +' + fmt(value * 100) + '%'),
        ...Object.entries({ ...control.special, ...control.other }).filter(([, n]) => n)
          .map(([label, value]) => label + ' +' + fmt(value) + '%')
      ];
      if (hint.length) controls += '<p class="lp-hint">' + (control.linked ? '同时触发' + esc(control.name) + ' · ' : '') + esc(hint.join(' · ')) + '</p>';
    }
    const label = triggers.length ? weaponById.get(b.weaponId).name : conditions[0].name;
    const status = combat ? '已启用 ' + total + ' 项' : label + ' · 未启用';
    const reset = combat && !readOnly ? button('关闭全部实战条件', 'reset-battle', 'lp-reset') : '';
    return '<details class="pf-settings lp-settings lp-conditions" data-passive-key="battle"' +
      (passiveExpanded.get('battle') ? ' open' : '') + '><summary><strong>实战条件</strong><span>' + esc(status) +
      '</span></summary>' + controls + liveChanges(team, current, '实战条件带来的变化') + reset + '</details>';
  }
  function loadoutTeam({ solo, team, current, enabled }) {
    const { party, effects, needsFontaine } = team;
    const { passive } = current;
    const selected = presets.find(p => p.elements.join() === s.partyElements.join());
    const names = party.resonance.effects.map(effect => effect.name);
    const status = enabled ? selected?.name || names.join(' · ') || '已选 ' + party.count + ' 人' :
      (selected ? selected.name + '预设 · ' : '') + '未启用';
    const needs = {
      ...passive.needs, elements: true, fontaine: needsFontaine && party.count > 0,
      moon: passive.needs.moon || current.specialNeeds.moon, witchAlly: current.specialNeeds.witchAlly,
    };
    const notes = [];
    if (!enabled) notes.push(readOnly ? '未计入队伍加成' : '选择预设或队友元素即可启用');
    else {
      if (party.count < 3) notes.push('选满三位队友后可激活元素共鸣');
      for (const { name, note } of party.resonance.effects) if (note) notes.push(name + ' · ' + note);
      if (passive.needs.elements || passive.needs.energy) notes.push(...passive.notes);
    }
    const rows = [...effects, ...team.additional].filter(effect => effect.team && effect.name !== team.passive.name).map(effectRow);
    const weapon = enabled ? weaponChange(solo.passive, team.passive) : '';
    const choices = readOnly ? '' : '<div class="lp-presets">' + presets.map((preset, i) =>
      button(preset.name, 'preset-' + i, '', 'aria-pressed="' + (enabled && preset === selected) + '"')).join('') + '</div>';
    const toggle = readOnly ? '' : '<input class="bf-toggle" type="checkbox" aria-label="计入队伍加成" data-key="team-enabled"' +
      (enabled ? ' checked' : '') + '>';
    return '<details class="pf-settings lp-settings lp-team"' + (s.teamOpen ? ' open' : '') + '>' +
      '<summary><strong>队伍配置</strong><span>' + esc(status) + '</span>' + toggle + '</summary>' +
      choices + partyFields(needs) + '<div class="lp-effects">' + rows.join('') +
      notes.map(n => '<small>' + esc(n) + '</small>').join('') + '</div>' +
      weapon + liveChanges(solo, team, '队伍带来的变化') + '</details>';
  }
  function loadoutSummary(b, layers) {
    const { solo, current, enabled, combat } = layers;
    const { base, panel, special, other } = current;
    const mode = enabled ? (combat ? '组队实战' : '组队') : combat ? '实战模拟' : '单人';
    const permanent = [...solo.effects, ...solo.additional].map(effect => effect.name === solo.passive.name ?
      { ...effect, name: weaponById.get(b.weaponId).name } : effect);
    const rows = permanent.length ? '<section><h4>单人常驻效果</h4><div class="lp-effects">' +
      permanent.map(effectRow).join('') + '</div></section>' : '';
    const bonuses = otherStats.map(([key, label]) => bonusStat(key + '-detail', label, panel[key])).join('') +
      Object.entries(other).map(([label, n]) => bonusStat(label, esc(label), n / 100)).join('');
    const attributes = bonuses ? '<section><h4>属性加成</h4><dl class="pf-stat-list">' + bonuses + '</dl></section>' : '';
    const details = specialDetails(special) + rows + attributes;
    const footer = details ? '<div class="lp-footer"><span>' + (special.length ? '特殊加成 ' + special.length + ' 项' :
      permanent.length ? '常驻效果' : '属性加成') + '</span>' + panelToggle() + '</div>' + panelExpansion(details) : '';
    const accounts = accountFields(current, b);
    const account = accounts ? '<details class="pf-settings lp-settings" data-passive-key="account"' +
      (passiveExpanded.get('account') ? ' open' : '') + '><summary><strong>账号条件</strong></summary>' + accounts + '</details>' : '';
    return '<section class="pf-settings pf-panel" aria-label="角色总面板">' +
      heading('角色总面板 <span class="lp-mode">' + mode + '</span>') + normalTable(panel, base) +
      footer + precisionNote(b) + '</section>' + account + loadoutTeam(layers) + loadoutConditions(layers, b);
  }
  function characterPanel(b) {
    if (!damage) return loadoutSummary(b, loadoutLayers(profile, b, s));
    const result = calculate({ ...b, equipmentParty: equipmentParty(s) }, s.enemy, undefined, { weaponParty: weaponPartyFor(b) });
    const p = result.panel;
    if (!p) return '<section class="pf-settings pf-panel" aria-label="角色总面板">' + heading('角色总面板') + '<p class="df-note">' + esc(result.errors[0]) + '</p></section>';
    const stats = characterBase(b);
    const base = {
      hp: stats.hp, atk: p.baseAtk, def: stats.defense, em: 0,
      cr: 0.05, cd: stats.specialized, er: 1, cryo: stats.cryo || 0
    };
    return panelSummary(b, p, base, panelDetails(b, p, result.sets));
  }
  function normalTable(p, base) {
    const lines = summaryStats.map(([key, label], i) => {
      const percent = i >= 4,
        format = percent ? panelPercent : panelInteger;
      const total = format.format(p[key]),
        unit = percent ? 1000 : 1;
      const initial = Math.round(base[key] * unit),
        delta = Math.round(p[key] * unit) - initial;
      if (damage && !report && (initial === 0 || delta === 0)) return panelStat(key, label, total);
      const sign = delta < 0 ? '−' : '+';
      const foundation = format.format(initial / unit),
        bonus = format.format(Math.abs(delta) / unit);
      return '<div class="pf-stat"><dt>' + label + '</dt><dd class="pf-math">' + '<span class="pf-initial" data-panel-base="' + key + '">' + foundation + '</span><span class="pf-sign">' + sign + '</span>' + '<span class="pf-add" data-panel-bonus="' + key + '">' + bonus + '</span><span class="pf-sign">=</span>' + '<span data-panel-stat="' + key + '">' + total + '</span></dd></div>';
    }).join('');
    const legend = '<div class="pf-math pf-stat-legend" aria-hidden="true"><span>基础</span><i></i><span>加成</span><i></i><span>总值</span></div>';
    return legend + '<dl id="pf-stat-summary" class="pf-stat-list">' + lines + '</dl>';
  }
  function panelToggle() {
    return button('<span data-panel-toggle-label>' + (s.panelOpen ? '收起详情' : '属性详情') + '</span><i aria-hidden="true"></i>', 'toggle-panel', 'pf-stat-toggle', 'aria-expanded="' + Boolean(s.panelOpen) + '" aria-controls="pf-stat-details"');
  }
  function panelExpansion(details) {
    return '<div id="pf-stat-details" class="pf-stat-details"' + (s.panelOpen ? '' : ' hidden') + '>' + details + '</div>';
  }
  function panelSummary(b, p, base, details) {
    return '<section class="pf-settings pf-panel" aria-label="角色总面板">' + heading((report ? reportIcon('bars') : '') + '角色总面板', panelToggle()) +
      normalTable(p, base) + panelExpansion(details) + precisionNote(b) + '</section>';
  }
  function gears(b) {
    const empty = '<span aria-hidden="true">＋</span><strong>未装备武器</strong>';
    const weapon = b.weaponId ? bow(b) + (readOnly ? '' : gearFields(b)) + weaponDetails(b)
      : readOnly ? '<div class="empty-weapon">未装备武器</div>'
      : button(empty + '<span>选择武器 ›</span>', 'pick-weapon', 'empty-weapon', 'aria-label="选择武器"');
    return '<section class="pf-settings pf-equipped" aria-label="武器">' + weapon +
      '</section><section class="pf-settings pf-relics" aria-label="圣遗物">' + relics(b) + '</section>' + characterPanel(b);
  }
  function roleSection(b) {
    const identity = readOnly
      ? person(b.level + ' 级 · 突破 ' + b.ascension + ' 阶 · ' + b.constellation + ' 命')
      : person(esc(character.element + '元素 · ' + character.weaponType));
    const fields = readOnly
      ? '<p class="s-read-talents">' + talents.map(([key, label]) => label + ' ' + b.talents[key]).join(' · ') + '</p>'
      : roleFields(b);
    return '<section class="pf-settings pf-role" aria-label="角色">' + identity + fields + '</section>';
  }
  function tabsHome() {
    if (report) return nav('build') + gears(s.a);
    if (readOnly) return nav('build') + roleSection(s.a) + gears(s.a);
    return nav('build') + roleSection(s.a) + gears(s.a) + errLine + (damage ? action(s.returnTo === 'compare' ? '查看伤害对比' : '查看伤害', 'result') : '');
  }
  function designHome(view = s.view) {
    if (view === 'variant') return heading('编辑对比配装', button('取消', 'cancel-variant'), true) + '<p class="df-note">沿用甘雨的等级、天赋和敌人设置</p>' + gears(s.draft) + errLine + action('查看两套伤害对比', 'accept-variant');
    return tabsHome();
  }
  function extraAction(act) {
    if (act.startsWith('preset-') || act === 'reset-battle') {
      if (readOnly || damage) return true;
      if (act === 'reset-battle') {
        delete s.a.weaponTriggers;
        delete s.a.panelConditions;
      } else {
        s.partyElements = [...presets[Number(act.slice(7))].elements];
        s.teamOpen = s.teamEnabled = true;
        clampPartyTraits();
      }
      draw();
      store();
      body.querySelector('[data-act="' + act + '"]')?.focus({ preventScroll: true });
      return true;
    }
    if (act === 'toggle-panel') {
      s.panelOpen = !s.panelOpen;
      const btn = body.querySelector('[data-act="toggle-panel"]');
      btn.setAttribute('aria-expanded', String(s.panelOpen));
      btn.querySelector('[data-panel-toggle-label]').textContent = s.panelOpen ? '收起详情' : '属性详情';
      body.querySelector('.pf-stat-details').hidden = !s.panelOpen;
      store();
      return true;
    }
    if (act === 'open-build') {
      if (s.view === 'build') return true;
      s.returnTo = s.view === 'compare' ? 'compare' : 'result';
      s.view = 'build';
      s.enemyOpen = false;
      draw();
      store();
      return true;
    }
    return act === 'result' && (s.view === 'result' || s.view === 'compare');
  }
  function compactField(caption, control) {
    return '<label class="pf-field select-control talent-level-control"><span class="pf-caption">' + caption + '</span>' + control + '</label>';
  }
  function compactLevel(key, label, b, max) {
    const weapon = key === 'weaponLevel',
      level = b[key],
      asc = weapon ? b.weaponAscension : b.ascension;
    const formatLevel = (level, asc) => 'Lv.' + level + ' · ' + asc + '阶';
    const control = weapon ? levelSelect(key, label, asc, level, max, formatLevel) : select(key, label, panelData.character.states.map(st => choice(st.ascension + '/' + st.level, formatLevel(st.level, st.ascension), asc + '/' + level)).join(''));
    return compactField('等级 / 突破', control, formatLevel(level, asc));
  }
  function shortNumber(label, key, accessible, current, values, unit) {
    const format = n => unit === '级' ? 'Lv.' + n : n + unit;
    return compactField(label, select(key, accessible, options(values, current, format)), format(current));
  }
  function roleFields(b) {
    const basic = compactLevel('level', '角色等级与突破', b, 6) + shortNumber('命之座', 'con', '命之座', b.constellation, stars, '命');
    const talent = talents.map(([key, label]) => shortNumber(label + '<span class="pf-extra">天赋</span>', 'talent-' + key, label + '天赋', b.talents[key], indexes(talentTableMax[key]), '级')).join('');
    return '<div class="pf-basics">' + basic + '</div><fieldset class="pf-talents" aria-label="天赋等级"><div class="pf-three">' + talent + '</div></fieldset>';
  }
  function gearFields(b) {
    const w = weaponById.get(b.weaponId);
    return '<div class="pf-weapon"><div class="pf-basics">' + compactLevel('weaponLevel', '武器等级与突破', b, w.maxAscension) + shortNumber('精炼', 'refine', '精炼等级', b.refinement, indexes(w.maxRefinement), '阶') + '</div></div>';
  }
  function diff(a, b) {
    if (a == null || b == null) return '—';
    if (a === b) return '持平';
    if (a === 0) return '+' + fmt(b);
    const pct = (b - a) / a * 100;
    return (pct > 0 ? '+' : '−') + (Math.abs(pct) < 0.1 ? '&lt;0.1' : Math.abs(pct).toFixed(1)) + '%';
  }
  function enemySummary() {
    return 'Lv.' + s.enemy.level + ' · 冰抗 ' + s.enemy.cryoRes + '% · 物抗 ' + s.enemy.physicalRes + '%';
  }
  function target() {
    const field = (key, label, items) => '<label class="ep-field"><span class="pf-caption">' + label + '</span>' + select('target-' + key, label, items) + '</label>';
    const levels = enemyLevels.map(p => choice(p.level, p.label, s.enemy.level)).join('');
    const resistanceFields = enemyResistanceFields.map(({
      key,
      label,
      options
    }) => field(key, label, options.map(n => choice(n, n + '%', s.enemy[key])).join(''))).join('');
    return '<details class="pf-settings df-target rd-target"' + (s.enemyOpen ? ' open' : '') + '><summary>' + (report ? reportIcon('target') : '') + '<span>敌人属性</span><span>' + enemySummary() + '</span></summary><div class="ep-panel">' + field('level', '敌人等级', levels) + resistanceFields + '</div></details>';
  }
  function chooseEnemyProperty(el) {
    const key = el.dataset.key.slice('target-'.length);
    const value = Number(el.value);
    const options = key === 'level' ? enemyLevels.map(p => p.level) : enemyResistanceFields.find(f => f.key === key)?.options;
    if (!options?.includes(value)) return;
    s.enemy[key] = value;
    s.enemyOpen = true;
    draw();
    store();
  }
  function auraField() {
    const choices = Object.entries(auras).map(([key, label]) => choice(key, key === 'hydro' && s.enemy.freezeImmune ? '水附着' : label, s.enemy.aura)).join('');
    const hint = ['pyro', 'electro'].includes(s.enemy.aura) ? '<small>冰棱按可附着冰元素的一枚计算</small>' : '';
    return '<label class="bf-row"><span class="bf-caption">命中前附着' + hint + '</span>' + select('hit-aura', '命中前附着', choices) + '</label>';
  }
  function editAura(el) {
    if (!Object.hasOwn(auras, el.value)) return;
    s.enemy.aura = el.value;
    s.buffOpen = true;
    draw();
    body.querySelector('[data-ui-key="hit-aura"] button')?.focus({
      preventScroll: true
    });
    store();
  }
  function restoreParty(payload) {
    const party = !damage && payload.teamEnabled === false && payload.inactiveParty ? payload.inactiveParty : payload;
    s.partyElements = elementSlots(party.partyElements);
    s.teamEnabled = !damage && (payload.teamEnabled ?? s.partyElements.some(Boolean));
    const traits = party.partyTraits || {};
    const keys = ['energy', 'moon', 'natlan', 'liyue', 'fontaine', 'witch', 'witchAlly', 'travelerUnlocked', ...partyElementTypes.map(el => 'visited' + el)];
    s.partyTraits = Object.fromEntries(keys.filter(key => Number.isInteger(traits[key])).map(key => [key, traits[key]]));
    if ([12410, 13406].includes(payload.a.weaponId) && traits.liyue === undefined) {
      s.partyTraits.liyue = payload.a.weaponConditions?.liyue || 0;
    }
    clampPartyTraits();
    s.teamOpen = false;
  }
  function clampPartyTraits() {
    const party = equipmentParty(s, character.element);
    s.partyTraits.liyue = party.liyue;
    s.partyTraits.fontaine = party.fontaine;
    s.partyTraits.natlan = party.chain - party.other;
    if (!damage) {
      if (!party.count) delete s.partyTraits.witchAlly;
      if (s.partyTraits.energy) s.partyTraits.energy = Math.min(party.energy, party.count * 100);
      if (s.partyTraits.moon) s.partyTraits.moon = loadoutMoonSign(character.id, party).level;
    }
  }
  function partyFields(needs) {
    const p = equipmentParty(s, character.element);
    const moon = damage ? { min: 0, max: 2, level: p.moon } : loadoutMoonSign(character.id, p);
    if (!damage && readOnly) {
      const selected = [];
      if (needs.elements) selected.push('队友元素 · ' + elementSlots(s.partyElements).map(v => v || '无').join(' / '));
      if (needs.natlan) selected.push('同元素纳塔队友 ' + (p.chain - p.other) + ' 人');
      if (needs.liyue) selected.push('璃月队友 ' + p.liyue + ' 人');
      if (needs.fontaine) selected.push('枫丹队友 ' + p.fontaine + ' 人');
      if (needs.energy) selected.push('队友能量上限合计 ' + p.energy);
      if (needs.moon) selected.push(['无月兆', '月兆·初辉', '月兆·满辉'][moon.level]);
      if (needs.witchAlly) selected.push(s.partyTraits?.witchAlly ? '有魔导队友' : '无魔导队友');
      return '<p class="bf-equipment-note">' + selected.join(' · ') + '</p>';
    }
    const groupTitle = needs.elements ? '队友元素' : '装备条件';
    let content = '';
    if (needs.elements) {
      const fields = elementSlots(s.partyElements).map((el, i) => select('party-' + i, '第 ' + (i + 1) + ' 位队友元素', choice('', '无', el) + partyElementTypes.map(type => choice(type, type, el)).join('')));
      content = damage ? '<div class="bf-elements">' + fields.join('') + '</div>' :
        '<div class="bf-elements"><div><small>' + esc(character.name) + '</small><strong>' + esc(character.element) + '</strong></div>' +
        fields.map((field, i) => '<div><small>队友 ' + (i + 1) + '</small>' + field + '</div>').join('') + '</div>';
    }
    function row(title, control) {
      return '<label class="bf-row"><span class="bf-caption">' + title + '</span>' + control + '</label>';
    }
    if (needs.natlan) content += row('同元素队友中的纳塔人数', select('party-natlan', '同元素队友中的纳塔人数', options(Array.from({
      length: p.same + 1
    }, (_, n) => n), p.chain - p.other, n => n + ' 人')));
    for (const [key, label] of [['liyue', '璃月队友人数'], ['fontaine', '枫丹队友人数']]) {
      if (needs[key]) content += row(label, select('party-' + key, label,
        options(Array.from({ length: p.count + 1 }, (_, n) => n), p[key], n => n + ' 人')));
    }
    if (needs.energy) content += row('队友元素爆发能量上限之和', number('party-energy', '队友元素爆发能量上限之和', p.energy, 0, damage ? 300 : p.count * 100, '1'));
    if (needs.moon) content += row('月兆等级', select('party-moon', '月兆等级',
      options([0, 1, 2].slice(moon.min, moon.max + 1), moon.level, n => ['无', '初辉', '满辉'][n])));
    if (needs.witchAlly) content += partyCheckbox('witchAlly', '队友中有其他魔导角色');
    if (damage && p.count) {
      const active = p.resonance.effects.map(effect => effect.name).join(' · ');
      content += '<p class="bf-equipment-note">' + (active ? '已激活 ' + esc(active) : '选满三位队友后激活元素共鸣。') + '</p>';
    }
    return '<fieldset class="bf-set" aria-label="' + groupTitle + '">' + content + '</fieldset>';
  }
  function changeParty(input) {
    if (readOnly && !damage) return;
    const key = input.dataset.key.slice(6),
      value = input.type === 'checkbox' ? Number(input.checked) : input.value;
    const slots = elementSlots(s.partyElements);
    if (['0', '1', '2'].includes(key)) {
      if (value && !partyElementTypes.includes(value)) return;
      slots[Number(key)] = value;
      s.partyElements = slots;
      if (s.partyTraits) clampPartyTraits();
    } else {
      const limits = {
          energy: damage ? 300 : slots.filter(Boolean).length * 100,
          witch: 1,
          witchAlly: 1,
          moon: 2,
          natlan: equipmentParty(s, character.element).same,
          liyue: slots.filter(Boolean).length,
          fontaine: slots.filter(Boolean).length,
          travelerUnlocked: 1,
          ...Object.fromEntries(partyElementTypes.map(el => ['visited' + el, 1]))
        },
        n = Number(value);
      if (!Object.hasOwn(limits, key)) return;
      if (!Number.isInteger(n) || n < 0 || n > limits[key]) {
        input.value = s.partyTraits?.[key] || 0;
        return;
      }
      (s.partyTraits ??= {})[key] = n;
    }
    if (damage) s.buffOpen = true;
    else if (input.closest('.lp-team')) s.teamOpen = s.teamEnabled = true;
    draw();
    (body.querySelector('[data-ui-key="' + input.dataset.key + '"] button') || body.querySelector('[data-key="' + input.dataset.key + '"]'))?.focus({
      preventScroll: true
    });
    store();
  }
  function renderWeaponPassive(build, values, result, scope, gearNote) {
    const weapon = weaponById.get(build.weaponId);
    const rank = build.refinement,
      key = scope + '-' + weapon.id,
      hasPassive = Boolean(weapon.passiveName);
    const title = hasPassive ? '武器被动 · ' + weapon.passiveName : '武器被动';
    const heading = '<div class="wp-heading"><strong>' + esc(title) + '</strong>' + (hasPassive ? '<small>精炼 ' + rank + ' 阶</small>' : '') + '</div>';
    const text = '<p class="wp-description">' + esc(weapon.refinements[rank - 1]) + '</p>';
    const shared = buffValues(sharedBuffControls(s.a, s.enemy), s.a.sharedBuffs);
    const tables = passiveBreakdown(weapon, rank, values, weaponPartyFor(build), result?.panel?.em, Boolean(shared.arrowHits));
    const note = gearNote ? '<p class="bf-equipment-note" aria-live="polite">' + esc(gearNote) + '</p>' : '';
    const grace = weapon.id === 15513 ? '满层时获得的暴击率在掉层后保留 4 秒。' : '';
    const breakdown = renderPassiveTiers(tables, key, '各档效果', grace);
    return '<section class="wp-passive" data-weapon-passive="' + weapon.id + '" data-rank="' + rank + '" aria-label="' + esc(weapon.name) + '武器被动">' + heading + text + note + breakdown + '</section>';
  }
  function renderPassiveTiers(tables, key, label, foot = '') {
    if (!tables.length) return '';
    const total = tables.reduce((s, t) => s + t.rows.length, 0);
    const open = passiveExpanded.get(key) ?? total <= 4;
    const render = t => {
      const headers = [t.title, ...t.headers].map(h => '<th scope="col">' + esc(h) + '</th>').join('');
      const rows = t.rows.map(([label, ...cells], i) => '<tr' + (i === t.current ? ' class="wp-current" aria-current="true"' : '') + '><th scope="row">' + esc(label) + (i === t.current ? '<small>当前</small>' : '') + '</th>' + cells.map(c => '<td>' + esc(c) + '</td>').join('') + '</tr>').join('');
      return '<table class="wp-tiers" aria-label="' + esc(t.title) + '"><thead><tr>' + headers + '</tr></thead><tbody>' + rows + '</tbody></table>';
    };
    const current = tables.length === 1 && tables[0].rows[tables[0].current];
    const summary = current ? current[0] + ' · ' + tables[0].headers[0] + ' ' + current[1] : '';
    return '<details class="wp-detail" data-passive-key="' + key + '"' + (open ? ' open' : '') + '><summary><span>' + esc(label) + '</span><small>' + esc(summary) + '</small></summary>' + tables.map(render).join('') + (foot ? '<p class="wp-foot">' + esc(foot) + '</p>' : '') + '</details>';
  }
  function renderArtifactPassive(block, values, result, scope) {
    const {
      set,
      count,
      note
    } = block;
    const texts = setEffectRows(block.effects);
    const tables = count >= 4 ? artifactPassiveTables(set, values, equipmentParty(s), s.enemy) : [];
    let outcome = note || '';
    if (count >= 4 && set.id === 'emblem' && result?.panel) outcome = '当前充能效率 ' + Number((result.panel.er * 100).toFixed(1)) + '%，爆发伤害 +' + Number(Math.min(75, result.panel.er * 25).toFixed(2)) + '%';
    const badge = '<span class="ap-count">已装备 ' + count + ' 件</span>';
    return '<section class="wp-passive ap-passive" data-set-passive="' + esc(set.id) + '" aria-label="' + esc(set.name) + '套装效果"><div class="wp-heading"><strong>套装效果</strong>' + badge + '</div>' + texts + (outcome ? '<p class="bf-equipment-note" aria-live="polite">' + esc(outcome) + '</p>' : '') + renderPassiveTiers(tables, scope + '-set-' + set.id, '四件套各档加成') + '</section>';
  }
  function makeBuffSets(build, side) {
    const shared = sharedBuffControls(s.a, s.enemy),
      equipment = comparisonBuffControls(build, equipmentParty(s));
    const group = (blocks, owner, scope, picks) => ({
      blocks,
      owner,
      scope,
      values: buffValues(blocks, picks)
    });
    return {
      actor: group(shared, s.a, 'shared', s.a.sharedBuffs),
      gear: group(equipment, side === 'b' ? s.b : s.a, side, build.equipmentBuffs)
    };
  }
  function buffSections(dual) {
    const a = makeBuffSets(s.a, 'a');
    return [a.actor, a.gear, ...(dual ? [makeBuffSets(syncCharacter(s.b), 'b').gear] : [])];
  }
  function buffChanged(group) {
    return group.blocks.some(block => block.items.some(c => group.values[c.key] !== Number(c.base)));
  }
  const buffCardTitles = {
    actor: '角色天赋与命座',
    weapon: '武器被动',
    artifact: '圣遗物套装',
    party: '队友条件',
    hit: '命中条件'
  };
  function buffCard(category, title, source, body) {
    const caption = source ? '<span class="bf-card-source">' + esc(source) + '</span>' : '';
    return '<section class="bf-card" data-buff-card="' + category + '" aria-label="' + esc(title) + '"><header class="bf-card-head"><h4>' + esc(title) + '</h4>' + caption + '</header>' + body + '</section>';
  }
  function customBuffPanel(dual, resultsBySide) {
    const sections = buffSections(dual),
      changed = s.enemy.aura !== 'none' || sections.some(buffChanged);
    const buckets = {
      actor: [],
      weapon: [],
      artifact: [],
      hit: []
    };
    for (const group of sections) for (const block of group.blocks) {
      if (block.items.length || block.weapon || block.set) buckets[block.category || (block.weapon ? 'weapon' : 'artifact')].push({
        group,
        block
      });
    }
    const needs = partyRequirementsFor(dual ? [s.a, s.b] : [s.a]);
    function row(c, group) {
      const key = 'buff-' + group.scope + '-' + c.key,
        value = group.values[c.key], min = c.min ?? 0;
      let field;
      if (c.max === 1 && !c.choices) field = '<input data-key="' + key + '" class="bf-toggle" type="checkbox" aria-label="' + esc(c.label) + '"' + (value ? ' checked' : '') + '>';
      else if (c.max > 100) field = number(key, esc(c.label), value, min, c.max, c.manual ? '1' : 'any');
      else field = select(key, esc(c.label), options(Array.from({
        length: (c.limit ?? c.max) - min + 1
      }, (_, i) => i + min), value, i => c.choices?.[i] ?? i + ' 层'));
      if (c.locked) field = field.replace('<input ', '<input disabled ');
      return '<label class="bf-row"><span class="bf-caption">' + esc(c.label) + (c.hint ? '<small>' + esc(c.hint) + '</small>' : '') + '</span>' + field + '</label>';
    }
    const fields = Object.entries(buffCardTitles).map(([category, title]) => {
      if (category === 'party') {
        if (!Object.values(needs).some(Boolean)) return '';
        return buffCard(category, needs.elements ? '队友元素' : title, dual ? '两套共用' : '', partyFields(needs));
      }
      const entries = buckets[category];
      if (!entries.length) return '';
      const gear = category === 'weapon' || category === 'artifact';
      const showNames = gear && (entries.length > 1 || dual);
      const source = gear ? showNames ? '' : entries[0].block.title : category === 'actor' ? character.name : dual ? '两套共用' : '';
      const bodies = entries.map(({
        group,
        block
      }) => {
        const side = dual && gear ? group.scope === 'a' ? '当前配装' : '对比配装' : '';
        const legend = showNames ? '<legend><span>' + esc(block.title) + '</span>' + (side ? '<small>' + side + '</small>' : '') + '</legend>' : '';
        const passive = block.weapon ? renderWeaponPassive(group.owner, group.values, resultsBySide[group.scope], group.scope, block.note) : block.set ? renderArtifactPassive(block, group.values, resultsBySide[group.scope], group.scope) : '';
        return '<fieldset class="bf-set"' + (legend ? '' : ' aria-label="' + esc(block.title) + '"') + '>' + legend + (category === 'hit' ? auraField() : '') + block.items.map(c => row(c, group)).join('') + passive + '</fieldset>';
      }).join('');
      return buffCard(category, title, source, bodies);
    }).join('');
    const aura = report && s.enemy.aura !== 'none' ? auras[s.enemy.aura].split(' · ')[0] + ' · ' : '';
    return '<details class="pf-settings rd-buffs"' + (s.buffOpen ? ' open' : '') + '><summary>' + (report ? reportIcon('buff') : '') + '<strong>自定义 Buff</strong><span>' + aura + (changed ? '已自定义' : needs.elements && equipmentParty(s).count ? elementSlots(s.partyElements).filter(Boolean).join(' · ') : '单人满增益') + '</span></summary><div class="bf-content">' + fields + (changed ? button('全部恢复满增益', 'buff-reset', 'bf-reset') : '') + '</div></details>';
  }
  function editBuff(input) {
    const [, scope, key] = input.dataset.key.split('-');
    const group = buffSections(s.view === 'compare').find(g => g.scope === scope);
    const control = group?.blocks.flatMap(b => b.items).find(c => c.key === key);
    if (!control) return;
    const value = input.type === 'checkbox' ? Number(input.checked) : Number(input.value);
    if (input.value === '' || !Number.isFinite(value) || value < (control.min ?? 0) || value > (control.limit ?? control.max) || !input.validity.valid) {
      input.value = group.values[key];
      return;
    }
    const field = scope === 'shared' ? 'sharedBuffs' : 'equipmentBuffs';
    const picks = group.owner[field] ??= {};
    if (value === Number(control.base)) delete picks[key];else picks[key] = value;
    s.buffOpen = true;
    draw();
    (body.querySelector('[data-ui-key="' + input.dataset.key + '"] button') || body.querySelector('[data-key="' + input.dataset.key + '"]'))?.focus({
      preventScroll: true
    });
    store();
  }
  function resetBuffs() {
    s.enemy.aura = 'none';
    delete s.a.sharedBuffs;
    for (const group of buffSections(s.view === 'compare')) {
      const picks = group.owner[group.scope === 'shared' ? 'sharedBuffs' : 'equipmentBuffs'];
      if (picks) for (const block of group.blocks) for (const c of block.items) delete picks[c.key];
    }
    draw();
    body.querySelector('.rd-buffs summary')?.focus({
      preventScroll: true
    });
    store();
  }
  function artifactSignature(p) {
    return JSON.stringify([p.set, mainRank(p), pieceLevel(p), p.main.stat, p.main.value, p.subs.filter(row => row.value > 0).map(row => [row.stat, row.value]).sort((a, b) => a[0].localeCompare(b[0]))]);
  }
  function loadoutChanges(a, b) {
    const items = [];
    if (a.weaponId !== b.weaponId) items.push('武器');
    if (a.weaponLevel !== b.weaponLevel || a.weaponAscension !== b.weaponAscension) items.push('武器等级 / 突破');
    if (a.refinement !== b.refinement) items.push('精炼');
    a.artifacts.forEach((p, i) => {
      if (artifactSignature(p) !== artifactSignature(b.artifacts[i])) items.push(slots[i]);
    });
    return items.length ? '差异部位 · ' + items.join('、') : '两套装备相同';
  }
  function comparisonGear() {
    function line(b, label, act) {
      const w = weaponById.get(b.weaponId);
      return button('<span class="rd-bow-art" data-archive-rarity="' + w.rarity + '">' + bowPicture(w.id) + '</span>' + '<span class="rd-loadout-text"><span class="rd-weapon"><small>' + label + '</small><strong>' + esc(w.name) + '</strong></span>' + '<small class="rd-gear-meta"><span>Lv.' + b.weaponLevel + ' · 精' + b.refinement + '</span><span>' + esc(setSummary(b)).replace(/([24])件/g, '<span class="rd-nowrap">$1件</span>') + '</span></small></span><span class="rd-edit">修改<i aria-hidden="true"></i></span>', act, 'rd-gear-row', 'aria-label="修改' + label + '，' + esc(w.name) + '"');
    }
    return '<section class="pf-settings rd-gear" aria-label="参与对比的配装">' + heading('参与对比的配装') + line(s.a, '当前配装', 'edit-a') + line(s.b, '对比配装', 'start-variant') + '<p class="rd-gear-note">' + loadoutChanges(s.a, s.b) + '</p></section>';
  }
  const elementNames = {
    physical: '物理',
    cryo: '冰元素'
  };
  function damageValue(n, element, prefix = '') {
    if (n == null) return '—';
    return '<span class="rd-damage rd-value" data-damage-element="' + element + '"><span class="pf-slot-a11y">' + elementNames[element] + '伤害 </span>' + prefix + fmt(n) + '</span>';
  }
  function attackDamage(row, metric) {
    return row ? row[metric] - row.reactionDamage : null;
  }
  function superconductHit(row) {
    return row?.reaction === 'superconduct' || row?.reaction === 'superconduct_freeze' ? row.reactionDamage : null;
  }
  function damageBreakdown(dual, a, b) {
    const left = new Map(a.rows.map(r => [r.id, r])),
      right = new Map((b?.rows || []).map(r => [r.id, r]));
    function delta(x, y) {
      if (x == null || y == null) return '';
      const text = y === x ? '持平' : x === 0 ? '新增' : diff(x, y);
      return '<small class="rd-change ' + (y > x ? 'up' : y < x ? 'down' : '') + '">' + text + '</small>';
    }
    const headings = dual ? ['当前配装', '对比配装'] : ['期望伤害', '暴击伤害'];
    const numberHeads = headings.map(label => '<th class="rd-number-head" scope="col">' + label + '</th>').join('');
    const header = '<tr class="rd-column-heads"><th scope="col">伤害项</th>' + numberHeads + '</tr>';
    function tableRow(id, label, l, r) {
      const leftElement = l?.element || r?.element;
      const first = attackDamage(l, dual ? s.metric : 'expected');
      const second = dual ? attackDamage(r, s.metric) : attackDamage(l, 'crit');
      const attack = '<tr data-damage-row="' + id + '"><th scope="row">' + esc(label) + '</th><td>' + damageValue(first, leftElement) + '</td><td>' + damageValue(second, dual ? r?.element : leftElement) + (dual ? delta(first, second) : '') + '</td></tr>';
      const current = superconductHit(l),
        variant = superconductHit(r);
      if (current == null && variant == null) return attack;
      const cells = dual ? '<td>' + damageValue(current, 'cryo', '+') + '</td><td>' + damageValue(variant, 'cryo', '+') + delta(current, variant) + '</td>' : '<td colspan="2">' + damageValue(current, 'cryo', '+') + '</td>';
      return attack + '<tr data-reaction-for="' + id + '"><th scope="row"><span class="pf-slot-a11y">' + esc(label) + '触发的</span>超导伤害</th>' + cells + '</tr>';
    }
    const groups = damageTalents.map(t => {
      const lines = t.rows.map(({
        id,
        label
      }) => tableRow(id, label, left.get(id), right.get(id))).join('');
      const id = 'ganyu-damage-' + t.key;
      const collapsed = s.collapsedTalents[t.key] === true;
      const title = `<div class="rd-talent-summary">
        <button type="button" class="rd-talent-line rd-talent-toggle" id="${id}-label" data-toggle-talent="${t.key}" aria-expanded="${!collapsed}" aria-controls="${id}">
          <strong>${esc(t.group)}</strong><span class="rd-talent-name">${esc(t.title)}</span>
        </button>
        <span class="rd-talent-level"><span class="pf-slot-a11y">天赋等级 </span>Lv.${s.a.talents[t.key]}</span>
      </div>`;
      return `<tbody class="rd-talent-heading"><tr><td colspan="3">${title}</td></tr></tbody>
        <tbody id="${id}" data-talent-group="${t.key}" aria-labelledby="${id}-label"${collapsed ? ' hidden' : ''}>${header}${lines}</tbody>`;
    }).join('');
    const equipment = [...new Map([...left.values(), ...right.values()].filter(row => row.group === '装备附加伤害').map(row => [row.id, row])).values()];
    const extra = equipment.length ? '<tbody data-equipment-procs><tr class="rd-section-title"><th class="rd-talent-head" colspan="3" scope="rowgroup"><div class="rd-talent-line"><strong>装备附加伤害</strong><span class="rd-talent-name">单次触发</span></div></th></tr>' + header + equipment.map(row => tableRow(row.id, row.name, left.get(row.id), right.get(row.id))).join('') + '</tbody>' : '';
    const cols = dual ? 'df-compare' : 'df-single';
    const elements = [...new Set(damageTalents.flatMap(t => t.rows.map(row => left.get(row.id)?.element || right.get(row.id)?.element)).filter(Boolean))];
    const legend = '<div class="rd-legend">' + elements.map(el => '<span class="rd-damage" data-damage-element="' + el + '">' + elementNames[el] + '伤害</span>').join('') + '</div>';
    const table = '<table class="rd-list ' + cols + '" aria-label="' + (dual ? '两套配装' + metrics[s.metric] : '当前配装期望与暴击') + '伤害明细">' + groups + extra + '</table>';
    return { legend, table };
  }
  function results(dual) {
    const w = weaponById.get(s.a.weaponId);
    const desc = '<span>Lv.' + s.a.level + ' · ' + s.a.constellation + '命</span>' + (dual ? '' : '<span>' + esc(w.name) + '</span>');
    const a = fullBuffDamage(s.a, s.enemy, s.a, equipmentParty(s)),
      b = dual ? fullBuffDamage(syncCharacter(s.b), s.enemy, s.a, equipmentParty(s)) : null;
    if (report) {
      return '<section class="du-settings" aria-label="计算条件">' + target() + customBuffPanel(false, { a }) + '</section>' +
        damageTable(a, s.a.sharedBuffs?.arrowHits !== 0, s.showOther);
    }
    const { legend, table } = damageBreakdown(dual, a, b);
    const title = dual ? '伤害对比' : '伤害明细';
    const identify = managed ? person(desc) : person(desc, dual ? 'single' : s.b ? 'compare' : 'start-variant', dual ? '单套伤害' : '对比配装');

    const tabs = dual ? '<div class="rd-compare-choice"><span>对比指标</span><div class="rd-metrics" role="group" aria-label="对比指标">' + Object.entries(metrics).map(([key, label]) => button(label + '伤害', 'metric-' + key, '', 'aria-pressed="' + (s.metric === key) + '"')).join('') + '</div></div>' : '';
    if (readOnly) return identify + '<p class="s-read-enemy">敌人 ' + enemySummary() + ' · ' + esc(auras[s.enemy.aura]) + '</p><section class="pf-settings rd-results" aria-label="伤害明细">' + heading(title, legend) + '<div data-output>' + table + '</div></section>';
    return identify + target() + customBuffPanel(dual, {
      a,
      b
    }) + '<section class="pf-settings rd-results" aria-label="' + title + '">' + heading(title, legend) + tabs + '<div data-output>' + table + '</div></section>' + (dual ? comparisonGear() : '');
  }
  const pickers = [];
  let selectInstance = 0;
  const pickerStates = new WeakMap();
  const pickerChoices = native => Array.from(native.options, o => ({
    value: o.value,
    label: o.label
  }));
  function refreshPicker(native) {
    const state = pickerStates.get(native);
    if (!state) return;
    state.choices.value = pickerChoices(native);
    state.currentValue.value = native.value;
  }
  function unmountPickers() {
    for (const app of pickers.splice(0)) app.unmount();
  }
  function mountPickers() {
    for (const native of body.querySelectorAll('select.df-pick')) {
      const name = native.getAttribute('aria-label'),
        key = native.dataset.key;
      const choices = ref(pickerChoices(native));
      const anchor = document.createElement('span');
      anchor.className = 'archive-pick-host';
      anchor.dataset.uiKey = key;
      native.before(anchor);
      native.hidden = true;
      native.setAttribute('aria-hidden', 'true');
      const currentValue = ref(native.value);
      pickerStates.set(native, {
        currentValue,
        choices
      });
      const app = createApp({
        setup() {
          return () => h(ArchiveSelect, {
            label: name,
            options: choices.value,
            modelValue: currentValue.value,
            compact: true,
            searchMode: 'off',
            archiveMenu: 'responsive',
            fitOptions: true,
            'onUpdate:modelValue': val => {
              if (val === native.value) return;
              currentValue.value = val;
              queueMicrotask(() => {
                if (!body.contains(native)) return;
                native.value = val;
                native.dispatchEvent(new Event('change', {
                  bubbles: true
                }));
                const target = key.startsWith('sub-stat-') ? native.closest('.gm-sub-row')?.querySelector('[data-sub-input]') : body.querySelector('[data-ui-key="' + key + '"] .app-select-trigger');
                target?.focus({
                  preventScroll: true
                });
              });
            }
          });
        }
      });
      const prefix = 'ganyu-field-' + ++selectInstance;
      app.config.idPrefix = prefix;
      app.mount(anchor);
      pickers.push(app);
      const trigger = anchor.querySelector('button');
      trigger.id = prefix + '-trigger';
      const label = anchor.closest('label');
      if (label) {
        label.htmlFor = trigger.id;
        label.classList.add('archive-field-label');
      }
    }
  }

  function gradeFields(p, i) {
    const ranks = allowedRanks(p, i);
    if (!ranks.length) return '';
    return '<div class="gm-grade">' + compactField('星级', select('relic-rank', '圣遗物星级', options(ranks, mainRank(p), n => n + ' 星'))) + compactField('强化', select('relic-level', '圣遗物强化等级', options(Array.from({
      length: rankCap(mainRank(p)) + 1
    }, (_, j) => j), pieceLevel(p), n => '+' + n))) + '</div>';
  }
  function precisionNote(b) {
    return b.artifacts.some(p => p.subs.some(r => r.value > 0 && r.precision === 'display')) ? '<p class="pf-stat-footnote precision-note">部分副词条按游戏显示值计算。</p>' : '';
  }
  function mainValueDisplay(piece) {
    return mainRank(piece) ? '<b>' + displayAffix(piece.main) + '</b>' : '—';
  }
  let dialogOrigin = null;
  function dismissButton(action) {
    return button('<span aria-hidden="true">×</span>', action, 'gm-close', 'aria-label="关闭弹窗" autofocus');
  }
  function selectionTitle(title, action, art = '') {
    return '<header class="gm-head">' + art + '<h3 id="gm-title">' + title + '</h3>' + dismissButton(action) + '</header>';
  }
  // A pending equipment selection is isolated from the saved build until confirmation.
  let pendingGear;
  function bundleOptions() {
    const query = searchTerm.trim().toLowerCase();
    const matches = loadoutArtifactSets.filter(set => set.slots.length === 5 && set.name.toLowerCase().includes(query));
    if (!matches.length) return '<p class="df-note" role="status">没有匹配的套装</p>';
    return matches.map(set => {
      const active = pendingGear ? pendingGear.key === set.id : current().artifacts.every(p => p.set === set.id);
      const picture = '<span class="gm-bow-picture" data-archive-rarity="' + set.rarity + '">' + pieceImage(set.id, 0) + '</span>';
      return button(picture + '<span class="gm-bow-name">' + esc(set.name) + '</span>', 'bundle-' + set.id,
        'n-option', 'aria-pressed="' + active + '"');
    }).join('');
  }
  function equipWeapon(b, id) {
    if (b.weaponId !== id) {
      // 胡桃 and 护摩 share a single HP input. Keep the character's HP
      // condition during comparisons without copying weapon-specific stacks.
      const low = character.id === '10000046' && b.ascension >= 4 &&
        (b.weaponId === 13501 ? b.weaponTriggers?.enabled && b.weaponTriggers.values.low : b.panelConditions?.low);
      delete b.weaponConditions;
      delete b.weaponTriggers;
      if (low && id === 13501) b.weaponTriggers = { enabled: true, values: { low: 1 } };
      else if (low) (b.panelConditions ??= {}).low = 1;
    }
    b.weaponId = id;
    const w = weaponById.get(id);
    b.refinement = Math.min(b.refinement, w.maxRefinement);
    b.weaponAscension = Math.min(b.weaponAscension, w.maxAscension);
    b.weaponLevel = Math.min(b.weaponLevel, ascensionRanges[b.weaponAscension][1]);
    delete b.conditions.gear;
  }
  function previewGear(act) {
    const bundle = picking === 'bundle';
    const key = act.slice(act.indexOf('-') + 1);
    const build = clone(current());
    if (bundle) applyBundle(build, key, character.id, elementStat);
    else equipWeapon(build, Number(key));
    pruneLoadoutConditions(profile, build, s);
    const name = bundle ? setById.get(key).name : weaponById.get(build.weaponId).name;
    pendingGear = { key, build };
    const panel = body.querySelector('[data-gear-preview]');
    const desc = bundle ? build.artifacts.map(p => shortStats[p.main.stat] + ' ' + affixValue(p.main)).join(' · ') :
      'Lv.' + build.weaponLevel + ' · 精炼 ' + build.refinement + ' 阶';
    panel.innerHTML = '<div class="lp-preview-info"><strong>' + esc(name) + '</strong><small>' + esc(desc) +
      '</small></div>';
    const confirm = body.querySelector('[data-act="confirm-gear"]');
    confirm.disabled = false;
    body.querySelectorAll('[data-weapon-list] button').forEach(el => el.setAttribute('aria-pressed', String(el.dataset.act === act)));
    panel.scrollTop = 0;
  }
  function weaponDialog() {
    const bundle = picking === 'bundle';
    const label = bundle ? '套装' : '武器';
    const hint = bundle ? '同时更换五件，保留已有词条。空位和不兼容的星级按新套装满级计算。' : '';
    const preview = damage ? '' : '<div class="lp-preview" data-gear-preview aria-live="polite"></div>' +
      '<footer class="gm-actions">' + button('取消', 'close-weapons', 'gm-unequip') +
      button('确认更换', 'confirm-gear', 'df-primary', 'disabled') + '</footer>';
    return selectionTitle(bundle ? '整套更换' : '更换武器', 'close-weapons') +
      '<div class="gm-search"><input type="search" aria-label="搜索' + label + '名称" placeholder="搜索' +
      esc(bundle ? label : character.weaponType) + '名称" data-search value="' + esc(searchTerm) + '">' +
      (hint ? '<p class="lp-hint">' + hint + '</p>' : '') + '</div><div class="gm-bows" data-weapon-list>' +
      weaponResults() + '</div>' + preview;
  }
  function pieceImage(setId, slot) {
    const info = relicEntries[setId];
    if (!info?.names[slot]) return '<span class="gm-art-letter" aria-hidden="true">' + slotGlyph[slot] + '</span>';
    return '<img class="gm-piece-art" loading="lazy" alt="" src="' + esc(imageUrl(info.pictures[slot])) + '">';
  }
  function pieceIdentity(p, i) {
    const name = relicEntries[p.set]?.names[i];
    if (!name) return '<span class="gm-art-tile" aria-hidden="true">＋</span><span class="gm-identity"><strong>选择圣遗物</strong></span><span class="gm-swap" aria-hidden="true"><i></i></span>';
    return '<span class="gm-art-tile" data-archive-rarity="' + mainRank(p) + '">' + pieceImage(p.set, i) + '</span><span class="gm-identity"><strong>' + esc(name) + '</strong><small>' + esc(shortSet(p)) + '</small></span><span class="gm-swap">更换 <i aria-hidden="true"></i></span>';
  }
  function setOptions(term) {
    const q = term.trim(),
      i = s.part;
    const valid = loadoutArtifactSets.filter(set => {
      const pieceName = relicEntries[set.id]?.names[i];
      return pieceName && set.slots.includes(i) && (pieceName.includes(q) || set.name.includes(q));
    });
    if (!valid.length) return '<p class="df-note" role="status">没有匹配的' + slots[i] + '</p>';
    return valid.map(set => {
      const name = esc(relicEntries[set.id].names[i]),
        setName = esc(set.name);
      return '<button type="button" class="n-option" data-set-id="' + esc(set.id) + '" aria-pressed="' + (set.id === s.piece.set) + '" aria-label="' + name + '，' + setName + '"><span class="gm-bow-picture" data-archive-rarity="' + set.rarity + '">' + pieceImage(set.id, i) + '</span><span class="gm-set-name">' + setName + '</span></button>';
    }).join('');
  }
  function setupSetChooser(dialog) {
    const editor = dialog.querySelector('.gm-piece-form'),
      chooser = dialog.querySelector('.gm-set-picker');
    const trigger = editor.querySelector('[data-find-set]'),
      list = chooser.querySelector('[data-set-list]'),
      input = chooser.querySelector('input');
    const back = chooser.querySelector('[data-back-set]');
    function backToEditor() {
      chooser.hidden = true;
      editor.inert = false;
      dialog.setAttribute('aria-labelledby', 'gm-title');
      trigger.focus({
        preventScroll: true
      });
    }
    trigger.addEventListener('click', () => {
      dialog.setAttribute('aria-labelledby', 'gm-set-title');
      input.value = '';
      list.innerHTML = setOptions('');
      editor.inert = true;
      chooser.hidden = false;
      list.scrollTop = 0;
      back.focus({
        preventScroll: true
      });
    });
    back.addEventListener('click', backToEditor);
    input.addEventListener('input', () => {
      list.innerHTML = setOptions(input.value);
      list.scrollTop = 0;
    });
    list.addEventListener('click', e => {
      const option = e.target.closest('[data-set-id]');
      if (!option) return;
      setField({
        dataset: {
          key: 'set'
        },
        value: option.dataset.setId
      });
      draw();
      store();
      body.querySelector('[data-find-set]')?.focus({
        preventScroll: true
      });
    });
    dialog.addEventListener('cancel', e => {
      if (!chooser.hidden) {
        e.preventDefault();
        e.stopImmediatePropagation();
        backToEditor();
      }
    });
  }
  function setPickerView() {
    return '<div class="gm-set-picker" hidden><header class="gm-head"><button type="button" data-back-set class="gm-back" aria-label="返回圣遗物编辑">‹</button><h3 id="gm-set-title">选择' + slots[s.part] + '</h3></header>' + '<div class="gm-search"><input type="search" aria-label="搜索套装或部件" placeholder="搜索套装或部件名称"></div><div class="gm-bows" data-set-list></div></div>';
  }
  function setupSubEditor(dialog) {
    const area = dialog.querySelector('[data-sub-editor]'),
      notice = dialog.querySelector('[data-sub-notice]');
    const rows = s.piece.subs;
    alignSubRows(rows, s.piece.main.stat);
    const originals = new Map(rows.map(row => [row.stat, clone(row)]));
    const field = i => area.querySelector('[data-sub-input="' + i + '"]');
    function menuOptions(i, main) {
      return options(Object.keys(subNames).filter(key => key !== main), rows[i].stat, key => subNames[key]);
    }
    area.innerHTML = rows.map((row, i) => {
      const name = subNames[row.stat],
        pct = statLabels[row.stat].includes('%');
      return '<div class="gm-stat-row gm-sub-row">' + select('sub-stat-' + i, '第 ' + (i + 1) + ' 条副词条属性', menuOptions(i, s.piece.main.stat)) + '<label class="gm-sub-number"><input type="number" inputmode="' + (pct ? 'decimal' : 'numeric') + '" enterkeyhint="' + (i === 3 ? 'done' : 'next') + '" step="any" min="0" max="100000" data-sub-input="' + i + '" aria-label="' + name + '数值" placeholder="数值" value="' + (row.value > 0 ? fieldNumber(row) : '') + '"><span aria-hidden="true"' + (pct ? '' : ' hidden') + '>%</span></label></div>';
    }).join('');
    function refreshMenus(main) {
      area.querySelectorAll('select.df-pick').forEach((native, i) => {
        native.innerHTML = menuOptions(i, main);
        refreshPicker(native);
      });
    }
    function refreshValue(i) {
      const row = rows[i],
        input = field(i),
        pct = statLabels[row.stat].includes('%');
      input.value = row.value > 0 ? fieldNumber(row) : '';
      input.inputMode = pct ? 'decimal' : 'numeric';
      input.setAttribute('aria-label', subNames[row.stat] + '数值');
      input.removeAttribute('aria-invalid');
      input.nextElementSibling.hidden = !pct;
    }
    area.addEventListener('change', e => {
      const el = e.target;
      if (el.hasAttribute('data-sub-input')) {
        if (el.validity.valid) store();
        return;
      }
      if (!el.matches('select.df-pick')) return;
      e.stopPropagation();
      const i = Number(el.dataset.key.slice(9));
      if (rows[i].stat === el.value) return;
      const owner = rows.findIndex(row => row.stat === el.value);
      if (owner >= 0) {
        [rows[i], rows[owner]] = [rows[owner], rows[i]];
        refreshValue(owner);
      } else {
        rows[i] = {
          stat: el.value,
          value: 0
        };
      }
      refreshMenus(s.piece.main.stat);
      refreshValue(i);
      updatePieceSummary();
      notice.hidden = true;
      error('');
      store();
    });
    area.addEventListener('input', e => {
      const el = e.target;
      if (!el.hasAttribute('data-sub-input')) return;
      if (el.validity.valid) {
        const index = Number(el.dataset.subInput),
          row = rows[index],
          value = el.value === '' ? 0 : el.valueAsNumber;
        const original = originals.get(row.stat);
        rows[index] = original && fieldNumber(original) === value ? clone(original) : manualRow(s.piece, row.stat, value);
      }
      el.removeAttribute('aria-invalid');
      updatePieceSummary();
      notice.hidden = true;
      error('');
    });
    area.addEventListener('keydown', e => {
      const el = e.target;
      if (e.key !== 'Enter' || !el.hasAttribute('data-sub-input')) return;
      e.preventDefault();
      const next = field(Number(el.dataset.subInput) + 1);
      if (next) next.focus();else el.blur();
    });
    dialog.addEventListener('change', e => {
      if (e.target.dataset.key !== 'main-stat') return;
      const main = e.target.value,
        i = rows.findIndex(row => row.stat === main);
      if (i < 0) {
        refreshMenus(main);
        return;
      }
      const hadValue = rows[i].value > 0;
      alignSubRows(rows, main);
      refreshMenus(main);
      refreshValue(i);
      notice.textContent = hadValue ? '「' + subNames[main] + '」已改为主词条，请填写第 ' + (i + 1) + ' 行的新数值。' : '';
      notice.hidden = !hadValue;
    });
    dialog.addEventListener('click', e => {
      const action = e.target.closest('[data-act]')?.dataset.act;
      if (action !== 'save-piece') return;
      const invalid = area.querySelector('input:invalid');
      if (!invalid) return;
      e.stopPropagation();
      invalid.setAttribute('aria-invalid', 'true');
      invalid.focus();
      error('请填写 0 至 100000 之间的数值，或将这一行留空。');
    });
  }
  function artifactDialog() {
    const p = s.piece,
      i = s.part;
    const stats = (k, label, values, val) => select(k, label, options(values, val, x => statLabels[x]));
    const main = mainStats[i].length === 1 ? '<span class="gm-fixed">' + esc(statLabels[p.main.stat]) + '</span>' : stats('main-stat', '主词条类型', mainStats[i], p.main.stat);
    return '<div class="gm-piece-form">' + selectionTitle('更换' + slots[i], 'cancel-piece') + '<div class="gm-scroll"><button type="button" class="gm-choose-set" data-find-set aria-label="选择圣遗物">' + pieceIdentity(p, i) + '</button>' + gradeFields(p, i) + '<section class="gm-main" aria-label="主词条"><h4>主词条</h4><div class="gm-stat-row">' + main + '<output class="gm-main-value" aria-label="主词条数值" aria-live="polite">' + mainValueDisplay(p) + '</output></div></section>' + '<section class="gm-subs" aria-label="副词条"><h4>副词条</h4><div data-sub-editor></div></section><p class="gm-sub-notice" role="status" data-sub-notice hidden></p>' + '<p data-errors role="alert" class="df-error" hidden></p></div>' + '<footer class="gm-actions">' + (equipped(current().artifacts[i]) ? button('卸下', 'remove-piece', 'gm-unequip') : '') + button('确认', 'save-piece', 'df-primary') + '</footer></div>' + setPickerView();
  }
  function openGearDialog(dialog, action) {
    if (dialog.dataset.kind === 'artifact') setupSetChooser(dialog);
    dialog.addEventListener('cancel', e => {
      e.preventDefault();
      dialog.querySelector('[data-act="' + action + '"]').click();
    });
    dialog.addEventListener('click', e => {
      if (e.target !== dialog) return;
      const box = dialog.getBoundingClientRect();
      if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) {
        const control = dialog.querySelector('.gm-set-picker:not([hidden]) [data-back-set]') || dialog.querySelector('[data-act="' + action + '"]');
        control.click();
      }
    });
    dialog.showModal();
    dialog.querySelector('.gm-close').focus({
      preventScroll: true
    });
  }
  function updatePieceSummary() {
    const p = s.piece,
      dialog = body.querySelector('.gm-dialog[data-kind=artifact]');
    if (!p || !dialog) return;
    dialog.querySelector('.gm-main-value').innerHTML = mainValueDisplay(p);
  }
  function draw() {
    const oldDialog = body.querySelector('dialog.gm-dialog'),
      modal = picking || s.view === 'piece',
      kind = picking ? 'weapon' : 'artifact';
    const shownView = s.view === 'piece' ? s.origin : s.view;
    const context = shownView;
    const oldScroll = body.scrollTop,
      oldRelicScroll = body.querySelector('.pf-relic-scroll')?.scrollLeft || 0;
    if (modal && !oldDialog) {
      dialogOrigin = {
        act: picking === 'bundle' ? 'pick-bundle' : picking ? 'pick-weapon' : 'slot-' + s.part,
        x: window.scrollX,
        y: window.scrollY,
        scroll: oldScroll
      };
    }
    const returnPlace = dialogOrigin;
    unmountPickers();
    if (oldDialog?.open) oldDialog.close();
    body.innerHTML = shownView === 'result' || shownView === 'compare' ? nav('result') + results(shownView === 'compare') : designHome(shownView);
    let dialog;
    if (modal) {
      dialog = document.createElement('dialog');
      dialog.className = 'gm-dialog';
      dialog.dataset.kind = kind;
      dialog.setAttribute('aria-labelledby', 'gm-title');
      dialog.innerHTML = picking ? weaponDialog() : artifactDialog();
      body.append(dialog);
    }
    if (dialog && kind === 'artifact') {
      setupSubEditor(dialog);
      updatePieceSummary();
    }
    mountPickers();
    if (body.dataset.context === context) {
      body.scrollTop = oldScroll;
      const strip = body.querySelector('.pf-relic-scroll');
      if (strip) strip.scrollLeft = oldRelicScroll;
    } else if (body.dataset.context && !modal) {
      root.scrollIntoView({
        block: 'start',
        behavior: 'instant'
      });
    }
    body.dataset.context = context;
    if (modal) openGearDialog(dialog, picking ? 'close-weapons' : 'cancel-piece');else if (returnPlace) {
      dialogOrigin = null;
      body.scrollTop = returnPlace.scroll;
      window.scrollTo(returnPlace.x, returnPlace.y);
      body.querySelector('[data-act="' + returnPlace.act + '"]')?.focus({
        preventScroll: true
      });
    }
  }
  function error(message) {
    const line = body.querySelector('dialog.gm-dialog [data-errors]') || body.querySelector('[data-errors]');
    if (line) {
      line.textContent = message;
      line.hidden = !message;
    }
  }
  function startPiece(index) {
    s.origin = s.view === 'piece' ? s.origin : s.view;
    s.part = index;
    s.piece = clone(current().artifacts[index]);
    s.view = 'piece';
  }
  function copyGear() {
    s.draft = clone(syncCharacter(s.b || s.a));
    s.origin = s.view;
    s.view = 'variant';
  }
  function store() {
    onDraftChange?.();
    try {
      if (!managed) localStorage.setItem(storageKey, JSON.stringify(s));
    } catch {/* Storage may be disabled. */}
  }
  function restore(p) {
    if (!isStoredBuild(p.a, profile)) {
      if (report) throw new Error('套装数据不完整，请检查配装。');
      return;
    }
    restoreParty(p);
    s.a = clone(p.a);
    if (!damage) pruneLoadoutConditions(profile, s.a, s);
    s.enemy = restoreEnemy(p.enemy);
    s.b = isStoredBuild(p.b) ? clone(p.b) : null;
    s.draft = isStoredBuild(p.draft) ? clone(p.draft) : null;
    s.panelOpen = p.panelOpen === true;
    s.metric = Object.hasOwn(metrics, p.metric) ? p.metric : 'expected';
    for (const { key } of damageTalents) s.collapsedTalents[key] = p.collapsedTalents?.[key] === true;
    s.returnTo = p.returnTo === 'compare' && s.b ? 'compare' : 'result';
    s.view = 'build';
    s.origin = 'build';
    s.draft = null;
    s.enemyOpen = false;
    s.buffOpen = p.buffOpen === true;
    for (const build of [s.a, s.b]) {
      prepareBuild(build);
      if (damage) migrateBowConditions(build);
    }
  }
  listen('click', e => {
    const toggle = e.target.closest('[data-toggle-talent]');
    if (toggle) {
      const rows = body.querySelector('#' + toggle.getAttribute('aria-controls'));
      rows.hidden = !rows.hidden;
      s.collapsedTalents[toggle.dataset.toggleTalent] = rows.hidden;
      toggle.setAttribute('aria-expanded', String(!rows.hidden));
      store();
      return;
    }
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const act = btn.dataset.act;
    if (act === 'toggle-other') {
      s.showOther = !s.showOther;
      for (const group of body.querySelectorAll('[data-secondary]')) group.hidden = !s.showOther;
      btn.setAttribute('aria-expanded', String(s.showOther));
      btn.querySelector('.yh-fold-action').innerHTML = (s.showOther ? '收起' : '展开') + reportIcon('down');
      return;
    }
    let focusAct = '';
    if (act === 'buff-reset') {
      resetBuffs();
      return;
    }
    if (extraAction(act)) return;
    if (act === 'pick-weapon' || act === 'pick-bundle') {
      picking = act === 'pick-bundle' ? 'bundle' : 'weapon';
      pendingGear = undefined;
      searchTerm = '';
      draw();
      return;
    }
    if (act.startsWith('equip-') || act.startsWith('bundle-')) {
      if (!damage) {
        previewGear(act);
        return;
      }
      equipWeapon(current(), Number(act.slice(6)));
    }
    if (act.startsWith('equip-') || act === 'close-weapons' || act === 'confirm-gear') {
      if (act === 'confirm-gear') {
        if (!pendingGear) return;
        s.a = pendingGear.build;
      }
      pendingGear = undefined;
      picking = false;
      draw();
      store();
      return;
    }
    if (act.startsWith('slot-')) startPiece(Number(act.slice(5)));else if (act === 'cancel-piece') {
      focusAct = 'slot-' + s.part;
      s.view = s.origin;
      s.piece = null;
    } else if (['save-piece', 'remove-piece'].includes(act)) {
      const b = current(),
        piece = act === 'remove-piece' ? emptyArtifacts()[s.part] : clone(s.piece);
      if (act !== 'remove-piece') {
        if (!relicEntries[piece.set]?.names[s.part]) {
          error('请先选择' + slots[s.part] + '。');
          return;
        }
        const copy = clone(b);
        copy.artifacts[s.part] = piece;
        const issues = validateBuild(copy, profile);
        if (issues.length) {
          error(issues.join(' '));
          return;
        }
      }
      b.artifacts[s.part] = piece;
      if (!damage) pruneLoadoutConditions(profile, b, s);
      focusAct = 'slot-' + s.part;
      s.view = s.origin;
      s.piece = null;
    } else if (act === 'result' || act === 'accept-variant') {
      if (!damage) return;
      const problems = [...validateBuild(current()), ...validateEnemy(s.enemy)];
      if (problems.length) {
        error(problems.join(' '));
        return;
      }
      if (act === 'accept-variant') {
        s.b = clone(s.draft);
        s.draft = null;
        s.view = 'compare';
        s.returnTo = 'compare';
      } else s.view = s.returnTo;
      s.enemyOpen = false;
    } else if (act === 'start-variant') copyGear();else if (act === 'cancel-variant') {
      s.draft = null;
      s.view = s.origin === 'compare' && s.b ? 'compare' : 'result';
    } else if (act === 'edit-a') {
      s.returnTo = s.view === 'compare' ? 'compare' : 'result';
      s.view = 'build';
      s.enemyOpen = false;
    } else if (act === 'single' || act === 'compare') {
      s.view = act === 'single' ? 'result' : 'compare';
      s.returnTo = s.view;
    } else if (act.startsWith('metric-')) {
      s.metric = act.slice(7);
      focusAct = act;
    } else return;
    draw();
    if (focusAct) body.querySelector('[data-act="' + focusAct + '"]')?.focus({
      preventScroll: true
    });
    store();
  });
  function setField(el) {
    const k = el.dataset.key,
      v = el.value,
      n = Number(v),
      b = current();
    if (k === 'level' || k === 'weaponLevel') {
      const [asc, lvl] = v.split('/').map(Number);
      if (k === 'level') {
        b.level = lvl;
        b.ascension = asc;
        if (!damage) pruneLoadoutConditions(profile, b, s);
      } else {
        b.weaponLevel = lvl;
        b.weaponAscension = asc;
      }
    } else if (k === 'con') b.constellation = n;else if (k.startsWith('talent-')) b.talents[k.slice(7)] = n;else if (k === 'weapon') {
      equipWeapon(b, n);
    } else if (k === 'refine') b.refinement = n;else if (k === 'relic-rank' || k === 'relic-level') {
      const rank = k === 'relic-rank' ? n : mainRank(s.piece);
      const level = k === 'relic-level' ? n : pieceLevel(s.piece) === rankCap(mainRank(s.piece)) ? rankCap(rank) : Math.min(rankCap(rank), pieceLevel(s.piece));
      changePieceGrade(s.piece, rank, level, s.part);
      draw();
    } else if (k === 'set') {
      const oldRank = mainRank(s.piece);
      s.piece.set = v;
      const choices = allowedRanks(s.piece, s.part);
      if (!choices.includes(oldRank)) {
        const rank = choices.at(-1);
        changePieceGrade(s.piece, rank, rankCap(rank), s.part);
      } else fillMaxMain(s.piece, s.part);
    } else if (k === 'main-stat') {
      s.piece.main.stat = v;
      fillMaxMain(s.piece, s.part);
    } else if (k.startsWith('sub-stat-')) s.piece.subs[Number(k.slice(9))].stat = v;else if (k.startsWith('sub-value-')) s.piece.subs[Number(k.slice(10))].value = n;else if (k.startsWith('enemy-')) {
      const prop = k.slice(6);
      s.enemy[prop] = prop === 'aura' ? v : n;
    }
  }
  listen('change', e => {
    const el = e.target;
    if (!el.dataset.key) return;
    const k = el.dataset.key;
    if (!damage && k === 'team-enabled' && !readOnly) {
      s.teamEnabled = el.checked;
      if (el.checked) s.teamOpen = true;
      draw();
      body.querySelector('[data-key="team-enabled"]')?.focus({ preventScroll: true });
      store();
      return;
    }
    if (!damage && /^(passive|enable|trigger|sim)-/.test(k)) {
      if (readOnly) return;
      const [kind, field] = k.split('-');
      const build = current();
      const value = el.type === 'checkbox' ? Number(el.checked) : Number(el.value);
      const values = kind === 'passive' ? weaponConditionsFor(build) :
        kind === 'sim' ? build.panelConditions ?? {} : { ...(build.weaponTriggers?.enabled ? build.weaponTriggers.values : {}) };
      if (el.validity.valid && field !== 'enabled') {
        if (Number.isInteger(value) && value > 0) values[field] = value;
        else delete values[field];
      }
      if (kind === 'passive') {
        if (Object.keys(values).length) build.weaponConditions = values;
        else delete build.weaponConditions;
      } else if (kind === 'sim') {
        if (Object.keys(values).length) build.panelConditions = values;
        else delete build.panelConditions;
      } else {
        if (kind !== 'enable' || el.checked) build.weaponTriggers = { enabled: true, values };
        else delete build.weaponTriggers;
        pruneLoadoutConditions(profile, build, s);
      }
      draw();
      (body.querySelector('[data-ui-key="' + k + '"] button') || body.querySelector('[data-key="' + k + '"]'))?.focus({ preventScroll: true });
      store();
      return;
    }
    if (k.startsWith('buff-')) {
      editBuff(el);
      return;
    }
    if (k.startsWith('party-')) {
      changeParty(el);
      return;
    }
    if (k.startsWith('target-')) {
      chooseEnemyProperty(el);
      return;
    }
    if (k === 'hit-aura') {
      editAura(el);
      return;
    }
    setField(el);
    if (el.type === 'number' && s.view === 'piece') {
      updatePieceSummary();
      error('');
      store();
      return;
    }
    if (s.view === 'piece') {
      updatePieceSummary();
      error('');
      store();
      return;
    }
    draw();
    body.querySelector('[data-key="' + k + '"]')?.focus({
      preventScroll: true
    });
    store();
  });
  listen('toggle', e => {
    if (e.target.matches('.lp-team') && body.contains(e.target)) s.teamOpen = e.target.open;
    if (e.target.matches('details[data-passive-key]') && body.contains(e.target)) passiveExpanded.set(e.target.dataset.passiveKey, e.target.open);
    if (e.target.matches('.rd-buffs') && body.contains(e.target) && !!s.buffOpen !== e.target.open) {
      s.buffOpen = e.target.open;
      store();
    }
    if (e.target.matches('.df-target') && body.contains(e.target) && s.enemyOpen !== e.target.open) {
      s.enemyOpen = e.target.open;
      store();
    }
  }, true);
  listen('input', e => {
    if (e.target.matches('[data-search]')) {
      searchTerm = e.target.value;
      if (pendingGear) {
        pendingGear = undefined;
        body.querySelector('[data-gear-preview]').replaceChildren();
        body.querySelector('[data-act="confirm-gear"]').disabled = true;
      }
      const list = body.querySelector('[data-weapon-list]');
      list.innerHTML = weaponResults();
      list.scrollTop = 0;
    }
  });
  s.enemy = restoreEnemy();
  if (initial) restore(initial);
  else if (!managed) {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) restore(JSON.parse(raw));
    } catch {/* Use the initial loadout if storage is unavailable. */}
  }
  if (damage && startOnDamage) s.view = 'result';
  draw();
  return {
    isDamage() { return s.view === 'result' || s.view === 'compare'; },
    snapshot() {
      const party = { partyElements: s.partyElements, partyTraits: s.partyTraits };
      const saved = damage ? party : s.teamEnabled ? { ...party, teamEnabled: true } :
        { ...soloParty(s), inactiveParty: party };
      return clone({ a: s.a, enemy: s.enemy, ...saved });
    },
    applyArtifacts(artifacts) {
      s.a.artifacts = clone(artifacts);
      prepareBuild(s.a);
      if (!damage) pruneLoadoutConditions(profile, s.a, s);
      s.view = 'build';
      draw();
      store();
    },
    destroy() {
      events.abort();
      unmountPickers();
      body.querySelector('dialog[open]')?.close();
    }
  };
}
