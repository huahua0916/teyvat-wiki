import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { after, test } from 'node:test';
import { Window } from 'happy-dom';
import { loadoutPanel, loadoutProfile, newLoadout } from '../app/calculator/loadout.ts';
import catalog from '../app/data/catalog.json' with { type: 'json' };
import { compareCatalogEntries, defaultCatalogSort } from '../app/utils/catalog-sort.ts';
import { sets, defaultBuild, demoArtifacts } from '../app/calculator/engine.ts';
import { showcaseLoadout } from '../app/calculator/ganyu/showcase-build.js';

const window = new Window({ url: 'http://localhost/' });
for (const key of ['window', 'document', 'SVGElement', 'HTMLElement', 'Element', 'Event', 'AbortController']) {
  globalThis[key] = window[key];
}
// The calculator keeps native selects as the source of truth. Only replace
// their Vue presentation component, which Node cannot import from an SFC.
const hooks = registerHooks({
  load(url, context, next) {
    if (!url.endsWith('/components/AppSelect.vue')) return next(url, context);
    return { shortCircuit: true, format: 'module', source: "import { h } from 'vue'; export default () => h('button')" };
  },
});
const { mountGanyuCalculator } = await import('../app/calculator/ganyu/calculator.js');
hooks.deregister();
after(() => window.happyDOM.close());

const profile = loadoutProfile('10000046');
function mount(t, initial, overrides = {}) {
  const root = document.createElement('div');
  root.innerHTML = '<div class="df-body"></div>';
  document.body.appendChild(root);
  const editor = mountGanyuCalculator(root, () => '', { profile, initial, managed: true, ...overrides });
  t.after(() => {
    editor.destroy();
    root.remove();
  });
  const act = id => root.querySelector('[data-act="' + id + '"]').click();
  const toggle = key => root.querySelector('[data-key="' + key + '"]').click();
  const text = selector => root.querySelector(selector).textContent;
  return { root, editor, act, toggle, text };
}

test('single set opens on damage with one fold and a read-only panel', t => {
  const initial = {a:{...defaultBuild(), artifacts:demoArtifacts()}};
  const {root, text, act} = mount(t, initial, {
    profile:loadoutProfile('10000037','calculator'), readOnly:true, startOnDamage:true,
  });
  assert.equal(text('.fw-nav'), '面板伤害');
  assert.equal(root.querySelector('[data-charged-total]'), null);
  for (const id of ['arrow', 'bloom']) assert.ok(root.querySelector('[data-damage-row="' + id + '"]'));
  assert.equal(root.querySelector('#yh-normal').hidden, true);
  act('toggle-other');
  for (const key of ['normal','aimed','plunge']) assert.equal(root.querySelector('#yh-'+key).hidden, false);
  act('open-build');
  assert.doesNotMatch(root.textContent, /武器拉表|更换|UID 导入|切换角色/);
  assert.match(root.textContent, /基础加成总值/);
  act('result');
  assert.match(text('.yh-hits'), /霜华绽发/);
});

test('the editor is scoped to one character and UID', t => {
  const profile = loadoutProfile('10000060');
  const { root, text } = mount(t, undefined, { profile });
  assert.equal(root.querySelectorAll('.pf-role img').length, 1);
  assert.equal(text('.pf-role h3'), profile.character.name);
  assert.equal(root.querySelector('[data-act="uid-open"], [data-act="switch-character"]'), null);
  assert.match(text('.pf-role'), /元素 · /);
});

