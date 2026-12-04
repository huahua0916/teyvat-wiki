import { mountGanyuCalculator } from './calculator.js';
import { damageTalents } from './talent-groups.js';
import { displayAffix, pieceLevel, prepareBuild } from './precision.js';
import { equipped, relicEntries, relicSetShortName, shortStats } from './artifact-display.js';
import { showcaseSetId } from './showcase-build.js';
import { trialSessions } from './trial-session.js';
import { loadoutLibrary } from './loadout-store.js';
import {
  defaultBuild,
  demoArtifacts,
  setCounts,
  slots,
  validateBuild,
  validateEnemy,
} from '../engine.ts';
import {
  auras,
  restoreEnemy,
  equipmentParty,
  buffValues,
  sharedBuffControls,
  elementSlots,
  partyElementTypes,
  setById,
  weaponById,
} from './combat.js';
import { passiveBreakdown } from './passive-tables.js';
import {
  bows,
  rankKey,
  defaultRankKey,
  variants,
  initialRankKeys,
  hitContext,
  weaponContext,
  damageRows,
  weaponRanking,
  orderDamageEntries,
} from './weapon-ranking.js';

export function mountLoadoutWorkspace(
  root,
  { owner, records, showcase, imageUrl, apiUrl, navigate, editorParent, onArtifacts, onScreen },
) {
  const q = (selector) => root.querySelector(selector);
  const view = q('[data-view]'),
    editor = q('[data-editor]'),
    nameField = q('[data-name]'),
    pop = q('.s-confirm');
  const portrait = imageUrl('/images/entries/characters-10000037.png');
  const events = new AbortController();
  const listen = (type, handler, capture = false) =>
    root.addEventListener(type, handler, { capture, signal: events.signal });
  let editingVersion,
    activeLocation,
    pendingLeave,
    saving = false;
  let rankItems = new Set(initialRankKeys);
  let rankSettings = {},
    passiveKey = '';
  const rankViews = new Map([
    ['list', '列表'],
    ['chart', '图表'],
  ]);
  const rankOrders = new Map([
    ['expected', '期望排行'],
    ['critical', '暴击排行'],
  ]);
  const rankMeasure = () => (rankOrder === 'critical' ? '暴击命中伤害' : '期望伤害');
  const artifactPlans = new Map([
    ['current', '固定当前圣遗物'],
    ['balanced', '同预算优化双暴'],
    ['equal-rate', '理想配平 · 同暴击率'],
  ]);
  function artifactPlan() {
    const mode = rankSettings[baseId]?.artifactPlan;
    return artifactPlans.has(mode) ? mode : 'current';
  }
  let rankView = 'list',
    rankOrder = 'expected',
    damageEntries = [],
    rankedRows = [];
  let chartKind = 'line',
    chartSelection = '';
  const chartPageSize = 8;
  const withShowcase = saved => showcase ? [showcase, ...saved] : saved;
  let shelf = withShowcase(records),
    selected = [],
    baseId = null,
    hit = 'bloom',
    screen = 'home',
    notice = '';
  const compareLimit = 3;
  let compareMetric = 'expected';
  let comparisonStarted = false;
  let calculator = null,
    editId = null,
    initial = '',
    editName = '',
    pickerOpen = false;
  const esc = (v) =>
    String(v ?? '').replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );
  const btn = (cmd, label, cls = 's-link', extra = '') =>
    '<button type="button" data-cmd="' +
    cmd +
    '" class="' +
    cls +
    ' cursor-interaction" ' +
    extra +
    '>' +
    label +
    '</button>';
  const opt = (value, title, current) =>
    '<option value="' +
    esc(value) +
    '"' +
    (String(current) === String(value) ? ' selected' : '') +
    '>' +
    esc(title) +
    '</option>';
  const sessions = trialSessions(owner);
  const saveSheet = q('[data-save-sheet]'), loadSheet = q('[data-load-sheet]');
  let trial = null, routePage = '', routeId, handoff;
  let transient = [];
  const choices = () => transient.concat(shelf);
  const get = (id) => transient.find(r => r.id === id) || shelf.find(r => r.id === id);
  const isTrial = page => ['trial-edit', 'trial-compare', 'trial-rank', 'trial-ranking'].includes(page);
  function draftRecord() {
    return { id: editId, version: editingVersion, name: editId ? editName : '', snapshot: calculator.snapshot() };
  }
  function rememberTrialEdit() {
    if (trial && routePage === 'trial-edit' && calculator) {
      trial.current = draftRecord();
      trial.damage = calculator.isDamage();
      sessions.write(trial);
    }
  }
  function openTrial(page) {
    const record = draftRecord();
    const snapshot = record.snapshot;
    const problem = [...validateBuild(snapshot.a), ...validateEnemy(snapshot.enemy)][0];
    if (problem) { q('[data-error]').textContent = problem; q('[data-error]').hidden = false; return; }
    rememberTrialEdit();
    const remix = page === 'trial-edit';
    const next = remix || !trial
      ? sessions.start(record, remix, activeLocation, JSON.stringify(snapshot) !== initial)
      : trial;
    if (page === 'trial-rank') next.preferences.baseId = -1;
    if (page === 'trial-compare') {
      next.preferences.selected = [-2, -1];
      next.preferences.comparisonStarted = true;
    }
    sessions.write(next);
    handoff = next.key;
    navigate(page, undefined, false, next.key);
  }
  const fmt = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 1, minimumFractionDigits: 1 });
  const actorArt = '<img src="' + portrait + '" alt="">';
  function sample(w) {
    const a = defaultBuild();
    a.talentMode = 'effective';
    a.constellation = 1;
    a.weaponId = w;
    a.artifacts = demoArtifacts().map((p, i) => ({
      ...p,
      set: i === 3 ? 'blizzard' : 'wanderer',
      rarity: 5,
      level: 20,
    }));
    return { a: prepareBuild(a), enemy: restoreEnemy(), partyElements: [], partyTraits: {} };
  }
  function equipment(record) {
    const a = record.snapshot.a,
      w = weaponById.get(a.weaponId);
    const active = Object.entries(setCounts(a))
      .filter(([id, n]) => id !== 'none' && n >= 2)
      .sort((a, b) => b[1] - a[1])
      .map(([id, n]) => (setById.get(id)?.name || '圣遗物') + ' ' + (n >= 4 ? 4 : 2) + '件');
    const pieces = a.artifacts.filter(equipped).length;
    return {
      w,
      artifactSummary: active.join(' / ') || (pieces ? '已装配 ' + pieces + ' 件圣遗物' : '未装配圣遗物'),
    };
  }
  function thumb(w) {
    return '<img class="s-thumb" src="' + imageUrl(w.image) + '" alt="">';
  }
  function header(title, back, backText) {
    return (
      (back ? '<div class="s-back">' + btn(back, '‹ ' + esc(backText)) + '</div>' : '') +
      '<header class="s-head"><h2>' +
      title +
      '</h2>' +
      actorArt +
      '</header>'
    );
  }
  function affixLine(row, main = false) {
    const cls = main ? 's-affix s-affix-main' : 's-affix';
    return row?.value > 0
      ? `<div class="${cls}"><span>${esc(shortStats[row.stat])}</span><span>${esc(displayAffix(row))}</span></div>`
      : `<div class="${cls} s-unfilled" aria-hidden="true">—</div>`;
  }
  function artifactTile(piece, index) {
    const slot = slots[index];
    if (!piece || !equipped(piece)) {
      return `<li class="s-relic s-relic-empty" aria-label="${slot}，未装配"><span>未装配</span></li>`;
    }
    const setName = setById.get(piece.set)?.name;
    const knownSet = piece.set !== 'none' && setName;
    const entry = relicEntries[piece.set];
    const picture = entry?.pictures[index];
    const level = pieceLevel(piece);
    const name = knownSet ? relicSetShortName(setName) : '待选';
    const fullName = [slot, knownSet ? setName : '未选套装', entry?.names[index]].filter(Boolean).join(' · ');
    return `<li class="s-relic" aria-label="${esc(fullName)}">
      <div class="s-relic-heading" title="${esc(fullName)}"><div><strong>${esc(name)}</strong>
        <small>${knownSet || piece.level != null ? '+' + esc(level) : ''}</small></div>
        ${picture ? `<img loading="lazy" src="${esc(imageUrl(picture))}" alt="">` : ''}
      </div>
      ${affixLine(piece.main, true)}
      ${piece.subs.map((row) => affixLine(row)).join('')}
    </li>`;
  }
  function setCard(item) {
    const { w, artifactSummary } = equipment(item);
    const build = item.snapshot.a;
    const action = (cmd, label) =>
      btn(
        cmd,
        label,
        's-set-action',
        'data-id="' + item.id + '" aria-label="' + label + '：' + esc(item.name) + '"',
      );
    return `<article class="s-loadout-card" data-tone="${(item.id - 1) % 3}" aria-labelledby="saved-set-${item.id}">
      <header class="s-loadout-title"><h3 id="saved-set-${item.id}">${esc(item.name)}</h3>
        <div class="s-set-actions">${action('inspect', '查看')}${item.id === showcaseSetId ? action('copy', '用这套改装') : action('edit', '编辑') + action('copy', '复制')}</div>
      </header>
      <div class="s-loadout-weapon">${thumb(w)}<strong>${esc(w.name)}</strong>
        <small>Lv.${esc(build.weaponLevel)} · 精炼 ${esc(build.refinement)} 阶</small>
      </div>
      <div class="s-loadout-artifacts"><strong>圣遗物</strong><small>${esc(artifactSummary)}</small></div>
      <ul class="s-relics" aria-label="圣遗物">${slots.map((_, i) => artifactTile(build.artifacts[i], i)).join('')}</ul>
    </article>`;
  }
  function home() {
    const entries = shelf.length
      ? '<div class="s-loadouts">' + shelf.map(setCard).join('') + '</div>'
      : '<div class="s-empty"><strong>还没有保存的套装</strong>' + btn('examples', '试用两套示例') + '</div>';
    return (
      '<div class="s-back">' + btn('characters', '‹ 我的角色') + '</div>' +
      '<div class="s-content s-library-home"><header class="s-library-heading"><div><h2>我的套装</h2><small>已保存 · ' +
      shelf.length + ' 套</small></div>' +
      btn('new', '＋ 新建套装', 's-primary') +
      '</header>' +
      (notice ? '<p class="s-note" role="status">' + esc(notice) + '</p>' : '') +
      entries +
      '</div>'
    );
  }
  function suggestName() {
    let n = shelf.length + 1;
    while (shelf.some((s) => s.name === '套装' + n)) n++;
    return '套装' + n;
  }
  function stopEditor() {
    calculator?.destroy();
    calculator = null;
    q('.df-body').replaceChildren();
  }
  function openSet(source, mode, startOnDamage = false) {
    editingVersion = source?.version;
    const reading = mode === 'inspect';
    stopEditor();
    screen = reading ? 'inspect' : 'edit';
    editId = source && mode !== 'copy' && source.id !== showcaseSetId ? source.id : null;
    editName = editId ? source.name : suggestName();
    nameField.value = editName;
    q('[data-cmd="open-save"]').hidden = reading;
    q('[data-cmd="load"]').hidden = reading;
    q('[data-saved]').hidden = true;
    q('[data-cmd="leave"]').textContent = editorParent() === 'home' ? '‹ 我的套装' : '‹ 角色列表';
    const title = q('[data-read-title]');
    title.textContent = mode === 'copy' ? editName : source?.name || (trial?.original ? '改装草稿' : '当前配装');
    title.hidden = false;
    const actions = q('[data-read-actions]');
    actions.hidden = !reading;
    if (reading) for (const button of actions.querySelectorAll('button')) button.dataset.id = source.id;
    editor.hidden = false;
    view.hidden = true;
    window.scrollTo(0, 0);
    q('[data-error]').hidden = true;
    calculator = mountGanyuCalculator(q('#ganyu-calculator'), onArtifacts, imageUrl, apiUrl, {
      initial: source?.snapshot,
      managed: true,
      readOnly: reading, startOnDamage, hasOriginal: !!trial?.original, onDraftChange: rememberTrialEdit,
    });
    if (!reading) initial = JSON.stringify(calculator.snapshot());
  }
  async function saveEntry() {
    const name = nameField.value.trim(),
      snap = calculator.snapshot();
    const problem = !name
      ? '请填写套装名称。'
      : shelf.some((s) => s.id !== editId && s.name === name)
        ? '这个名称已在使用，请换一个。'
        : [...validateBuild(snap.a), ...validateEnemy(snap.enemy)][0];
    if (problem) {
      q('[data-name-error]').textContent = problem;
      q('[data-name-error]').hidden = false;
      return;
    }
    snap.a.name = name;
    if (!(await commit([{ id: editId, version: editId ? editingVersion : undefined, name, snapshot: snap }]))) return;
    const saved = shelf.find(r => r.name === name);
    editId = saved.id;
    editingVersion = saved.version;
    editName = nameField.value = name;
    initial = JSON.stringify(calculator.snapshot());
    saveSheet.close();
    q('[data-read-title]').textContent = name;
    q('[data-saved]').innerHTML = '已保存到「我的角色 · 甘雨」 ' + btn('home', '查看我的套装', 's-link');
    q('[data-saved]').hidden = false;
    if (trial) rememberTrialEdit();
    else if (routePage !== 'edit' || routeId !== editId) {
      // Canonicalize the URL while retaining the current editor and its damage tab.
      handoff = 'saved';
      navigate('edit', editId, true);
    }
  }
  function setSummary(r) {
    const gear = equipment(r);
    return (
      thumb(gear.w) +
      '<span><strong>' +
      esc(r.name) +
      '</strong><small>' +
      esc(gear.w.name + ' · ' + gear.artifactSummary) +
      '</small></span>'
    );
  }
  function selectRow(r, single) {
    return (
      '<label class="s-option cursor-interaction"><input type="' +
      (single ? 'radio' : 'checkbox') +
      '" name="' +
      (single ? 'base' : 'sets') +
      '" data-choice="' +
      (single ? 'base' : 'sets') +
      '" value="' +
      r.id +
      '" ' +
      ((single ? r.id === baseId : selected.includes(r.id)) ? 'checked' : '') +
      '>' +
      setSummary(r) +
      '</label>'
    );
  }
  function basePicker() {
    return (
      listTitle('选择底装') +
      '<details class="s-list s-base-picker"><summary class="s-option cursor-interaction"><span class="sr-only">选择底装，当前</span>' +
      setSummary(get(baseId)) +
      '</summary><div class="s-base-options" role="radiogroup" aria-label="已保存的套装">' +
      choices().map((r) => selectRow(r, true)).join('') +
      '</div></details>'
    );
  }
  function listTitle(txt) {
    return '<div class="s-section">' + txt + '</div>';
  }
  function buffField(control, value) {
    const attr = ' data-rank-buff="' + esc(control.key) + '"' + (control.locked ? ' disabled' : '');
    const label =
      '<span>' +
      esc(control.label) +
      (control.hint ? '<small>' + esc(control.hint) + '</small>' : '') +
      '</span>';
    if (control.max === 1 && !control.choices)
      return (
        '<label class="s-buff-switch">' +
        label +
        '<input type="checkbox"' +
        attr +
        (value ? ' checked' : '') +
        '></label>'
      );
    const field =
      control.max > 100
        ? '<input type="number" min="0" max="' +
          control.max +
          '" step="any" value="' +
          value +
          '"' +
          attr +
          '>'
        : '<select' +
          attr +
          '>' +
          Array.from({ length: control.max + 1 }, (_, i) =>
            opt(i, control.choices?.[i] ?? i + ' 层', value),
          ).join('') +
          '</select>';
    return '<label class="s-buff-field">' + label + field + '</label>';
  }
  function rankPartyFields(needs, reference, party) {
    if (!Object.values(needs).some(Boolean)) return '';
    const slots = elementSlots(reference.partyElements);
    const select = (key, label, choices, current) =>
      '<label class="s-buff-field"><span>' +
      label +
      '</span><select data-rank-party="' +
      key +
      '">' +
      choices.map(([v, l]) => opt(v, l, current)).join('') +
      '</select></label>';
    let fields = needs.elements
      ? '<div class="s-party-slots">' +
        slots
          .map((v, i) =>
            select(i, '队友 ' + (i + 1), [['', '无'], ...partyElementTypes.map((el) => [el, el])], v),
          )
          .join('') +
        '</div>'
      : '';
    if (needs.natlan)
      fields += select(
        'natlan',
        '同元素队友中的纳塔人数',
        Array.from({ length: party.same + 1 }, (_, i) => [i, i + ' 人']),
        party.chain - party.other,
      );
    if (needs.energy)
      fields +=
        '<label class="s-buff-field"><span>队友元素爆发能量上限之和</span><input data-rank-party="energy" type="number" min="0" max="300" step="1" value="' +
        party.energy +
        '"></label>';
    if (needs.moon)
      fields += select(
        'moon',
        '月兆等级',
        [
          [0, '无'],
          [1, '初辉'],
          [2, '满辉'],
        ],
        party.moon,
      );
    return '<fieldset class="s-party-buffs"><legend>队友条件 · 仅此武器</legend>' + fields + '</fieldset>';
  }
  function drawPassive(panel) {
    const {
      reference: ref,
      build,
      block,
      needs,
      party,
      values,
    } = weaponContext(get(baseId).snapshot, passiveKey, rankSettings[baseId]);
    const { weapon, refinement } = variants.get(passiveKey);
    const selected = Array.from({ length: weapon.maxRefinement }, (_, i) => rankKey(weapon.id, i + 1)).filter(
      (k) => rankItems.has(k),
    );
    const refField =
      selected.length > 1
        ? '<label class="s-passive-refine">设置被动的精炼<select aria-label="设置哪一项精炼" data-passive-refine>' +
          selected.map((k) => opt(k, '精' + variants.get(k).refinement, passiveKey)).join('') +
          '</select></label>'
        : '';
    const activeHits = buffValues(sharedBuffControls(build, ref.enemy), build.sharedBuffs);
    const effects = passiveBreakdown(weapon, refinement, values, party, null, !!activeHits.arrowHits).flatMap(
      (table) => {
        const row = table.rows[table.current];
        return row ? table.headers.map((header, i) => header + ' ' + row[i + 1]) : [];
      },
    );
    const outcome = block.note || effects.join(' · ');
    const passiveName = esc(weapon.passiveName || '被动说明');
    const summary = outcome ? '<p class="s-buff-outcome">' + esc(outcome) + '</p>' : '';
    const description =
      summary +
      '<p class="s-passive-desc"><b>' +
      passiveName +
      '</b> ' +
      esc(weapon.refinements[refinement - 1]) +
      '</p>';
    panel.innerHTML =
      refField +
      block.items.map((c) => buffField(c, values[c.key])).join('') +
      rankPartyFields(needs, ref, party) +
      description;
  }
  function changeRankPassive(el) {
    const {
      reference: ref,
      build,
      block,
      values,
    } = weaponContext(get(baseId).snapshot, passiveKey, rankSettings[baseId]);
    const prefs = (rankSettings[baseId] ??= {});
    const control = block.items.find((c) => c.key === el.dataset.rankBuff);
    if (control) {
      const value = el.type === 'checkbox' ? Number(el.checked) : Number(el.value);
      if (
        control.locked ||
        el.value === '' ||
        !el.validity.valid ||
        !Number.isFinite(value) ||
        value < 0 ||
        value > control.max
      ) {
        el.value = values[control.key];
        return;
      }
      const buffs = (prefs.buffs ??= {});
      const picks = (buffs[passiveKey] ??= {});
      const inherited = buffValues([block], ref.a.equipmentBuffs)[control.key];
      if (value === inherited) delete picks[control.key];
      else picks[control.key] = value;
      if (!Object.keys(picks).length) delete buffs[passiveKey];
    } else if (el.hasAttribute('data-rank-party')) {
      const key = el.dataset.rankParty;
      const parties = (prefs.weaponParties ??= {});
      const team = (parties[build.weaponId] ??= {});
      if (['0', '1', '2'].includes(key)) {
        if (el.value && !partyElementTypes.includes(el.value)) return;
        const slots = elementSlots(ref.partyElements);
        slots[Number(key)] = el.value;
        team.partyElements = slots;
        const same = slots.filter((s) => s === '冰').length;
        if (ref.partyTraits?.natlan > same) (team.partyTraits ??= {}).natlan = same;
      } else {
        if (!['energy', 'moon', 'natlan'].includes(key) || el.value === '' || !el.validity.valid) {
          el.value = ref.partyTraits?.[key] || 0;
          return;
        }
        (team.partyTraits ??= {})[key] = Number(el.value);
      }
    } else if (el.hasAttribute('data-passive-refine') && rankItems.has(el.value)) passiveKey = el.value;
    else return;
    const panel = el.closest('.s-passive-inline');
    updateChoices();
    const selector = control
      ? '[data-rank-buff="' + control.key + '"]'
      : el.hasAttribute('data-rank-party')
        ? '[data-rank-party="' + el.dataset.rankParty + '"]'
        : '[data-passive-refine]';
    panel.querySelector(selector)?.focus({ preventScroll: true });
    persist();
  }
  function bowPicker() {
    const ref = get(baseId).snapshot;
    const items = bows
      .map((w) => {
        const levels = Array.from({ length: w.maxRefinement }, (_, i) => {
          const level = i + 1,
            key = rankKey(w.id, level);
          return btn(
            'toggle-refinement',
            '<span>' + level + '</span>',
            's-level',
            'data-rank-key="' +
              key +
              '" aria-label="' +
              esc(w.name) +
              ' 精炼 ' +
              level +
              ' 阶" aria-pressed="' +
              rankItems.has(key) +
              '"',
          );
        }).join('');
        const { block, needs } = weaponContext(ref, rankKey(w.id, 1), rankSettings[baseId]);
        const panelId = 's-weapon-passive-' + w.id;
        const action =
          block.items.some((c) => !c.locked) || Object.values(needs).some(Boolean)
            ? btn(
                'open-passive',
                '被动状态',
                's-buff-link',
                'data-id="' +
                  w.id +
                  '" aria-label="' +
                  esc(w.name) +
                  '被动状态" aria-expanded="false" aria-controls="' +
                  panelId +
                  '"',
              )
            : '';
        const panel = action
          ? '<small class="s-bow-buff-note" data-buff-note="' +
            w.id +
            '" hidden></small><section class="s-passive-inline" id="' +
            panelId +
            '" aria-label="' +
            esc(w.name) +
            '被动设置" hidden></section>'
          : '';
        return (
          '<div class="s-bow" role="group" aria-label="' +
          esc(w.name) +
          '">' +
          thumb(w) +
          '<div class="s-bow-data"><div class="s-bow-name"><strong>' +
          esc(w.name) +
          '</strong>' +
          action +
          '</div><div class="s-levels"><small>精炼</small>' +
          levels +
          '</div></div>' +
          panel +
          '</div>'
        );
      })
      .join('');
    const entry =
      '<summary class="cursor-interaction"><span class="s-pick-art" aria-hidden="true"></span><span class="s-pick-title"><strong>选择对比武器</strong><small>武器与精炼均可多选</small></span><span class="s-pick-count" aria-live="polite" aria-atomic="true">已选 <b data-bow-count>' +
      rankItems.size +
      '</b> 项</span></summary>';
    return (
      '<details class="s-picker" ' +
      (pickerOpen ? 'open' : '') +
      '>' +
      entry +
      '<div class="s-picker-tools">' +
      btn('all-bows', '按默认精炼全选') +
      btn('no-bows', '清空') +
      '</div><div class="s-picks">' +
      items +
      '</div></details>'
    );
  }
  function field(label, key, options) {
    return (
      '<label class="s-filter">' +
      label +
      '<select class="cursor-interaction" data-field="' +
      key +
      '">' +
      options +
      '</select></label>'
    );
  }
  const hitLabels = [
    ['normal1', '一段普通攻击'],
    ['normal2', '二段普通攻击'],
    ['normal3', '三段普通攻击'],
    ['normal4', '四段普通攻击'],
    ['normal5', '五段普通攻击'],
    ['normal6', '六段普通攻击'],
    ['aimed', '瞄准射击'],
    ['charge1', '一段蓄力瞄准射击'],
    ['arrow', '霜华矢命中'],
    ['bloom', '霜华绽发'],
    ['plunge', '下坠期间伤害'],
    ['lowPlunge', '低空坠地冲击'],
    ['highPlunge', '高空坠地冲击'],
    ['skillCast', '冰莲施放'],
    ['skillBloom', '冰莲绽放'],
    ['burst', '冰棱伤害'],
  ];
  function filters() {
    const { a, enemy } = hitContext(get(baseId).snapshot, rankSettings[baseId]);
    const plan = artifactPlan();
    const planField = field(
      '圣遗物方案',
      'artifact-plan',
      Array.from(artifactPlans, ([k, n]) => opt(k, n, plan)).join(''),
    );
    let planHint = '';
    if (plan === 'balanced')
      planHint =
        '<p class="s-hit-hint s-balance-hint">保留双暴预算，各把武器按本项期望伤害配平。强化档位按原有词条估算。</p>';
    if (plan === 'equal-rate') {
      const target = rankSettings[baseId]?.targetCritBand;
      planHint =
        '<label class="s-filter">目标暴击率<span class="s-rate-entry"><input aria-label="目标暴击率" data-field="target-rate" type="number" inputmode="decimal" min="0" max="100" step="0.1" placeholder="自动匹配" value="' +
        (Number.isInteger(target) ? target / 10 : '') +
        '">%</span></label><p class="s-hit-hint s-balance-hint">只调配圣遗物和武器的双暴。达到目标暴击率后，剩余全部分给暴伤。留空时自动匹配接近 80% 的共同档位。</p>';
    }
    if (plan === 'equal-rate')
      planHint +=
        '<details class="s-ideal-rules"><summary>理想配平怎么算</summary><p>圣遗物主、副词条和武器副词条中的暴击率、暴伤按 1∶2 互换。其他词条固定，角色天赋、武器被动和套装效果按已选条件生效。</p></details>';
    const hitBlock = sharedBuffControls(a, enemy).find((block) => block.category === 'hit');
    const values = buffValues([hitBlock], a.sharedBuffs);
    const auraOptions = Object.entries(auras)
      .map(([key, label]) => opt(key, key === 'hydro' && enemy.freezeImmune ? '水附着' : label, enemy.aura))
      .join('');
    const toggle = (c) =>
      '<label class="s-rank-hit-toggle"><span>' +
      esc(c.label) +
      '</span><input type="checkbox" data-hit-buff="' +
      esc(c.key) +
      '"' +
      (values[c.key] ? ' checked' : '') +
      '></label>';
    const bloomAura = (c) => c.key === 'bloomPyro' || c.key === 'bloomElectro';
    const bloomField = hit === 'bloom' ? hitBlock.items.filter(bloomAura).map(toggle).join('') : '';
    const more =
      '<details class="s-hit-options"><summary>更多命中条件</summary>' +
      hitBlock.items
        .filter((c) => !bloomAura(c))
        .map(toggle)
        .join('') +
      '</details>';
    const icicle =
      hit === 'burst' && ['pyro', 'electro'].includes(enemy.aura)
        ? '<p class="s-hit-hint">冰棱按可附着冰元素的一枚计算</p>'
        : '';
    return (
      '<div class="s-fieldbox" data-rank-filters>' +
      planField +
      planHint +
      field('伤害项', 'hit', hitLabels.map(([k, n]) => opt(k, n, hit)).join('')) +
      field('命中前附着', 'aura', auraOptions) +
      bloomField +
      icicle +
      more +
      '</div>'
    );
  }
  function setup(isRank) {
    const minimum = isRank ? 1 : 2,
      available = choices().length >= minimum,
      caption = isRank ? '武器拉表' : '套装对比';
    let content = '';
    if (!available)
      content =
        '<div class="s-empty"><strong>' +
        (isRank ? '先保存一套配装作为底装' : '至少需要两套已保存的配装') +
        '</strong>' +
        btn('new', '新建套装') +
        (shelf.length === 1 && !isRank
          ? '　' + btn('copy', '复制已有套装', 's-link', 'data-id="' + shelf[0].id + '"')
          : '') +
        '</div>';
    else {
      if (isRank) content += basePicker() + bowPicker() + listTitle('拉表设置') + filters();
      else
        content +=
          listTitle('选择对比套装（2–' + compareLimit + ' 套）') +
          '<div class="s-list">' +
          choices().map((r) => selectRow(r, false)).join('') +
          '</div>';
      content +=
        '<p class="s-note" data-conditions></p>' +
        btn(isRank ? 'run-rank' : 'run-compare', '', 's-primary s-action', 'data-start');
      if (!isRank)
        content +=
          '<section class="s-inline-comparison" data-inline-comparison aria-label="对比结果" hidden></section>';
    }
    return header(caption, trial ? 'return-draft' : 'directory', trial ? '当前配装' : '角色列表') + '<div class="s-content">' + content + '</div>';
  }
  function updateChoices() {
    const start = q('[data-start]');
    if (!start) return;
    const rank = screen === 'rank',
      reference = get(rank ? baseId : selected[0]);
    if (!rank) {
      for (const input of view.querySelectorAll('[data-choice="sets"]')) {
        input.checked = selected.includes(Number(input.value));
        input.disabled = !input.checked && selected.length >= compareLimit;
      }
    }
    start.disabled = rank
      ? !reference || !rankItems.size
      : selected.length < 2 || selected.length > compareLimit;
    start.textContent =
      (rank ? '开始拉表' : '开始对比') + ' · ' + (rank ? rankItems.size + ' 项' : selected.length + ' 套');
    q('[data-conditions]').textContent = rank
      ? '角色、圣遗物和敌人沿用底装，武器统一按 90 级计算。'
      : reference
        ? '沿用「' + reference.name + '」的敌人和队友条件。每套保留自己的角色、装备与增益设置。'
        : '先勾选的套装作为基准，共用它的敌人和队友条件。';
    if (rank) {
      q('[data-bow-count]').textContent = rankItems.size;
      for (const button of view.querySelectorAll('[data-rank-key]'))
        button.setAttribute('aria-pressed', String(rankItems.has(button.dataset.rankKey)));
      const selectedWeapons = new Set([...rankItems].map((key) => variants.get(key).weapon.id));
      q('.s-pick-art').innerHTML = Array.from(selectedWeapons)
        .slice(0, 2)
        .map((id) => thumb(weaponById.get(id)))
        .join('');
      if (passiveKey && !rankItems.has(passiveKey)) {
        const weaponId = variants.get(passiveKey)?.weapon.id;
        passiveKey = [...rankItems].find((k) => variants.get(k).weapon.id === weaponId) || '';
      }
      const openId = variants.get(passiveKey)?.weapon.id;
      for (const button of view.querySelectorAll('[data-cmd="open-passive"]')) {
        const id = Number(button.dataset.id),
          panel = q('#' + button.getAttribute('aria-controls'));
        button.hidden = !selectedWeapons.has(id);
        button.setAttribute('aria-expanded', String(id === openId));
        panel.hidden = id !== openId;
        if (!panel.hidden) drawPassive(panel);
        else if (panel.childElementCount) panel.replaceChildren();
      }
      const summaries = new Map(),
        ref = reference.snapshot;
      for (const [key, picks] of Object.entries(rankSettings[baseId]?.buffs ?? {})) {
        if (!rankItems.has(key)) continue;
        const { build, block, values } = weaponContext(ref, key, rankSettings[baseId]);
        const changed = block.items.filter((c) => !c.locked && Object.hasOwn(picks, c.key));
        if (!changed.length) continue;
        const state = changed
          .map((c) => {
            const v = values[c.key];
            return (
              c.label +
              ' ' +
              (c.choices?.[v] ?? (c.max === 1 ? (v ? '开启' : '关闭') : v + (c.max > 100 ? '' : ' 层')))
            );
          })
          .join('、');
        const lines = summaries.get(build.weaponId) ?? [];
        lines.push('精' + build.refinement + ' · ' + state);
        summaries.set(build.weaponId, lines);
      }
      for (const el of view.querySelectorAll('[data-buff-note]')) {
        const lines = summaries.get(Number(el.dataset.buffNote));
        el.textContent = lines?.join('\n') ?? '';
        el.hidden = !lines || openId === Number(el.dataset.buffNote);
      }
    } else {
      start.hidden = comparisonStarted;
      const results = q('[data-inline-comparison]');
      results.hidden = !comparisonStarted || start.disabled;
      if (results.hidden) {
        results.replaceChildren();
        if (comparisonStarted) q('[data-conditions]').textContent = '选满两套后，这里会显示伤害对比。';
      } else {
        q('[data-conditions]').textContent =
          '敌人和队友条件沿用「' + reference.name + '」 · ' + reference.snapshot.enemy.level + ' 级敌人';
        const closed = [...results.querySelectorAll('[aria-expanded="false"]')].map((b) =>
          b.getAttribute('aria-controls'),
        );
        results.innerHTML = comparisonResults(reference);
        for (const id of closed) {
          const button = results.querySelector('[aria-controls="' + id + '"]'),
            rows = results.querySelector('#' + id);
          if (button && rows) {
            button.setAttribute('aria-expanded', 'false');
            rows.hidden = true;
          }
        }
      }
    }
  }
  const percentFormat = new Intl.NumberFormat('zh-CN', { style: 'percent', maximumFractionDigits: 1 });
  function shareText(share) {
    if (share === null) return '—';
    if (share > 0.9995 && share < 1) return '>99.9%';
    return percentFormat.format(share);
  }
  function balanceLine(row) {
    const damage = '<span data-crit-damage>本次暴击伤害 ' + percentFormat.format(row.critDamage) + '</span>';
    const rate = Math.round(row.rate * 1000 + 1e-8) / 10;
    const hit =
      rankOrder === 'critical'
        ? '<small class="s-single-hit">期望伤害：<b data-expected>' +
          fmt.format(row.expected) +
          '</b></small>'
        : '<small class="s-single-hit">暴击伤害：<b data-critical>' +
          fmt.format(row.critical) +
          '</b></small>';
    const stats =
      '<small class="s-balance-line"><span data-effective-rate="' +
      rate +
      '">本次暴击率 ' +
      rate +
      '%</span>' +
      damage +
      '</small>';
    return '<div class="s-rank-metrics">' + hit + stats + '</div>';
  }
  function chartDetail(row) {
    const name =
      '<span class="s-detail-name">' +
      esc(row.name) +
      '<small>第 ' +
      row.place +
      ' 名 · 精' +
      row.refinement +
      '</small></span>';
    const values =
      '<span class="s-detail-values"><strong>' +
      fmt.format(row.value) +
      '</strong><small>' +
      esc(shareText(row.share)) +
      '</small></span>';
    return thumb(row.weapon) + name + values + balanceLine(row);
  }
  function rankPlot(rows) {
    const selected = rows.find((row) => row.key === chartSelection) || rows[0];
    const start = Math.floor((selected.place - 1) / chartPageSize) * chartPageSize;
    const visible = rows.slice(start, start + chartPageSize);
    const range = 100 * (1 - rows[rows.length - 1].share);
    const step = chartKind === 'columns' ? 25 : ([2.5, 5, 10, 20, 25].find((n) => 4 * n >= range) ?? 25);
    const floor = 100 - 4 * step;
    const height = (share) => ((share * 100 - floor) / (100 - floor)) * 100;
    const tickPositions = [0, 25, 50, 75, 100];
    const ticks = tickPositions.map((_, i) => '<span>' + (floor + i * step) + '%</span>').join('');
    const coordinates = visible.map(
      (row, i) => ((i + 0.5) * 100) / visible.length + ',' + (100 - height(row.share)),
    );
    const line =
      chartKind === 'line'
        ? '<svg class="s-plot-line" preserveAspectRatio="none" viewBox="0 0 100 100" aria-hidden="true"><polyline points="' +
          coordinates.join(' ') +
          '" vector-effect="non-scaling-stroke" /></svg>'
        : '';
    const marks = visible
      .map((row) => {
        const label =
          '第' +
          row.place +
          '名，' +
          row.name +
          '，精' +
          row.refinement +
          '，' +
          rankMeasure() +
          ' ' +
          fmt.format(row.value) +
          '，相对榜首 ' +
          shareText(row.share);
        const glyph =
          '<i class="s-plot-glyph" aria-hidden="true"></i><span class="s-plot-label" aria-hidden="true">' +
          thumb(row.weapon) +
          '<span>' +
          row.place +
          '</span></span>';
        return btn(
          'chart-point',
          glyph,
          's-plot-mark',
          'data-ranked="' +
            row.key +
            '" data-share="' +
            row.share +
            '" data-place="' +
            row.place +
            '" style="--mark-height:' +
            height(row.share) +
            '%" aria-pressed="' +
            (row === selected) +
            '" aria-label="' +
            esc(label) +
            '"',
        );
      })
      .join('');
    const toggles = ['line', 'columns']
      .map((kind) =>
        btn(
          'chart-kind',
          kind === 'line' ? '折线' : '柱状',
          's-kind',
          'data-kind="' + kind + '" aria-pressed="' + (kind === chartKind) + '"',
        ),
      )
      .join('');
    const pager =
      rows.length > chartPageSize
        ? '<div class="s-plot-pages">' +
          btn(
            'chart-page',
            '‹',
            's-page',
            'data-step="-1" aria-label="上一组排名" ' + (start === 0 ? 'disabled' : ''),
          ) +
          '<span>第 ' +
          (start + 1) +
          '–' +
          (start + visible.length) +
          ' 名 / 共 ' +
          rows.length +
          ' 项</span>' +
          btn(
            'chart-page',
            '›',
            's-page',
            'data-step="1" aria-label="下一组排名" ' +
              (start + visible.length >= rows.length ? 'disabled' : ''),
          ) +
          '</div>'
        : '';
    const gridLines = tickPositions
      .map((y) => '<i class="s-grid-line" style="bottom:' + y + '%" aria-hidden="true"></i>')
      .join('');
    const graph =
      rows[0].share === null
        ? '<p class="s-note">最高伤害为 0，无法计算相对百分比。</p><div class="s-plot-grid s-empty-plot" style="--slots:' +
          visible.length +
          '">' +
          marks +
          '</div>'
        : '<div class="s-plot-heading"><div role="group" aria-label="图表类型">' +
          toggles +
          '</div></div><div class="s-coordinate"><div class="s-y-labels" aria-hidden="true">' +
          ticks +
          '</div><div class="s-plot-grid" data-shape="' +
          chartKind +
          '" style="--slots:' +
          visible.length +
          '">' +
          gridLines +
          line +
          marks +
          '</div><span class="s-x-title">排名</span></div>';
    return (
      '<figure class="s-rank-plot" aria-label="武器' +
      rankMeasure() +
      '排名图">' +
      graph +
      '<figcaption class="s-point-detail" aria-live="polite" aria-atomic="true">' +
      chartDetail(selected) +
      '</figcaption>' +
      pager +
      '</figure>'
    );
  }
  function rankList(ranked) {
    const rows = ranked
      .map((r) => {
        const place = '<small class="s-rank-place" aria-label="第' + r.place + '名">' + r.place + '</small>';
        const bar =
          '<span class="s-row-share"><i class="s-share-track" aria-hidden="true"><i style="width:' +
          (r.share ?? 0) * 100 +
          '%"></i></i><span>' +
          esc(shareText(r.share)) +
          '</span></span>';
        const icon = '<span class="s-rank-portrait">' + thumb(r.weapon) + '</span>';
        const top =
          '<div class="s-rank-headline"><span>' +
          esc(r.name) +
          ' <small>精' +
          r.refinement +
          '</small></span><strong>' +
          fmt.format(r.value) +
          '</strong></div>';
        return (
          '<li data-ranked="' +
          r.key +
          '" data-share="' +
          (r.share ?? '') +
          '">' +
          place +
          icon +
          '<div>' +
          top +
          bar +
          balanceLine(r) +
          '</div></li>'
        );
      })
      .join('');
    const zeroNote =
      ranked[0].share === null ? '<p class="s-note">最高伤害为 0，无法计算相对百分比。</p>' : '';
    return (
      zeroNote +
      '<ol role="list" class="s-rank-sheet s-rank-list" aria-label="武器' +
      rankMeasure() +
      '排名">' +
      rows +
      '</ol>'
    );
  }
  function rankBody() {
    return rankView === 'chart' ? rankPlot(rankedRows) : rankList(rankedRows);
  }
  function compareHit(item, models) {
    const rows = models.map((model) => model.rows.get(item.id));
    const element = rows.find(Boolean)?.element;
    function line(isReaction) {
      const label = isReaction ? '超导伤害 <small>无法暴击</small>' : esc(item.label);
      const cells = rows
        .map((row, i) => {
          let expected = '—',
            crit = '—';
          if (row) {
            if (!isReaction) {
              expected = fmt.format(row.expected - row.reactionDamage);
              crit = fmt.format(row.crit - row.reactionDamage);
            } else if (row.reaction.startsWith('superconduct')) expected = fmt.format(row.reactionDamage);
          }
          return (
            '<td data-model="' +
            models[i].id +
            '" data-expected="' +
            expected +
            '" data-crit="' +
            crit +
            '">' +
            (compareMetric === 'crit' ? crit : expected) +
            '</td>'
          );
        })
        .join('');
      return (
        '<tr ' +
        (isReaction ? 'data-reaction' : 'data-hit') +
        '="' +
        esc(item.id) +
        '" data-element="' +
        (isReaction ? 'cryo' : esc(element)) +
        '"><th scope="row">' +
        label +
        '</th>' +
        cells +
        '</tr>'
      );
    }
    let block = line(false);
    if (rows.some((row) => row?.reaction.startsWith('superconduct'))) block += line(true);
    return block;
  }
  function compareAll(reference) {
    const party = equipmentParty(reference),
      extras = new Map();
    const models = selected.map((id) => {
      const record = get(id),
        rows = damageRows(record.snapshot.a, reference, party);
      for (const row of rows)
        if (row.group === '装备附加伤害') extras.set(row.id, { id: row.id, label: row.name });
      return { id, name: record.name, rows: new Map(rows.map((row) => [row.id, row])) };
    });
    const groups = [...damageTalents];
    if (extras.size) groups.push({ group: '装备附加伤害', title: '单次触发', rows: [...extras.values()] });
    const columns = models.map((model) => '<th scope="col">' + esc(model.name) + '</th>').join('');
    return groups
      .map((group, i) => {
        const id = 'sets-hit-group-' + i;
        return (
          '<section class="s-damage-group"><table class="s-matrix" data-columns="' +
          models.length +
          '" aria-label="' +
          esc(group.group) +
          '伤害对比"><colgroup><col class="s-attack-col">' +
          models.map(() => '<col>').join('') +
          '</colgroup><thead><tr><th scope="col">' +
          btn(
            'toggle-hits',
            '<span>' + esc(group.group) + '</span>',
            's-group-toggle',
            'aria-expanded="true" aria-controls="' + id + '"',
          ) +
          '</th>' +
          columns +
          '</tr></thead>' +
          '<tbody id="' +
          id +
          '">' +
          group.rows.map((item) => compareHit(item, models)).join('') +
          '</tbody></table></section>'
        );
      })
      .join('');
  }
  function comparisonResults(reference) {
    let body;
    try {
      body = compareAll(reference.snapshot);
    } catch (e) {
      body = '<p class="s-error" role="alert">' + esc(e.message) + '</p>';
    }
    return (
      '<div class="s-comparison-heading"><h3>对比结果</h3><select class="cursor-interaction" aria-label="伤害显示" data-field="compare-metric">' +
      opt('expected', '期望伤害', compareMetric) +
      opt('crit', '暴击伤害', compareMetric) +
      '</select></div>' +
      body
    );
  }
  function rankResults() {
    const ref = get(baseId);
    let body,
      reactionNote = '';
    try {
      const { rows, target, omitted } = weaponRanking(
        ref.snapshot,
        rankItems,
        hit,
        artifactPlan(),
        rankSettings[baseId],
      );
      damageEntries = rows;
      rankedRows = orderDamageEntries(damageEntries, rankOrder);
      if (rows.length && hitContext(ref.snapshot, rankSettings[baseId]).enemy.aura === 'pyro') {
        const melted = rankedRows.filter((row) => row.reaction === 'melt').length;
        reactionNote =
          melted === rankedRows.length ? '本项触发融化' : melted ? melted + ' 项触发融化' : '本项未触发融化';
      }
      const switches = Array.from(rankViews, ([key, title]) =>
        btn(
          'rank-view',
          title,
          's-view-choice',
          'data-mode="' + key + '" aria-pressed="' + (rankView === key) + '" aria-controls="s-rank-output"',
        ),
      ).join('');
      const orders = Array.from(rankOrders, ([key, title]) =>
        btn(
          'rank-order',
          title,
          's-order-choice',
          'data-order="' + key + '" aria-pressed="' + (rankOrder === key) + '" aria-controls="s-rank-output"',
        ),
      ).join('');
      body = reactionNote ? '<p class="s-note">' + reactionNote + '</p>' : '';
      if (artifactPlan() === 'equal-rate' && target === null) {
        body +=
          '<p class="s-note" role="status">找不到所有已选项都能达到的暴击率。可调整武器选择，或输入目标查看能对齐的项。</p>';
      }
      if (rows.length)
        body +=
          '<div class="s-rank-toolbar"><div class="s-rank-orders" role="group" aria-label="排行口径">' +
          orders +
          '</div><div class="s-view-switch" role="group" aria-label="排名展示方式">' +
          switches +
          '</div></div><div id="s-rank-output">' +
          rankBody() +
          '</div>';
      if (omitted.length) {
        const unavailable = omitted
          .map(({ weapon, refinement, nearest, min, max }) => {
            const reach =
              nearest !== null
                ? '最近可达 ' + nearest / 10 + '%'
                : min === max
                  ? '仅可达 ' + min / 10 + '%'
                  : '最低 ' + min / 10 + '% · 最高 ' + max / 10 + '%';
            return (
              '<li>' +
              thumb(weapon) +
              '<span>' +
              esc(weapon.name) +
              ' <small>精' +
              refinement +
              '</small></span><small>' +
              reach +
              '</small></li>'
            );
          })
          .join('');
        body +=
          '<details class="s-unmatched"' +
          (rows.length ? '' : ' open') +
          '><summary>未对齐 · ' +
          omitted.length +
          ' 项</summary><ul>' +
          unavailable +
          '</ul></details>';
      }
    } catch (e) {
      body = '<p class="s-error" role="alert">' + esc(e.message) + '</p>';
    }
    return (
      header('武器排名', 'rank', '调整拉表条件') +
      '<div class="s-content">' +
      filters() +
      body +
      btn('rank', '调整拉表条件', 's-secondary s-action') +
      '</div>'
    );
  }
  function render() {
    if (screen === 'edit' || screen === 'inspect') return;
    editor.hidden = true;
    view.hidden = false;
    view.innerHTML =
      screen === 'home'
        ? home()
        : screen === 'compare' || screen === 'rank'
          ? setup(screen === 'rank')
          : rankResults();
    updateChoices();
  }
  function show(page, id, session) {
    const key = [page, id, session].join('/');
    if (key === activeLocation) return;
    const lastTrial = trial;
    const nextTrial = isTrial(page) ? sessions.read(session) : null;
    if (isTrial(page) && !nextTrial) {
      navigate(page === 'trial-compare' ? 'compare' : page.startsWith('trial-rank') ? 'rank' : 'new', undefined, true);
      return;
    }
    const keepEditor = handoff === 'saved' && page === 'edit' && id === editId && calculator;
    if (loadSheet.open) loadSheet.close();
    if (saveSheet.open) saveSheet.close();
    handoff = null;
    activeLocation = key;
    routePage = page;
    routeId = id;
    trial = nextTrial;
    transient = [];
    if (trial && page !== 'trial-edit') {
      transient = [{ ...trial.current, id: -1, name: trial.current.name || (trial.original ? '改装后' : '当前配装') }];
      if (page === 'trial-compare' && trial.original)
        transient.unshift({ ...trial.original, id: -2, name: trial.original.name || '原套装' });
    }
    if (lastTrial !== trial || transient.length) restorePreferences();
    const source = get(id);
    if (['inspect','edit','copy'].includes(page) && !source) { navigate('home', undefined, true); return; }
    q('[data-save-error]').hidden = true;
    onScreen(page);
    if (keepEditor) return;
    if (['new','library-new','edit','copy','inspect','trial-edit'].includes(page)) {
      const returning = lastTrial?.sourceLocation === key ? lastTrial.source : null;
      const record = trial?.current || returning || source;
      openSet(record, page, trial ? trial.damage : !!returning);
      if (returning && lastTrial.sourceDirty) initial = '';
      return;
    }
    passiveKey = '';
    if (calculator) stopEditor();
    screen = ({'trial-compare':'compare','trial-rank':'rank','trial-ranking':'rank-result'})[page] || page;
    if (!get(baseId)) baseId = transient[0]?.id ?? shelf[0]?.id ?? null;
    if (screen === 'rank-result' && (!get(baseId) || !rankItems.size)) {
      navigate(trial ? 'trial-rank' : 'rank', undefined, true, trial?.key); return;
    }
    if (!['home','compare','rank','rank-result'].includes(screen)) { navigate('new', undefined, true); return; }
    if (screen !== 'home') notice = '';
    render();
    window.scrollTo(0, 0);
  }
  listen('click', async (e) => {
    const button = e.target.closest('[data-cmd]');
    if (!button || button.disabled) return;
    const cmd = button.dataset.cmd,
      id = Number(button.dataset.id);
    if (cmd === 'stay' || cmd === 'discard') {
      pop.close();
      pendingLeave?.(cmd === 'discard');
      return;
    }
    if (saving) return;
    if (cmd === 'open-save') {
      nameField.value = editName;
      q('[data-name-error]').hidden = true;
      saveSheet.showModal();
      nameField.focus(); nameField.select();
    } else if (cmd === 'close-sheet') button.closest('dialog')?.close();
    else if (cmd === 'load') {
      q('[data-load-list]').innerHTML = shelf.length
        ? shelf.map(r => btn('load-one', setSummary(r), 's-load-row', 'data-id="'+r.id+'"')).join('')
        : '<p class="s-note">还没有保存的套装。</p>';
      loadSheet.showModal();
    } else if (cmd === 'load-one' && get(id)) {
      loadSheet.close();
      if (routePage === 'edit' && routeId === id) { if (await canLeave()) openSet(get(id), 'edit'); }
      else navigate('edit', id);
    } else if (cmd === 'remix') openTrial('trial-edit');
    else if (cmd === 'compare-current' && trial?.original) openTrial('trial-compare');
    else if (cmd === 'rank-current') openTrial('trial-rank');
    else if (cmd === 'return-draft' && trial) navigate('trial-edit', undefined, false, trial.key);
    else if (cmd === 'new') navigate(screen === 'home' ? 'library-new' : 'new');
    else if (cmd === 'examples') {
      if (
        !shelf.length &&
        (await commit([15502, 15511].map((w, i) => ({ name: '套装' + (i + 1), snapshot: sample(w) }))))
      )
        render();
    } else if (['inspect', 'edit', 'copy'].includes(cmd) && get(id)) navigate(cmd, id);
    else if (cmd === 'save' && screen === 'edit') await saveEntry();
    else if (cmd === 'leave') navigate(editorParent());
    else if (cmd === 'open-passive') {
      const first = Array.from(rankItems)
        .filter((k) => variants.get(k).weapon.id === id)
        .sort()[0];
      if (!first) return;
      passiveKey = button.getAttribute('aria-expanded') === 'true' ? '' : first;
      updateChoices();
      if (passiveKey) {
        const list = button.closest('.s-picks'),
          offset = button.closest('.s-bow').getBoundingClientRect().top - list.getBoundingClientRect().top;
        if (offset < 0 || offset > list.clientHeight * 0.35) list.scrollTop += offset;
      }
    } else if (cmd === 'toggle-refinement' || cmd === 'all-bows' || cmd === 'no-bows') {
      if (cmd === 'no-bows') rankItems.clear();
      else if (cmd === 'all-bows') for (const w of bows) rankItems.add(defaultRankKey(w));
      else {
        const key = button.dataset.rankKey;
        if (!variants.has(key)) return;
        if (rankItems.has(key)) rankItems.delete(key);
        else rankItems.add(key);
      }
      updateChoices();
      persist();
    } else if (cmd === 'chart-point') {
      const row = rankedRows[Number(button.dataset.place) - 1];
      chartSelection = row.key;
      for (const mark of view.querySelectorAll('.s-plot-mark'))
        mark.setAttribute('aria-pressed', String(mark === button));
      q('.s-point-detail').innerHTML = chartDetail(row);
      persist();
    } else if (cmd === 'chart-kind' || cmd === 'chart-page') {
      if (cmd === 'chart-kind') chartKind = button.dataset.kind;
      else {
        const first = Number(q('.s-plot-mark').dataset.place) - 1;
        chartSelection = rankedRows[first + Number(button.dataset.step) * chartPageSize].key;
      }
      q('#s-rank-output').innerHTML = rankPlot(rankedRows);
      const focus =
        cmd === 'chart-kind' ? q('.s-kind[aria-pressed="true"]') : q('.s-plot-mark[aria-pressed="true"]');
      focus.focus({ preventScroll: true });
      persist();
    } else if (cmd === 'rank-order' && rankOrders.has(button.dataset.order)) {
      if (rankOrder === button.dataset.order) return;
      rankOrder = button.dataset.order;
      rankedRows = orderDamageEntries(damageEntries, rankOrder);
      for (const choice of view.querySelectorAll('.s-order-choice'))
        choice.setAttribute('aria-pressed', String(choice === button));
      q('#s-rank-output').innerHTML = rankBody();
      persist();
    } else if (cmd === 'rank-view' && rankViews.has(button.dataset.mode)) {
      if (rankView === button.dataset.mode) return;
      rankView = button.dataset.mode;
      for (const choice of view.querySelectorAll('.s-view-choice'))
        choice.setAttribute('aria-pressed', String(choice.dataset.mode === rankView));
      q('#s-rank-output').innerHTML = rankBody();
      persist();
    } else if (cmd === 'toggle-hits') {
      const rows = q('#' + button.getAttribute('aria-controls'));
      rows.hidden = !rows.hidden;
      button.setAttribute('aria-expanded', String(!rows.hidden));
    } else if (cmd === 'run-compare' && selected.length >= 2 && selected.length <= compareLimit) {
      comparisonStarted = true;
      updateChoices();
      q('[data-field="compare-metric"]').focus({ preventScroll: true });
      persist();
    } else if (cmd === 'run-rank' && get(baseId) && rankItems.size) {
      persist();
      navigate(trial ? 'trial-ranking' : 'rank-result', undefined, false, trial?.key);
    } else if (['directory', 'characters', 'home', 'compare', 'rank'].includes(cmd)) {
      notice = '';
      if (cmd === 'rank' && trial) navigate('trial-rank', undefined, false, trial.key);
      else navigate(cmd);
    }
  });
  listen('change', (e) => {
    const el = e.target;
    if (el.closest('.s-passive-inline')) {
      changeRankPassive(el);
      return;
    }
    if (el.dataset.choice) {
      const id = Number(el.value);
      if (el.dataset.choice === 'sets')
        selected = el.checked
          ? [...new Set([...selected, id])].slice(0, compareLimit)
          : selected.filter((i) => i !== id);
      else if (el.dataset.choice === 'base') {
        baseId = id;
        passiveKey = '';
        render();
        q('.s-base-picker>summary').focus({ preventScroll: true });
        persist();
        return;
      }
      updateChoices();
      persist();
    } else if (el.dataset.field === 'compare-metric') {
      compareMetric = el.value === 'crit' ? 'crit' : 'expected';
      for (const cell of view.querySelectorAll('.s-matrix td[data-model]'))
        cell.textContent = cell.dataset[compareMetric];
      persist();
    } else if (el.closest('[data-rank-filters]')) {
      const expanded = q('.s-hit-options').open;
      const key = el.dataset.field,
        buff = el.dataset.hitBuff;
      if (key === 'hit') hit = el.value;
      else if (key === 'artifact-plan' && artifactPlans.has(el.value))
        (rankSettings[baseId] ??= {}).artifactPlan = el.value;
      else if (key === 'target-rate') {
        if (!el.validity.valid) {
          el.reportValidity();
          return;
        }
        const prefs = (rankSettings[baseId] ??= {});
        if (el.value === '') delete prefs.targetCritBand;
        else prefs.targetCritBand = Math.round(el.valueAsNumber * 10);
      } else {
        const prefs = (rankSettings[baseId] ??= {});
        const conditions = (prefs.hitConditions ??= {});
        if (key === 'aura' && Object.hasOwn(auras, el.value)) conditions.aura = el.value;
        else if (buff) (conditions.buffs ??= {})[buff] = Number(el.checked);
        else return;
      }
      if (screen === 'rank-result') render();
      else {
        q('[data-rank-filters]').outerHTML = filters();
        updateChoices();
      }
      q('.s-hit-options').open = expanded;
      q(buff ? '[data-hit-buff="' + buff + '"]' : '[data-field="' + key + '"]')?.focus({
        preventScroll: true,
      });
      persist();
    }
  });
  listen(
    'toggle',
    (e) => {
      if (e.target.matches?.('.s-picker')) pickerOpen = e.target.open;
    },
    true,
  );

  const preferenceKey = 'teyvat.ganyu.ranking.v1.' + owner;
  function persist() {
    try {
      const prefs = {
        selected,
        baseId,
        hit,
        rankItems: [...rankItems],
        rankSettings,
        rankView,
        rankOrder,
        chartKind,
        chartSelection,
        compareMetric,
        comparisonStarted,
      };
      if (trial) {
        trial.preferences = prefs;
        sessions.write(trial);
      }
      else localStorage.setItem(preferenceKey, JSON.stringify(prefs));
    } catch {
      /* The calculation still works when preferences cannot be stored. */
    }
  }
  function restorePreferences() {
    let defaults = {};
    try { defaults = JSON.parse(localStorage.getItem(preferenceKey)) || {}; }
    catch { /* An in-memory trial can still use its own settings. */ }
    const x = trial ? { ...defaults, ...trial.preferences } : defaults;
    rankItems = new Set(initialRankKeys); rankView = 'list'; rankOrder = 'expected'; hit = 'bloom';
    selected = Array.isArray(x.selected)
      ? [...new Set(x.selected)].filter(id => get(id) || (id === -2 && trial?.original)).slice(0, compareLimit)
      : [];
    baseId = get(trial ? trial.preferences.baseId : x.baseId)?.id ?? transient.find(r => r.id === -1)?.id ?? shelf[0]?.id ?? null;
    if (Array.isArray(x.rankItems)) rankItems = new Set(x.rankItems.filter((key) => variants.has(key)));
    rankSettings = Object.fromEntries(
      choices()
        .filter((r) => x.rankSettings?.[r.id] && typeof x.rankSettings[r.id] === 'object')
        .map((r) => [r.id, x.rankSettings[r.id]]),
    );
    if (rankViews.has(x.rankView)) rankView = x.rankView;
    if (rankOrders.has(x.rankOrder)) rankOrder = x.rankOrder;
    if (hitLabels.some(([key]) => key === x.hit)) hit = x.hit;
    compareMetric = x.compareMetric === 'crit' ? 'crit' : 'expected';
    comparisonStarted = x.comparisonStarted === true;
    chartKind = x.chartKind === 'columns' ? 'columns' : 'line';
    chartSelection = variants.has(x.chartSelection) ? x.chartSelection : '';
  }
  async function commit(changes) {
    saving = true;
    const save = q('[data-cmd="save"]');
    save.disabled = true;
    q('[data-save-error]').hidden = true;
    try {
      const updated = await loadoutLibrary(owner, changes);
      if (events.signal.aborted) return false;
      records = updated;
      shelf = withShowcase(records);
      return true;
    } catch (error) {
      if (!events.signal.aborted) {
        const message = q('[data-save-error]');
        message.textContent = error.message;
        message.hidden = false;
        if (saveSheet.open) {
          q('[data-name-error]').textContent = error.message;
          q('[data-name-error]').hidden = false;
        }
      }
      return false;
    } finally {
      saving = false;
      save.disabled = false;
    }
  }
  // Reload records changed in another tab without interrupting an open draft.
  window.addEventListener(
    'focus',
    async () => {
      if (events.signal.aborted || saving) return;
      try {
        const updated = await loadoutLibrary(owner);
        if (events.signal.aborted || saving) return;
        const different =
          updated.length !== records.length ||
          updated.some((item, i) => item.version !== records[i]?.version || item.id !== records[i]?.id);
        if (!different) return;
        records = updated;
        shelf = withShowcase(records);
        if (!get(baseId)) baseId = shelf[0]?.id ?? null;
        if (screen !== 'edit' && screen !== 'inspect') render();
      } catch {
        /* Keep the last successful read. Save failures are reported by commit. */
      }
    },
    { signal: events.signal },
  );
  function canLeave(nextPage, session) {
    if (saving) return false;
    if (handoff === 'saved' && nextPage === 'edit') return true;
    if (isTrial(nextPage) && session && (session === handoff || session === trial?.key)) return true;
    if (
      screen !== 'edit' ||
      !calculator ||
      initial === JSON.stringify(calculator.snapshot())
    )
      return true;
    if (pendingLeave) return false;
    pop.showModal();
    return new Promise((resolve) => {
      pendingLeave = (value) => {
        pendingLeave = null;
        resolve(value);
      };
    });
  }
  pop.addEventListener('cancel', () => pendingLeave?.(false), { signal: events.signal });
  restorePreferences();
  return {
    show,
    canLeave,
    updateShowcase(record) {
      showcase = record;
      shelf = withShowcase(records);
      if (!get(baseId)) baseId = shelf[0]?.id ?? null;
      selected = selected.filter(id => get(id));
      if (screen === 'rank-result' && !get(baseId)) {
        navigate(trial ? 'trial-rank' : 'rank', undefined, true, trial?.key);
        return;
      }
      if (screen !== 'edit' && screen !== 'inspect') render();
    },
    applyArtifacts(pieces) {
      if (screen === 'edit') calculator?.applyArtifacts(pieces);
    },
    destroy() {
      events.abort();
      pendingLeave?.(false);
      if (pop.open) pop.close();
      if (saveSheet.open) saveSheet.close();
      if (loadSheet.open) loadSheet.close();
      q('[data-load-list]').replaceChildren();
      stopEditor();
    },
  };
}
