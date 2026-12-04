import { buildFromShowcase } from './showcase-build.js';
import { readPublicShowcase } from '../../services/public-showcase.ts';
import { damageTalents, partyRequirementsFor } from './talent-groups.js';
import { auras, enemyLevels, enemyResistanceFields, restoreEnemy, weaponById, setById, partyElementTypes, elementSlots, equipmentParty, fullBuffDamage, buffValues, sharedBuffControls, equipmentBuffControls } from './combat.js';
import { mainRank, rankCap, pieceLevel, fieldNumber, displayAffix, manualRow, prepareBuild, fillMaxMain } from './precision.js';
import { passiveBreakdown, artifactPassiveTables } from './passive-tables.js';
import { createApp, h, ref } from 'vue';
import ArchiveSelect from '../../components/AppSelect.vue';
import panelData from '../data.json' with { type: 'json' };
import { equipmentEffects, gearValue } from '../gear.ts';
import { talentTableMax, characterBase, calculate, defaultBuild, defaultEnemy, emptyArtifacts, weapons, sets, slots, statLabels, mainStats, subStats, ascensionRanges, validateBuild, validateEnemy, isStoredBuild } from '../engine.ts';
import { equipped, relicEntries, shortStats } from './artifact-display.js';
const elementKeys = {
  火: 'pyro',
  水: 'hydro',
  雷: 'electro',
  冰: 'cryo',
  风: 'anemo',
  岩: 'geo',
  草: 'dendro'
};
const elementBonuses = Object.fromEntries(sets.flatMap(set => {
  const match = set.two.match(/获得([0-9.]+)%([火水雷冰风岩草])元素伤害加成/);
  return match ? [[set.id, {
    key: elementKeys[match[2]],
    value: Number(match[1]) / 100
  }]] : [];
}));
const storageKey = 'teyvat.calculator.ganyu.v1';
export function mountGanyuCalculator(root, onArtifacts, imageUrl, apiUrl, { initial, readOnly = false, managed = false, startOnDamage = false, hasOriginal = false, onDraftChange } = {}) {
  const body = root.querySelector('.df-body');
  const events = new AbortController();
  const listen = (type, handler, capture = false) => root.addEventListener(type, handler, {
    capture,
    signal: events.signal
  });
  let picking = false,
    searchTerm = '';
  const s = {
    a: defaultBuild('当前配装'),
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
    enemyOpen: false
  };
  s.a.talentMode = 'effective';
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
    const equippedId = current().weaponId;
    const query = searchTerm.trim().toLowerCase();
    const matches = weapons.filter(w => w.name.toLowerCase().includes(query)).sort((a, b) => Number(b.id === equippedId) - Number(a.id === equippedId) || b.rarity - a.rarity || a.id - b.id);
    if (!matches.length) return '<p role="status" class="df-note">没有匹配的弓，试试名称中的一个字。</p>';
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
    const c = avatarFor(s.a);
    return '<div class="fw-person"><img src="' + c.portrait + '" alt=""><div><h3>' + c.name + '</h3><small>' + detail + '</small></div>' + (act ? button(txt, act, 'uid-entry-btn') : '') + '<span class="pf-slot-a11y" role="status" data-import-status></span></div>';
  }
  function artIcon(p, i) {
    return equipped(p) ? pieceImage(p.set, i) : '＋';
  }
  const affixValue = displayAffix;
  function shortSet(p) {
    return setById.get(p.set)?.name || '';
  }
  function setSummary(b) {
    const d = new Map();
    for (const p of b.artifacts) {
      if (equipped(p) && p.set !== 'none') d.set(p.set, (d.get(p.set) || 0) + 1);
    }
    return [...d].filter(x => x[1] >= 2).map(([id, n]) => shortSet({
      set: id
    }) + ' ' + (n >= 4 ? '4' : '2') + '件').join(' · ') || '已装 ' + count(b) + ' / 5';
  }
  function relics(b) {
    const items = b.artifacts.map((piece, index) => {
      const slot = slots[index],
        filled = equipped(piece),
        descId = 'pf-slot-info-' + index;
      const icon = '<span class="fw-art" data-archive-rarity="' + mainRank(piece) + '">' + artIcon(piece, index) + '</span>';
      const main = filled ? '<span>' + shortStats[piece.main.stat] + '</span><b>' + affixValue(piece.main) + '</b>' : '待装配';
      const substats = filled ? piece.subs.filter(sub => sub.value > 0) : [];
      const lines = substats.map(sub => '<span class="pf-relic-affix"><span>' + shortStats[sub.stat] + '</span><b>' + affixValue(sub) + '</b></span>').join('');
      const details = filled ? '<span class="pf-relic-subs">' + (lines || '<span class="pf-no-subs">未填副词条</span>') + '</span>' : '';
      const description = filled ? '主词条 ' + statLabels[piece.main.stat].replace(' %', '') + ' ' + affixValue(piece.main) + '。副词条 ' + (substats.map(sub => subNames[sub.stat] + ' ' + affixValue(sub)).join('、') || '未填写') : '待装配';
      const card = icon + '<span class="pf-relic-slot">' + slot + '</span><span class="pf-relic-main">' + main + '</span>' + details + '<span id="' + descId + '" class="pf-slot-a11y">' + description + '</span>';
      if (readOnly) return '<div class="fw-item pf-relic-tile" role="group" aria-label="' + esc(relicEntries[piece.set]?.names[index] || slot) + '">' + card + '</div>';
      return button(card, 'slot-' + index, 'fw-item pf-relic-tile', 'aria-label="编辑' + slot + '" aria-describedby="' + descId + '"');
    }).join('');
    return heading('圣遗物', '<small>' + setSummary(b) + '</small>') + '<div class="pf-relic-scroll"><div class="fw-items pf-relic-grid">' + items + '</div></div>';
  }
  function bow(b) {
    const name = esc(weaponById.get(b.weaponId).name);
    const identity = '<span class="loadout-weapon-name">' + name + '</span>';
    const link = '<span class="loadout-weapon-change" aria-hidden="true">更换<i></i></span>';
    return button(bowPicture(b.weaponId) + identity + link, 'pick-weapon', 'fw-name loadout-weapon-row', 'aria-label="更换武器，当前' + name + '" data-archive-rarity="' + weaponById.get(b.weaponId).rarity + '"');
  }
  const action = (label, act) => '<div class="df-actions">' + button(label, act, 'df-primary') + '</div>';
  const errLine = '<p class="df-error" data-errors role="alert" hidden></p>';
  function nav(at) {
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
  const summaryStats = [['hp', '生命值上限'], ['atk', '攻击力'], ['def', '防御力'], ['em', '元素精通'], ['cr', '暴击率'], ['cd', '暴击伤害'], ['er', '充能效率'], ['cryo', '冰伤加成']];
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
  function characterPanel(b) {
    const result = calculate({
        ...b,
        equipmentParty: equipmentParty(s)
      }, s.enemy),
      p = result.panel;
    if (!p) return '<section class="pf-settings pf-panel" aria-label="角色总面板">' + heading('角色总面板') + '<p class="df-note">' + esc(result.errors[0]) + '</p></section>';
    const character = characterBase(b);
    const base = {
      hp: character.hp,
      atk: p.baseAtk,
      def: character.defense,
      em: 0,
      cr: 0.05,
      cd: character.specialized,
      er: 1,
      cryo: character.cryo || 0
    };
    const lines = summaryStats.map(([key, label], i) => {
      const percent = i >= 4,
        format = percent ? panelPercent : panelInteger;
      const total = format.format(p[key]),
        unit = percent ? 1000 : 1;
      const initial = Math.round(base[key] * unit),
        delta = Math.round(p[key] * unit) - initial;
      if (initial === 0 || delta === 0) return panelStat(key, label, total);
      const sign = delta < 0 ? '−' : '+';
      const foundation = format.format(initial / unit),
        bonus = format.format(Math.abs(delta) / unit);
      return '<div class="pf-stat"><dt>' + label + '</dt><dd class="pf-math">' + '<span class="pf-initial" data-panel-base="' + key + '">' + foundation + '</span><span class="pf-sign">' + sign + '</span>' + '<span class="pf-add" data-panel-bonus="' + key + '">' + bonus + '</span><span class="pf-sign">=</span>' + '<span data-panel-stat="' + key + '">' + total + '</span></dd></div>';
    }).join('');
    const legend = '<div class="pf-math pf-stat-legend" aria-hidden="true"><span>基础</span><i></i><span>加成</span><i></i><span>总值</span></div>';
    const toggle = button('<span data-panel-toggle-label>' + (s.panelOpen ? '收起详情' : '属性详情') + '</span><i aria-hidden="true"></i>', 'toggle-panel', 'pf-stat-toggle', 'aria-expanded="' + Boolean(s.panelOpen) + '" aria-controls="pf-stat-details"');
    return '<section class="pf-settings pf-panel" aria-label="角色总面板">' + heading('角色总面板', toggle) + legend + '<dl id="pf-stat-summary" class="pf-stat-list">' + lines + '</dl>' + '<div id="pf-stat-details" class="pf-stat-details"' + (s.panelOpen ? '' : ' hidden') + '>' + panelDetails(b, p, result.sets) + '</div>' + precisionNote(b) + '</section>';
  }
  function gears(b) {
    return '<section class="pf-settings pf-equipped" aria-label="武器">' + bow(b) + gearFields(b) + '</section><section class="pf-settings pf-relics" aria-label="圣遗物">' + relics(b) + '</section>' + characterPanel(b);
  }
  function readBuild() {
    const b=s.a, w=weaponById.get(b.weaponId);
    const levels=talents.map(([key,label])=>label+' '+b.talents[key]).join(' · ');
    const role=person(b.level+' 级 · 突破 '+b.ascension+' 阶 · '+b.constellation+' 命')+'<p class="s-read-talents">'+levels+'</p>';
    const weapon='<section class="pf-settings pf-equipped" aria-label="武器"><div class="loadout-weapon-row" data-archive-rarity="'+w.rarity+'">'+bowPicture(w.id)+
      '<span class="loadout-weapon-name">'+esc(w.name)+'</span><small>'+b.weaponLevel+' 级 · 精 '+b.refinement+'</small></div></section>';
    return nav('build')+role+weapon+'<section class="pf-settings pf-relics" aria-label="圣遗物">'+relics(b)+'</section>'+characterPanel(b);
  }

  function tabsHome() {
    if (readOnly) return readBuild();
    const compare = hasOriginal ? '<div class="s-draft-tools"><button type="button" data-cmd="compare-current">与原套装对比</button></div>' : '';
    return nav('build') + compare + person('冰元素 · 弓', 'uid-open', 'UID 导入') + '<section class="pf-role">' + roleFields(s.a) + '</section>' + gears(s.a) + errLine + action(s.returnTo === 'compare' ? '查看伤害对比' : '查看伤害', 'result');
  }
  function designHome(view = s.view) {
    if (view === 'variant') return heading('编辑对比配装', button('取消', 'cancel-variant'), true) + '<p class="df-note">沿用甘雨的等级、天赋和敌人设置</p>' + gears(s.draft) + errLine + action('查看两套伤害对比', 'accept-variant');
    return tabsHome();
  }
  function extraAction(act) {
    if (act.startsWith('uid-')) {
      handleUidAction(act);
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
    return '<div class="pf-settings"><div class="pf-basics">' + basic + '</div><fieldset class="pf-talents" aria-label="天赋等级"><div class="pf-three">' + talent + '</div></fieldset></div>';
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
    return '<details class="pf-settings df-target rd-target"' + (s.enemyOpen ? ' open' : '') + '><summary><span>敌人属性</span><span>' + enemySummary() + '</span></summary><div class="ep-panel">' + field('level', '敌人等级', levels) + resistanceFields + '</div></details>';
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
    s.partyElements = elementSlots(payload.partyElements);
    const traits = payload.partyTraits || {};
    s.partyTraits = Object.fromEntries(['energy', 'moon', 'natlan'].map(key => [key, Number.isInteger(traits[key]) ? traits[key] : 0]));
  }
  function partyFields(needs) {
    const p = equipmentParty(s);
    const groupTitle = needs.elements ? '队友元素' : '装备条件';
    let content = '';
    if (needs.elements) {
      const fields = elementSlots(s.partyElements).map((el, i) => select('party-' + i, '第 ' + (i + 1) + ' 位队友元素', choice('', '无', el) + partyElementTypes.map(type => choice(type, type, el)).join('')));
      content = '<div class="bf-elements">' + fields.join('') + '</div>';
    }
    function row(title, control) {
      return '<label class="bf-row"><span class="bf-caption">' + title + '</span>' + control + '</label>';
    }
    if (needs.natlan) content += row('同元素队友中的纳塔人数', select('party-natlan', '同元素队友中的纳塔人数', options(Array.from({
      length: p.same + 1
    }, (_, n) => n), p.chain - p.other, n => n + ' 人')));
    if (needs.energy) content += row('队友元素爆发能量上限之和', number('party-energy', '队友元素爆发能量上限之和', p.energy, 0, 300, '1'));
    if (needs.moon) content += row('月兆等级', select('party-moon', '月兆等级', options([0, 1, 2], p.moon, n => ['无', '初辉', '满辉'][n])));
    return '<fieldset class="bf-set" aria-label="' + groupTitle + '">' + content + '</fieldset>';
  }
  function changeParty(input) {
    const key = input.dataset.key.slice(6),
      value = input.value;
    const slots = elementSlots(s.partyElements);
    if (['0', '1', '2'].includes(key)) {
      if (value && !partyElementTypes.includes(value)) return;
      slots[Number(key)] = value;
      s.partyElements = slots;
      if (s.partyTraits) {
        const p = equipmentParty(s);
        s.partyTraits.natlan = p.chain - p.other;
      }
    } else {
      const limits = {
          energy: 300,
          moon: 2,
          natlan: equipmentParty(s).same
        },
        n = Number(value);
      if (!Object.hasOwn(limits, key)) return;
      if (!Number.isInteger(n) || n < 0 || n > limits[key]) {
        input.value = s.partyTraits?.[key] || 0;
        return;
      }
      (s.partyTraits ??= {})[key] = n;
    }
    s.buffOpen = true;
    draw();
    (body.querySelector('[data-ui-key="' + input.dataset.key + '"] button') || body.querySelector('[data-key="' + input.dataset.key + '"]'))?.focus({
      preventScroll: true
    });
    store();
  }
  const passiveExpanded = new Map();
  function renderWeaponPassive(build, values, result, scope, gearNote) {
    const weapon = weaponById.get(build.weaponId);
    const rank = build.refinement,
      key = scope + '-' + weapon.id,
      hasPassive = Boolean(weapon.passiveName);
    const title = hasPassive ? '武器被动 · ' + weapon.passiveName : '武器被动';
    const heading = '<div class="wp-heading"><strong>' + esc(title) + '</strong>' + (hasPassive ? '<small>精炼 ' + rank + ' 阶</small>' : '') + '</div>';
    const text = '<p class="wp-description">' + esc(weapon.refinements[rank - 1]) + '</p>';
    const shared = buffValues(sharedBuffControls(s.a, s.enemy), s.a.sharedBuffs);
    const tables = passiveBreakdown(weapon, rank, values, equipmentParty(s), result?.panel?.em, Boolean(shared.arrowHits));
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
  const setThresholds = [[1, 'one'], [2, 'two'], [4, 'four']];
  function renderArtifactPassive(block, values, result, scope) {
    const {
      set,
      count,
      note
    } = block;
    const texts = setThresholds.filter(([n, key]) => count >= n && set[key]).map(([n, key]) => '<div class="ap-threshold" data-set-threshold="' + n + '"><strong>' + n + ' 件套</strong><p class="wp-description">' + esc(set[key]) + '</p></div>').join('');
    const tables = count >= 4 ? artifactPassiveTables(set, values, equipmentParty(s), s.enemy) : [];
    let outcome = note || '';
    if (count >= 4 && set.id === 'emblem' && result?.panel) outcome = '当前充能效率 ' + Number((result.panel.er * 100).toFixed(1)) + '%，爆发伤害 +' + Number(Math.min(75, result.panel.er * 25).toFixed(2)) + '%';
    const badge = '<span class="ap-count">已装备 ' + count + ' 件</span>';
    return '<section class="wp-passive ap-passive" data-set-passive="' + esc(set.id) + '" aria-label="' + esc(set.name) + '套装效果"><div class="wp-heading"><strong>套装效果</strong>' + badge + '</div>' + texts + (outcome ? '<p class="bf-equipment-note" aria-live="polite">' + esc(outcome) + '</p>' : '') + renderPassiveTiers(tables, scope + '-set-' + set.id, '四件套各档加成') + '</section>';
  }
  function makeBuffSets(build, side) {
    const shared = sharedBuffControls(s.a, s.enemy),
      equipment = equipmentBuffControls(build, equipmentParty(s));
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
    const needs = partyRequirementsFor(dual ? [s.a, s.b] : [s.a], s);
    function row(c, group) {
      const key = 'buff-' + group.scope + '-' + c.key,
        value = group.values[c.key];
      let field;
      if (c.max === 1 && !c.choices) field = '<input data-key="' + key + '" class="bf-toggle" type="checkbox" aria-label="' + esc(c.label) + '"' + (value ? ' checked' : '') + '>';else if (c.max > 100) field = number(key, esc(c.label), value, 0, c.max, 'any');else field = select(key, esc(c.label), options(Array.from({
        length: c.max + 1
      }, (_, i) => i), value, i => c.choices?.[i] ?? i + ' 层'));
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
      const source = gear ? showNames ? '' : entries[0].block.title : category === 'actor' ? avatarFor(s.a).name : dual ? '两套共用' : '';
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
    return '<details class="pf-settings rd-buffs"' + (s.buffOpen ? ' open' : '') + '><summary><strong>自定义 Buff</strong><span>' + (changed ? '已自定义' : needs.elements && equipmentParty(s).count ? elementSlots(s.partyElements).filter(Boolean).join(' · ') : '单人满增益') + '</span></summary><div class="bf-content">' + fields + (changed ? button('全部恢复满增益', 'buff-reset', 'bf-reset') : '') + '</div></details>';
  }
  function editBuff(input) {
    const [, scope, key] = input.dataset.key.split('-');
    const group = buffSections(s.view === 'compare').find(g => g.scope === scope);
    const control = group?.blocks.flatMap(b => b.items).find(c => c.key === key);
    if (!control) return;
    const value = input.type === 'checkbox' ? Number(input.checked) : Number(input.value);
    if (input.value === '' || !Number.isFinite(value) || value < 0 || value > control.max || !input.validity.valid) {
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
    const { legend, table } = damageBreakdown(dual, a, b);
    const title = dual ? '伤害对比' : '伤害明细';
    const identify = managed ? person(desc) : person(desc, dual ? 'single' : s.b ? 'compare' : 'start-variant', dual ? '单套伤害' : '对比配装');
    const draftTools = managed && !readOnly ? '<div class="s-draft-tools"><button type="button" data-cmd="'+(hasOriginal?'compare-current':'remix')+'">'+(hasOriginal?'与原套装对比':'基于这套改装')+'</button><button type="button" data-cmd="rank-current">用当前配装拉表</button></div>' : '';

    const tabs = dual ? '<div class="rd-compare-choice"><span>对比指标</span><div class="rd-metrics" role="group" aria-label="对比指标">' + Object.entries(metrics).map(([key, label]) => button(label + '伤害', 'metric-' + key, '', 'aria-pressed="' + (s.metric === key) + '"')).join('') + '</div></div>' : '';
    if (readOnly) return identify + '<p class="s-read-enemy">敌人 ' + enemySummary() + ' · ' + esc(auras[s.enemy.aura]) + '</p><section class="pf-settings rd-results" aria-label="伤害明细">' + heading(title, legend) + '<div data-output>' + table + '</div></section>';
    return draftTools + identify + target() + customBuffPanel(dual, {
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

  function allowedRanks(p, i) {
    const entry = relicEntries[p.set];
    if (!entry?.names[i]) return [];
    return [...new Set([...(entry.ranks || [mainRank(p)]), ...(entry.exceptions || []).filter(e => e.slot === i).map(e => e.rarity)])].sort((a, b) => a - b);
  }
  function changePieceGrade(p, rank, level, slot) {
    const values = p.subs.map(r => fieldNumber(r));
    p.rarity = rank;
    p.level = level;
    p.subs = p.subs.map((r, i) => manualRow(p, r.stat, values[i]));
    fillMaxMain(p, slot);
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
  const identities = {
    ganyu: {
      name: '甘雨',
      portrait: imageUrl('/images/entries/characters-10000037.png')
    }
  };
  const avatarFor = () => identities.ganyu;
  let uidFlow = null;
  function uidDialog() {
    if (uidFlow.step === 'uid') {
      return selectionTitle('UID 导入', 'uid-close') + '<div class="uid-form" data-uid-form><div class="uid-content">' + '<div class="uid-label-line"><label for="uid-entry">游戏 UID</label></div>' + '<input id="uid-entry" type="text" inputmode="numeric" enterkeyhint="go" autocomplete="off" maxlength="10" placeholder="输入 9 或 10 位 UID" value="' + esc(uidFlow.value) + '" aria-describedby="uid-note uid-error">' + '<p id="uid-note" class="uid-note"></p><p id="uid-error" class="df-error" role="alert" hidden></p></div>' + '<footer class="uid-footer"><button type="button" data-uid-lookup class="df-primary"></button></footer></div>';
    }
    const record = uidFlow.record;
    const cards = record.people.map(c => {
      const {
          name,
          portrait
        } = identities[c.key],
        checked = uidFlow.selected === c.key;
      const w = weaponById.get(c.bow),
        b = buildFromShowcase(c, record);
      return '<label class="uid-option"><input type="radio" name="showcase-avatar" value="' + c.key + '"' + (checked ? ' checked' : '') + '>' + '<img alt="" src="' + portrait + '"><span class="uid-option-text"><span class="uid-option-title"><strong>' + name + '</strong><small>Lv.' + c.level + ' · ' + c.con + '命</small></span>' + '<span class="uid-option-gear">' + esc(w.name) + ' · ' + esc(setSummary(b)) + '</span></span><i aria-hidden="true"></i></label>';
    }).join('');
    const chosen = identities[uidFlow.selected];
    const other = record.others.length ? '<details class="uid-other"><summary>其余 ' + record.others.length + ' 位角色</summary><p>' + record.others.map(esc).join('、') + '</p><small>这些角色当前无法导入此计算器。</small></details>' : '';
    return '<header class="gm-head">' + button('‹', 'uid-back', 'gm-back', 'aria-label="返回输入 UID"') + '<h3 id="gm-title">选择展柜角色</h3>' + dismissButton('uid-close') + '</header>' + '<div class="uid-content"><fieldset class="uid-options"><legend>UID ' + esc(record.uid) + ' · ' + esc(record.at) + ' 读取</legend>' + cards + '</fieldset>' + other + '<p class="uid-note">' + (chosen ? '确认后将替换当前配装。' : record.public ? '此展柜暂无可导入的甘雨。' : '请在游戏的角色展柜中展示角色并开启「显示角色详情」。') + '</p></div>' + '<footer class="uid-footer">' + (chosen ? button('导入' + chosen.name + '的配装', 'uid-apply', 'df-primary') : button('返回', 'uid-back', 'df-primary')) + '</footer>';
  }
  function setupUidDialog(dialog) {
    const form = dialog.querySelector('[data-uid-form]');
    if (!form) {
      dialog.addEventListener('change', e => {
        if (e.target.name !== 'showcase-avatar') return;
        uidFlow.selected = e.target.value;
        dialog.querySelector('[data-act="uid-apply"]').textContent = '导入' + identities[uidFlow.selected].name + '的配装';
      });
      return;
    }
    const input = form.querySelector('input'),
      error = form.querySelector('[role="alert"]'),
      note = form.querySelector('#uid-note'),
      submit = form.querySelector('[data-uid-lookup]');
    const flow = uidFlow;
    function label() {
      submit.textContent = '查询公开展柜';
      note.textContent = '查询 Enka.Network 的公开角色展柜。';
    }
    function report(message) {
      error.textContent = message;
      error.hidden = false;
    }
    async function lookup() {
      if (submit.disabled) return;
      const value = input.value.trim();
      if (!/^\d{9,10}$/.test(value)) {
        report('请输入 9 或 10 位数字 UID。');
        input.setAttribute('aria-invalid', 'true');
        input.focus();
        return;
      }
      flow.value = value;
      error.hidden = true;
      submit.disabled = true;
      input.readOnly = true;
      try {
        submit.textContent = '正在读取…';
        const record = await readPublicShowcase(apiUrl, value, events.signal);
        if (uidFlow !== flow) return;
        if (record.uid !== value) throw Error('返回的 UID 与输入不符，请重新查询。');
        flow.record = record;
        flow.step = 'choose';
        flow.selected = (record.people.find(c => c.key === 'ganyu') || record.people[0])?.key;
        draw();
      } catch (err) {
        if (uidFlow === flow) report(err.message || '查询失败，请重试。');
      } finally {
        if (form.isConnected) {
          input.readOnly = false;
          submit.disabled = false;
          submit.textContent = '查询公开展柜';
        }
      }
    }
    input.addEventListener('input', () => {
      flow.value = input.value;
      error.hidden = true;
      input.removeAttribute('aria-invalid');
      label();
    });
    submit.addEventListener('click', () => lookup());
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        lookup();
      }
    });
    label();
  }
  function handleUidAction(act) {
    if (act === 'uid-open') uidFlow = {
      step: 'uid',
      value: s.a.showcase?.uid || ''
    };else if (act === 'uid-close') uidFlow = null;else if (act === 'uid-back') uidFlow.step = 'uid';else if (act === 'uid-apply') {
      const c = uidFlow.record.people.find(c => c.key === uidFlow.selected);
      const oldKey = s.a.avatarKey || 'ganyu';
      if (oldKey !== c.key) s.b = null;
      s.a = buildFromShowcase(c, uidFlow.record);
      s.draft = null;
      s.view = 'build';
      s.origin = 'build';
      s.returnTo = c.key === 'ganyu' && s.b ? 'compare' : 'result';
      s.enemyOpen = false;
      s.piece = null;
      uidFlow = null;
      draw();
      store();
      body.querySelector('[data-import-status]').textContent = '已导入' + identities[c.key].name + '的配装';
      return;
    }
    draw();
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
  function weaponDialog() {
    return selectionTitle('更换武器', 'close-weapons') + '<div class="gm-search"><input type="search" aria-label="搜索武器名称" placeholder="搜索弓的名称" data-search value="' + esc(searchTerm) + '"></div>' + '<div class="gm-bows" data-weapon-list>' + weaponResults() + '</div>';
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
    const valid = sets.filter(set => {
      const pieceName = relicEntries[set.id]?.names[i];
      return pieceName && set.slots.includes(i) && (pieceName.includes(q) || set.name.includes(q));
    });
    valid.sort((a, b) => Number(b.id === s.piece.set) - Number(a.id === s.piece.set) || b.rarity - a.rarity);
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
  const subNames = {
    cr: '暴击率',
    cd: '暴击伤害',
    atkPct: '攻击力百分比',
    er: '元素充能效率',
    em: '元素精通',
    hpPct: '生命值百分比',
    defPct: '防御力百分比',
    atk: '攻击力',
    hp: '生命值',
    def: '防御力'
  };
  function alignSubRows(rows, main) {
    const taken = new Set([main]),
      replace = [];
    // Reserve entered stats first so an empty placeholder cannot displace a filled row.
    for (const i of rows.map((_, i) => i).sort((a, b) => Number(rows[b].value > 0) - Number(rows[a].value > 0))) {
      const row = rows[i];
      delete row.pending;
      if (!subNames[row.stat] || taken.has(row.stat)) replace.push(i);else taken.add(row.stat);
    }
    for (const i of replace) {
      const stat = Object.keys(subNames).find(key => !taken.has(key));
      rows[i] = {
        stat,
        value: 0
      };
      taken.add(stat);
    }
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
    (dialog.querySelector('.uid-options input:checked') || dialog.querySelector('.gm-close')).focus({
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
      modal = Boolean(uidFlow) || picking || s.view === 'piece',
      kind = uidFlow ? 'uid' : picking ? 'weapon' : 'artifact';
    const shownView = s.view === 'piece' ? s.origin : s.view;
    const context = shownView;
    const oldScroll = body.scrollTop,
      oldRelicScroll = body.querySelector('.pf-relic-scroll')?.scrollLeft || 0;
    if (modal && !oldDialog) {
      dialogOrigin = {
        act: uidFlow ? 'uid-open' : picking ? 'pick-weapon' : 'slot-' + s.part,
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
      dialog.innerHTML = uidFlow ? uidDialog() : picking ? weaponDialog() : artifactDialog();
      body.append(dialog);
    }
    if (dialog && kind === 'uid') setupUidDialog(dialog);
    if (dialog && kind === 'artifact') setupSubEditor(dialog);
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
    if (modal) openGearDialog(dialog, uidFlow ? 'uid-close' : picking ? 'close-weapons' : 'cancel-piece');else if (returnPlace) {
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
    onArtifacts(clone(s.a.artifacts));
    onDraftChange?.();
    try {
      if (!managed) localStorage.setItem(storageKey, JSON.stringify(s));
    } catch {/* Storage may be disabled. */}
  }
  function restore(p) {
    if (!isStoredBuild(p.a)) return;
    restoreParty(p);
    s.a = clone(p.a);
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
    for (const build of [s.a, s.b]) prepareBuild(build);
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
    let focusAct = '';
    if (act === 'buff-reset') {
      resetBuffs();
      return;
    }
    if (extraAction(act)) return;
    if (act === 'pick-weapon') {
      picking = true;
      searchTerm = '';
      draw();
      return;
    }
    if (act.startsWith('equip-') || act === 'close-weapons') {
      if (act.startsWith('equip-')) setField({
        dataset: {
          key: 'weapon'
        },
        value: act.slice(6)
      });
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
        const issues = validateBuild(copy);
        if (issues.length) {
          error(issues.join(' '));
          return;
        }
      }
      b.artifacts[s.part] = piece;
      focusAct = 'slot-' + s.part;
      s.view = s.origin;
      s.piece = null;
    } else if (act === 'result' || act === 'accept-variant') {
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
      } else {
        b.weaponLevel = lvl;
        b.weaponAscension = asc;
      }
    } else if (k === 'con') b.constellation = n;else if (k.startsWith('talent-')) b.talents[k.slice(7)] = n;else if (k === 'weapon') {
      b.weaponId = n;
      const w = weaponById.get(n);
      b.refinement = Math.min(b.refinement, w.maxRefinement);
      b.weaponAscension = Math.min(b.weaponAscension, w.maxAscension);
      b.weaponLevel = Math.min(b.weaponLevel, ascensionRanges[b.weaponAscension][1]);
      delete b.conditions.gear;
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
    if (e.target.matches('.wp-detail') && body.contains(e.target)) passiveExpanded.set(e.target.dataset.passiveKey, e.target.open);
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
      const list = body.querySelector('[data-weapon-list]');
      list.innerHTML = weaponResults();
      list.scrollTop = 0;
    }
  });
  s.enemy = restoreEnemy();
  try {
    if (initial) restore(initial);
    else if (!managed) {
      const raw = localStorage.getItem(storageKey);
      if (raw) restore(JSON.parse(raw));
    }
  } catch {/* Use the initial loadout if storage is unavailable. */}
  if (startOnDamage) s.view = 'result';
  draw();
  onArtifacts(clone(s.a.artifacts));
  return {
    isDamage() { return s.view === 'result' || s.view === 'compare'; },
    snapshot() {
      return clone({ a: s.a, enemy: s.enemy, partyElements: s.partyElements, partyTraits: s.partyTraits });
    },
    applyArtifacts(artifacts) {
      s.a.artifacts = clone(artifacts);
      prepareBuild(s.a);
      s.view = 'build';
      draw();
      store();
    },
    destroy() {
      events.abort();
      uidFlow = null;
      unmountPickers();
      body.querySelector('dialog[open]')?.close();
    }
  };
}