test('the same panel arithmetic remains visible for imports, team effects and combat conditions', t => {
  const panel = loadoutPanel(profile, newLoadout(profile), { partyElements: ['水', '水', '岩'] }).panel;
  const gear = {
    uid: '100000000', at: '2026-12-22', level: 90, ascension: 6, con: 0, talents: [10, 10, 10],
    weaponId: 13501, weaponLevel: 90, weaponAscension: 6, refine: 1, artifacts: Array(5).fill(null), panel,
  };
  const imported = showcaseLoadout(gear, profile).snapshot;
  const edit = mount(t, imported);
  assert.equal(edit.root.querySelector('.fw-nav'), null);
  const assertTable = view => {
    assert.equal(view.text('.pf-stat-legend'), '基础加成总值');
    assert.equal(view.root.querySelectorAll('#pf-stat-summary [data-panel-base]').length, 8);
    assert.equal(view.root.querySelectorAll('#pf-stat-summary [data-panel-bonus]').length, 8);
    assert.doesNotMatch(view.text('.pf-panel'), /对照展柜|展柜原值|单人配装|变化/);
  };
  assertTable(edit);
  const hp = edit.text('[data-panel-stat="hp"]');
  edit.act('preset-0');
  assertTable(edit);
  assert.notEqual(edit.text('[data-panel-stat="hp"]'), hp);
  assert.match(edit.text('.lp-team .lp-changes'), /队伍带来的变化/);
  edit.toggle('trigger-low');
  assertTable(edit);
  assert.match(edit.text('.lp-mode'), /组队实战/);
  assert.match(edit.text('.lp-conditions .lp-changes'), /实战条件带来的变化/);
  edit.toggle('team-enabled');
  const snapshot = edit.editor.snapshot();
  assert.equal(snapshot.teamEnabled, false);
  assert.deepEqual(snapshot.partyElements, []);
  assert.deepEqual(snapshot.inactiveParty.partyElements, ['水', '水', '岩']);
  assert.deepEqual(snapshot.a.showcase.panel, panel);
  const other = mount(t, snapshot);
  assert.equal(other.root.querySelector('[data-key="trigger-low"]').checked, true);
  assert.equal(other.root.querySelector('[data-key="team-enabled"]').checked, false);
  other.toggle('team-enabled');
  other.act('reset-battle');
  const saved = other.editor.snapshot();
  delete saved.a.showcase.panel.em;
  const read = mount(t, saved, { readOnly: true });
  assert.equal(read.root.querySelector('[data-key="team-enabled"]'), null);
  assert.equal(read.root.querySelector('[data-act="pick-bundle"]'), null);
  assertTable(read);
});

test('both artifact pickers use the archive order and substats are visible without toggling', t => {
  const { root, act } = mount(t);
  const order = catalog.entries.filter(c => c.kind === 'artifacts' && !c.hidden)
    .sort((a, b) => compareCatalogEntries(a, b, defaultCatalogSort))
    .map(entry => sets.find(set => String(set.catalogId) === entry.id));
  act('pick-bundle');
  assert.deepEqual([...root.querySelectorAll('[data-act^="bundle-"]')].map(btn => btn.dataset.act.slice(7)),
    order.filter(s => s.slots.length === 5).map(s => s.id));
  act('bundle-shimenawa');
  act('confirm-gear');
  assert.equal(root.querySelectorAll('.pf-relic-subs').length, 5);
  assert.equal(root.querySelector('[data-act="toggle-subs"]'), null);
  act('slot-0');
  assert.match(root.querySelector('.gm-main-value').textContent, /4780/);
  assert.equal(root.querySelector('dialog .lp-changes, [data-piece-delta]'), null);
  root.querySelector('[data-find-set]').click();
  assert.deepEqual([...root.querySelectorAll('[data-set-id]')].map(btn => btn.dataset.setId),
    order.filter(s => s.slots.includes(0)).map(s => s.id));
});

test('gear previews are reversible and shared HP survives changing the weapon', t => {
  const { editor, act, toggle, text } = mount(t);
  assert.equal(editor.snapshot().a.weaponId, 0);
  assert.match(text('.pf-equipped'), /未装备武器/);
  act('pick-weapon');
  act('equip-13501');
  act('confirm-gear');
  toggle('trigger-low');
  const initial = editor.snapshot();
  act('pick-weapon');
  act('equip-13509');
  assert.match(text('[data-gear-preview]'), /Lv.90 · 精炼 1 阶/);
  assert.doesNotMatch(text('dialog'), /更换后的变化|面板和特殊加成不变/);
  assert.deepEqual(editor.snapshot(), initial);
  act('close-weapons');
  assert.deepEqual(editor.snapshot(), initial);
  act('pick-weapon');
  act('equip-13509');
  act('confirm-gear');
  assert.equal(editor.snapshot().a.panelConditions.low, 1);
  assert.equal(editor.snapshot().a.weaponTriggers, undefined);
  act('pick-bundle');
  act('bundle-shimenawa');
  assert.equal(editor.snapshot().a.artifacts[0].set, 'none');
  assert.match(text('[data-gear-preview]'), /追忆之注连.*生命 4780/);
  assert.doesNotMatch(text('dialog'), /更换后的变化|面板和特殊加成不变/);
  act('confirm-gear');
  assert.ok(editor.snapshot().a.artifacts.every(piece => piece.set === 'shimenawa'));
  toggle('sim-shimenawa');
  act('slot-0');
  act('remove-piece');
  act('slot-1');
  act('remove-piece');
  assert.deepEqual(editor.snapshot().a.panelConditions, { low: 1 });
});

test('the Ganyu damage editor keeps its separate controls', t => {
  const { root } = mount(t, undefined, { profile: loadoutProfile('10000037', 'calculator') });
  assert.ok(root.querySelector('.fw-nav'));
  assert.equal(root.querySelector('.lp-conditions'), null);
  assert.equal(root.querySelector('[data-act="pick-bundle"]'), null);
});
