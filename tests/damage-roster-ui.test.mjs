import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { Window } from 'happy-dom'
import ts from 'typescript'
import { loadoutCharacters, loadoutProfile, newLoadout } from '../app/calculator/loadout.ts'
import { createScene, pilotKeys } from '../app/calculator/damage/scene.ts'
import { reactionTitle } from '../app/calculator/damage/reaction-view.ts'
import { evaluateForms } from '../app/calculator/damage/forms.ts'
import { damageSetup } from '../app/calculator/ganyu/damage-report.ts'
import { createConfig, evaluate as ganyuReport } from '../app/calculator/ganyu/single-report.js'
import { validateShowcase } from '../app/domain/character-showcase.ts'
import { damageLink } from '../app/utils/damage-route.ts'

const window = new Window({ url: 'http://localhost/calculator/detail' })
for (const key of ['window', 'document', 'Element', 'SVGElement', 'HTMLElement', 'Node', 'Event', 'CSS', 'ResizeObserver']) {
  globalThis[key] = window[key]
}
for (const key of ['requestAnimationFrame', 'cancelAnimationFrame', 'getComputedStyle', 'matchMedia']) {
  globalThis[key] = window[key].bind(window)
}
// Happy DOM lacks popover positioning. AppSelect still renders its real
// teleported list and handles selection, focus and updates.
HTMLElement.prototype.showPopover ??= () => {}
HTMLElement.prototype.hidePopover ??= () => {}
after(() => window.happyDOM.close())

const vue = await import('vue')
const { createApp, h, nextTick, ref, shallowRef } = vue
const { compileScript, parse } = await import('vue/compiler-sfc')
// Compile just the client components we exercise, in memory. No Nuxt server,
// session, account store or local database is opened by this suite.
const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (specifier.endsWith('.css')) return { shortCircuit: true, url: 'data:text/javascript,' }
    if (!specifier.startsWith('~/')) return next(specifier, context)
    const file = specifier.slice(2) + (/\.\w+$/.test(specifier) ? '' : '.ts')
    const resolved = next(new URL('../app/' + file, import.meta.url).href, context)
    return file.endsWith('.json') ? { ...resolved, importAttributes: { type: 'json' } } : resolved
  },
  load(url, context, next) {
    if (!url.endsWith('.vue')) return next(url, context)
    const { descriptor, errors } = parse(readFileSync(new URL(url), 'utf8'), { filename: url })
    assert.deepEqual(errors, [])
    const { content } = compileScript(descriptor, { id: descriptor.filename, inlineTemplate: true })
    const { outputText } = ts.transpileModule(content, {
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ESNext },
    })
    return { shortCircuit: true, format: 'module', source: outputText }
  },
})
const { default: Workspace } = await import('../app/components/DamageWorkspace.vue')
const { default: Showcase } = await import('../app/components/CharacterShowcaseDamage.vue')
const components = {
  LazyDamageRoster: (await import('../app/components/DamageRoster.vue')).default,
  LazyDamageRosterComparison: (await import('../app/components/DamageRosterComparison.vue')).default,
}
for (const name of ['AppSelect', 'DamageConditions', 'DamageBreakdown', 'DamageModal', 'DamageDialog', 'DamageRolls', 'DamageArtifacts',
  'ScalingText', 'DescriptionText', 'DamageSingle', 'DamageHits', 'DamageReference', 'DamageDetails', 'DamageWeapon', 'DamageComparison', 'DamageCompareView']) {
  components[name] = (await import('../app/components/' + name + '.vue')).default
}
hooks.deregister()
for (const key of ['computed', 'ref', 'shallowRef', 'reactive', 'watch', 'watchEffect', 'toRaw', 'useId',
  'onMounted', 'onBeforeUnmount', 'onUnmounted', 'nextTick']) globalThis[key] = vue[key]

const uid = '100000000'
globalThis.usePublicImageUrl = () => () => ''

async function click(button) {
  assert.ok(button && !button.disabled, '操作按钮不可用')
  button.click()
  await nextTick()
}
function attackButtons(root = document) {
  return [...root.querySelectorAll('.report .attack-tabs[role="group"][aria-label="攻击方式"] button')]
}
async function selectAttack(name) {
  const tab = attackButtons().find(button => button.textContent.trim() === name)
  assert.ok(tab, '缺少攻击方式：' + name)
  await click(tab)
  assert.deepEqual(attackButtons().filter(b => b.getAttribute('aria-pressed') === 'true').map(b => b.textContent.trim()), [name])
}
async function choose(label, option) {
  await click(document.querySelector('button[role="combobox"][aria-label="' + label + '"]'))
  const list = document.querySelector('[role="listbox"][aria-label="' + label + '"]')
  const item = [...list.querySelectorAll('[role="option"]')].find(el => el.textContent.trim() === option)
  assert.ok(item, label + ' 缺少选项 ' + option)
  await click(item)
}
async function change(label, value) {
  const field = document.querySelector('input[aria-label="' + label + '"]')
  assert.ok(field && !field.disabled, '输入项不可用 ' + label)
  field.value = String(value)
  field.dispatchEvent(new Event('change', { bubbles: true }))
  await nextTick()
}
function amount(button) {
  const result = Number(button.textContent.replace(/[,\s›]/g, ''))
  assert.ok(Number.isFinite(result))
  return result
}
function mount(t, view, ids, avatar = '10000046', artifactSet, configure) {
  const profile = loadoutProfile(avatar, 'calculator')
  const library = ['甲', '乙', '未装备'].map((name, i) => {
    const a = newLoadout(profile)
    if (artifactSet) for (const piece of a.artifacts.slice(0, 4)) piece.set = artifactSet
    if (i === 1) a.talents = { normal: 2, skill: 2, burst: 2 }
    configure?.(a, i)
    if (i === 2) a.weaponId = 0
    return { name, key: 'local-' + (i + 1), snapshot: { a }, weapon: profile.weaponById.get(a.weaponId) }
  })
  const saved = structuredClone(library)
  const calls = []
  globalThis.useRouter = () => ({
    currentRoute: ref({ path: '/calculator/detail' }), options: { history: { state: {} } },
    push: route => calls.push(route), replace: route => calls.push(route),
  })
  globalThis.useCharacterSets = () => ({
    store: { owner: ref('test'), ready: ref(true), error: ref('') },
    sets: shallowRef(library), account: ref({ nickname: '测试' }), character: ref(profile.character),
    loading: ref(false), error: ref(''), retry: ref(0),
  })
  const root = document.body.appendChild(document.createElement('div'))
  const app = createApp(Workspace, { uid, avatar, view, ids })
  for (const [name, component] of Object.entries(components)) app.component(name, component)
  app.component('NuxtLink', (_props, { slots, attrs }) => h('a', attrs, slots.default?.()))
  for (const name of ['ArchiveImage', 'DetailQuickNav']) {
    app.component(name, () => null)
  }
  app.mount(root)
  t.after(() => {
    app.unmount()
    root.remove()
    assert.deepEqual(library, saved, '试算不能改写配装')
  })
  const press = title => click([...root.querySelectorAll('button')].find(b => b.textContent.trim() === title))
  const row = (id = '') => root.querySelector(id ? '[data-hit="' + id + '"]' : '.hit-window tr[data-hit]')
  const current = id => amount(row(id).querySelectorAll('td')[row(id).cells.length === 4 ? 1 : 0])
  const baseline = id => amount(row(id).querySelector('td'))
  return { root, calls, press, row, current, baseline }
}

// Build the equivalent editor and showcase inputs separately. The comparison
// should catch dropped artifacts, talent reordering and applying C3 twice.
function fixture(key) {
  const profile = loadoutProfile(key, 'calculator')
  const build = newLoadout(profile)
  const constellation = key === '10000062' ? 0 : 3
  Object.assign(build, { level: 80, constellation, talents: { normal: 6, skill: 8, burst: 9 }, weaponLevel: 80 })
  const flower = {
    set: 'gladiator', rarity: 5, level: 20, main: { stat: 'hp', value: 4780 },
    subs: [{ stat: 'em', value: 23.31, shown: 23, precision: 'uid' }],
  }
  build.artifacts[0] = { ...flower, subs: [...flower.subs, ...build.artifacts[0].subs.slice(0, 3)] }
  const gear = validateShowcase({
    uid, at: '2026-01-02', level: 80, ascension: 6, con: constellation, talents: [6, 8, 9],
    weaponId: build.weaponId, weaponLevel: 80, weaponAscension: 6, refine: 1,
    artifacts: [flower, null, null, null, null], travelerElement: profile.character.variantElement,
  })
  return { profile, build, gear }
}

function showcase(t, avatar, gear) {
  const root = document.body.appendChild(document.createElement('div'))
  const state = ref({ avatar, gear })
  const app = createApp(() => h(Showcase, state.value))
  app.mount(root)
  t.after(() => { app.unmount(); root.remove() })
  return {
    root,
    update: async next => { state.value = next; await nextTick() },
  }
}

function compareCard(root, key, profile, build) {
  const legacy = key === '10000037'
  const source = legacy
    ? ganyuReport(createConfig(build, damageSetup({ a: build })), build).r.rows
    : evaluateForms(profile, build, createScene({a: build})).rows
  const caption = legacy ? '单人满增益' : '常用增益已开启'
  assert.equal(root.querySelector('header small').textContent, '90 级敌人 · 无附着 · ' + caption)
  const groups = { 普通攻击: 6, 元素战技: 8, 元素爆发: 9, 装备附伤: null }
  for (const summary of root.querySelectorAll('summary')) {
    const level = groups[summary.querySelector('b').textContent]
    assert.equal(summary.querySelector('small').textContent, level === null ? '' : 'Lv.' + level)
  }
  const lines = [...root.querySelectorAll('tbody tr:not([data-support])')]
  for (const effect of root.querySelectorAll('[data-support]')) {
    assert.equal(effect.querySelector('td')?.colSpan, 2)
    assert.ok(effect.querySelector('[data-damage-element]')?.textContent)
  }
  assert.equal(lines.length, source.length, key)
  const format = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 1 })
  for (const [index, row] of source.entries()) {
    const line = lines[index]
    if (!legacy) {
      const label = reactionTitle(row) + (row.talentRepeat ? ' × ' + row.talentRepeat : '')
      assert.equal(line.querySelector('th').textContent, label + (row.formTag || ''))
      assert.equal(line.querySelector('.damage-form-tag')?.textContent, row.formTag || undefined)
    }
    assert.equal(line.className, row.element)
    assert.deepEqual([...line.querySelectorAll('td')].map(cell => cell.textContent),
      [format.format(row.expected), format.format(row.crit)], key + ' ' + row.id)
  }
}

test('showcase rows match the editor’s expected and critical damage for all eight pilot characters', async t => {
  const card = showcase(t, '10000037', fixture('10000037').gear)
  assert.equal(pilotKeys.length, 8)
  for (const key of pilotKeys) {
    const { profile, build, gear } = fixture(key)
    const original = structuredClone(gear)
    await card.update({ avatar: key, gear })
    compareCard(card.root, key, profile, build)
    assert.deepEqual(gear, original)
    if (key === '10000037') assert.match(card.root.textContent, /霜华矢·霜华绽发伤害/)
    else assert.doesNotMatch(card.root.textContent, /霜华矢/)
  }
})

test('the same showcase switches both travelers across all seven elements and clears unresolved variants', async t => {
  const card = showcase(t, '10000005', fixture('10000005-风').gear)
  for (const avatar of ['10000005', '10000007']) {
    const names = new Set()
    for (const element of '风岩雷草水火冰') {
      const key = avatar + '-' + element
      const { gear, profile, build } = fixture(key)
      await card.update({ avatar, gear })
      compareCard(card.root, key, profile, build)
      names.add(card.root.querySelector('details:nth-of-type(2) summary span').textContent)
    }
    assert.equal(names.size, 7)
    const { gear } = fixture(avatar + '-水')
    await card.update({ avatar, gear: { ...gear, travelerElement: '无' } })
    assert.match(card.root.textContent, /数据不足/)
    assert.equal(card.root.querySelector('table'), null)
  }
})

test('all remaining showcase profiles match their configured calculator at the same settings', async t => {
  const card = showcase(t, '10000002', fixture('10000002').gear)
  for (const { key, variantElement } of loadoutCharacters) {
    if (variantElement || pilotKeys.includes(key)) continue
    const { profile, build, gear } = fixture(key)
    await card.update({ avatar: key, gear })
    compareCard(card.root, key, profile, build)
  }
})

test('the showcase clears stale rows after an incompatible weapon or missing talents', async t => {
  const { gear } = fixture('10000046')
  const card = showcase(t, '10000046', gear)
  assert.ok(card.root.querySelector('table'))
  for (const invalid of [
    { avatar: '10000046', gear: { ...gear, weaponId: 15502 } },
    { avatar: '10000037', gear },
    { avatar: '10000046', gear: { ...gear, talents: undefined } },
  ]) {
    await card.update(invalid)
    assert.match(card.root.textContent, /数据不足/)
    assert.equal(card.root.querySelector('table'), null)
  }
})

test('selection excludes unequipped sets and keeps the selected avatar and UID in the comparison link', async t => {
  const avatar = '10000005-冰'
  const { root, calls } = mount(t, 'select', ['local-1'], avatar)
  const inputs = root.querySelectorAll('input[type="checkbox"]')
  assert.equal(inputs.length, 3)
  assert.ok(inputs[0].checked && !inputs[1].checked && inputs[2].disabled)
  const start = root.querySelector('.damage-start')
  assert.ok(start.disabled)
  inputs[1].click()
  await nextTick()
  assert.ok(!start.disabled)
  start.click()
  assert.deepEqual(calls, [damageLink(uid, 'compare', ['local-1', 'local-2'], avatar)])
})

test('the detail view does not replace an unequipped snapshot with default gear', t => {
  const { root } = mount(t, 'single', ['local-3'])
  assert.match(root.querySelector('[role="alert"]').textContent, /请先为套装装备武器/)
})

test('伤害明细只在正文溢出时显示滑块，滚动时跟随正文', async t => {
  // Happy DOM has no layout engine or ResizeObserver notifications.
  const resize = new WeakMap()
  t.mock.method(globalThis, 'ResizeObserver', function (notify) {
    this.observe = element => resize.set(element, notify)
  })
  const { root } = mount(t, 'single', ['local-1'], '10000143')
  const box = root.querySelector('.hit-window')
  const thumb = box.querySelector('.hit-thumb')
  Object.defineProperty(box, 'clientHeight', { value: 230 })
  const table = box.querySelector('table')
  Object.defineProperty(table, 'offsetHeight', { value: 630, writable: true })
  Object.defineProperty(box, 'scrollHeight', { value: 630 })
  Object.defineProperty(box.querySelector('thead'), 'offsetHeight', { value: 30 })
  resize.get(box)()
  await nextTick()
  assert.equal(box.getAttribute('tabindex'), '0')
  assert.equal(thumb.hidden, false)
  assert.equal(thumb.classList.contains('scrolling'), false)
  assert.ok(parseFloat(thumb.style.height) > 0 && parseFloat(thumb.style.height) < 200)
  const start = thumb.style.transform
  box.scrollTop = 400
  box.dispatchEvent(new Event('scroll'))
  await nextTick()
  assert.notEqual(thumb.style.transform, start)
  assert.ok(thumb.classList.contains('scrolling'))
  // The previous thumb can extend below the shorter table for one layout pass.
  table.offsetHeight = box.clientHeight
  resize.get(table)()
  await nextTick()
  assert.ok(thumb.hidden)
  assert.equal(thumb.classList.contains('scrolling'), false)
  assert.equal(box.hasAttribute('tabindex'), false)
})

for (const [avatar, weapon, ids] of [
  ['10000006', 14502, [1, 2, 3, 4, 5, 7, 8, 9].map(n => 'normal.' + n)],
  ['10000037', 15401, ['normal1', 'normal2', 'normal3', 'normal4', 'normal5', 'normal6',
    'aimed', 'charge1', 'arrow', 'bloom', 'plunge', 'lowPlunge', 'highPlunge']],
]) {
  test('普通攻击单表依次显示普攻、重击或瞄准、下落，词条模拟保留所选项 · ' + avatar, async t => {
    const { root, press, row } = mount(t, 'single', ['local-1'], avatar, null, a => { a.weaponId = weapon })
    const buttons = attackButtons(root)
    assert.deepEqual(buttons.map(b => b.textContent.trim()), ['主要攻击', '普通攻击', '元素战技', '元素爆发'])
    assert.deepEqual(buttons.map(b => b.getAttribute('aria-pressed')), ['true', 'false', 'false', 'false'])
    await selectAttack('普通攻击')
    assert.equal(root.querySelector('.report [aria-label="普通攻击类型"], .report [role="combobox"]'), null)
    const attacks = () => [...root.querySelectorAll('.report tr[data-hit]:not([data-support])')].map(r => r.dataset.hit)
    assert.deepEqual(attacks(), ids)
    await press('词条模拟')
    const last = ids.at(-1)
    await click(row(last).querySelector('input[type="radio"]'))
    await click(root.querySelector('[aria-label="增加暴击伤害"]'))
    await click(root.querySelector('.report .metric [aria-label="暴击伤害"]'))
    await selectAttack('元素战技')
    await selectAttack('普通攻击')
    assert.deepEqual(attacks(), ids)
    assert.ok(row(last).querySelector('input[type="radio"]').checked)
    assert.ok(root.querySelector('table[aria-label="暴击伤害对比"]'))
    await click(row(ids[0]).querySelector('th'))
    assert.deepEqual([...root.querySelectorAll('.report .gain-focus')].map(r => r.dataset.hit), [ids[0]])
    assert.ok(row(ids[0]).querySelector('input[type="radio"]').checked)
    assert.ok(!row(last).querySelector('input[type="radio"]').checked)
    assert.ok(root.querySelector('table[aria-label="暴击伤害对比"]'))
  })
}

test('宵宫在有装备附伤时显示附伤按钮，无独立战技伤害时不留空按钮', async t => {
  const { root, row, press } = mount(t, 'single', ['local-1'], '10000049', null, a => { a.weaponId = 15501 })
  const labels = () => attackButtons(root).map(b => b.textContent.trim())
  assert.deepEqual(labels(), ['主要攻击', '普通攻击', '元素爆发', '装备附伤'])
  await selectAttack('装备附伤')
  assert.ok(row('weapon.15501'))
  await click(root.querySelector('.profile-weapon'))
  await click(root.querySelector('.bow-choice[aria-label="猎弓"]'))
  assert.ok(row('weapon.15501'), '基准仍保留旧武器附伤')
  await press('设为基准')
  assert.deepEqual(labels(), ['主要攻击', '普通攻击', '元素爆发'])
  assert.equal(attackButtons(root)[0].getAttribute('aria-pressed'), 'true')
  assert.ok(row())
})

for (const avatar of ['10000037', '10000149']) {
  test('单人伤害明细只提供期望伤害和暴击伤害两种对比选项 · ' + avatar, async t => {
    const { root } = mount(t, 'single', ['local-1'], avatar, null, a => { a.constellation = 0 })
    const metric = '.report .metric[role="group"][aria-label="对比伤害类型"]'
    assert.equal(root.querySelector(metric), null)
    assert.equal(root.querySelector('.report [role="switch"], .report [role="combobox"]'), null)
    await choose('角色命座', '1 命')
    const options = [...root.querySelectorAll(metric + ' button')]
    assert.deepEqual(options.map(el => el.textContent.trim()), ['期望', '暴击'])
    assert.deepEqual(options.map(el => el.getAttribute('aria-label')), ['期望伤害', '暴击伤害'])
    assert.equal(options[0].getAttribute('aria-pressed'), 'true')
    await click(options[1])
    assert.deepEqual(options.map(el => el.getAttribute('aria-pressed')), ['false', 'true'])
    assert.ok(root.querySelector('table[aria-label="暴击伤害对比"]'))
    const unit = root.querySelector('.report .diff-unit')
    assert.equal(unit.textContent.trim(), '变化率')
    await click(unit)
    assert.equal(unit.textContent.trim(), '差值')
    await click(options[0])
    assert.deepEqual(options.map(el => el.getAttribute('aria-pressed')), ['true', 'false'])
    assert.ok(root.querySelector('table[aria-label="期望伤害对比"]'))
    await click(root.querySelector('.hit-window .hit-amount'))
    const detail = root.querySelector('dialog')
    assert.deepEqual([...detail.querySelectorAll('.trace-lhs')].map(el=>el.textContent), ['期望伤害','暴击伤害'])
    assert.doesNotMatch(detail.textContent, /非暴击/)
    await click(detail.querySelector('[aria-label^="关闭"]'))
    await choose('角色命座', '0 命')
    assert.equal(root.querySelector(metric), null)
    assert.ok(root.querySelector('table[aria-label="期望伤害与暴击伤害"]'))
  })

  test('套装对比、排名和伤害表只在期望与暴击之间切换 · ' + avatar, async t => {
    const { root } = mount(t, 'compare', ['local-1','local-2'], avatar)
    await click(root.querySelector('.ca-out button[aria-label="伤害类型"]'))
    const options = [...document.querySelectorAll('[role="listbox"][aria-label="伤害类型"] [role="option"]')]
    assert.deepEqual(options.map(el=>el.textContent.trim()), ['期望伤害','暴击伤害'])
    await click(options[1])
    assert.match(root.querySelector('.ca-table table').getAttribute('aria-label'), /暴击伤害$/)
    await choose('伤害类型','期望伤害')
    assert.match(root.querySelector('.ca-table table').getAttribute('aria-label'), /期望伤害$/)
  })
}

const pilotElements = {
  10000037: 'cryo', 10000016: 'pyro', 10000060: 'hydro', 10000034: 'geo',
  10000073: 'dendro', 10000052: 'electro', 10000047: 'anemo', 10000046: 'pyro',
}
for (const avatar of pilotKeys) {
  test('单套面板、明细、六类配置和模拟使用甘雨布局 · ' + avatar, async t => {
    const { root, press } = mount(t, 'single', ['local-1'], avatar)
    const panel = root.querySelector('.damage-work > .damage-single')
    assert.ok(panel)
    const children = selector => [...panel.querySelectorAll(selector)].map(node => node.textContent.trim())
    assert.equal(children('.profile > .summary .talent').length, 3)
    assert.equal(children('.profile > .stats > div').length, 8)
    assert.deepEqual(children('.work-panels > .dock > .report .hit-window thead th'), [panel.querySelector('[data-support]') ? '计算项' : '伤害项', '期望伤害', '暴击伤害'])
    assert.ok(panel.querySelector('.hit-window [data-hit] .hit-amount'))
    assert.deepEqual([...panel.querySelectorAll('.report .kind')].map(n => n.dataset.damageElement), [pilotElements[avatar], 'physical'])
    assert.equal(panel.querySelector('.hit-window td:not(.state-text):not([data-damage-element])'), null)
    assert.deepEqual(children('.work-panels > .editor .work-options button'), ['配置调整', '词条模拟'])
    assert.deepEqual(children('.editor > .categories button'), ['角色', '武器', '圣遗物', '队伍', '敌人', '元素反应'])
    assert.deepEqual(children('.settings .growth .pick > span:first-child'), ['角色等级', '命座', '普攻', '战技', '爆发'])
    await press('队伍')
    assert.equal(children('.settings .members label').length, 3)
    await press('敌人')
    assert.equal(children('.settings .members.enemy-values label').length, 3)
    assert.equal(panel.querySelector('.settings .enemy-options, .settings [aria-label="自定义敌人等级"]'), null)
    await press('元素反应')
    assert.ok(panel.querySelector('.settings .setting [aria-label="命中前附着"]'))
    assert.equal(panel.querySelectorAll('.settings [aria-label$="命中前附着"]').length, 1)
    assert.equal(panel.querySelector('.settings .hit-options, .settings .hit-counts'), null)
    await press('武器')
    assert.ok(panel.querySelector('.settings .weapon-sheet .growth.loadout'))
    await press('圣遗物')
    assert.equal(children('.settings .slot-item').length, 5)
    await press('词条模拟')
    assert.equal(children('.simulation .sim-row').length, 10)
    assert.ok(panel.querySelector('.hit-window input[type="radio"]:checked'))
  })

  test('套装对比沿用甘雨的条件区、招式表和排名 · ' + avatar, async t => {
    const { root } = mount(t, 'compare', ['local-1', 'local-2'], avatar)
    const condition = root.querySelector('.ca-condition .ca-options')
    assert.equal(condition.getAttribute('aria-expanded'), 'false')
    assert.ok(root.querySelector('.ca-table .y-tabs button[aria-pressed="true"]'))
    assert.ok(root.querySelector('.ca-table .ca-hit .ca-row[aria-pressed="true"]'))
    assert.equal(root.querySelectorAll('.ca-out .y-score .y-track').length, 2)
    const active = root.querySelector('.ca-table .ca-active .yh-amount').dataset.damageElement
    assert.ok(active)
    assert.equal(root.querySelector('.ca-out .yh-amount').dataset.damageElement, active)
    assert.ok(root.querySelector('.ca-base [aria-label="对比基准"]'))
    await click(condition)
    assert.equal(condition.getAttribute('aria-expanded'), 'true')
    assert.ok(root.querySelector('.ca-body .ca-controls [aria-label="敌人等级"]'))
    assert.equal(root.querySelector('.ca-body .enemy-options, .ca-body .hit-options'), null)
    assert.doesNotMatch(root.querySelector('.ca-body').textContent, /自定义等级、各类抗性与免疫|按攻击段设置附着与次数/)
  })
}

for (const [key, tab, label, value] of [
  ['10000016', '普通攻击', '黎明火元素附魔'],
  ['10000060', '元素战技', '玄掷玲珑持续中'],
  ['10000034', '普通攻击', '大扫除强化生效'],
  ['10000052', '元素爆发', '爆发施放时的愿力', 0],
  ['10000046', '普通攻击', '处于彼岸蝶舞状态'],
]) {
  test('角色条件更新伤害明细并支持还原 · ' + label, async t => {
    const { root, press, current } = mount(t, 'single', ['local-1'], key)
    await selectAttack(tab)
    const initial = current()
    if (typeof value === 'string') await choose(label, value)
    else if (typeof value === 'number') await change(label, value)
    else {
      const toggle = root.querySelector('input[role="switch"][aria-label="' + label + '"]')
      assert.ok(toggle?.checked, label + ' 应默认开启')
      await click(toggle)
    }
    assert.ok(current() < initial, key + ' ' + label)
    await click(root.querySelector('.section-reset'))
    assert.equal(current(), initial)
  })
}

test('胡桃退出彼岸蝶舞后，基准和当前伤害、公式各自使用火伤和物伤色', async t => {
  const { root, row } = mount(t, 'single', ['local-1'])
  await selectAttack('普通攻击')
  await click(root.querySelector('[aria-label="处于彼岸蝶舞状态"]'))
  const cells = [...row().querySelectorAll('td[data-damage-element]')]
  assert.deepEqual(cells.map(n => n.dataset.damageElement), ['pyro', 'physical'])
  await click(cells[1].querySelector('.hit-amount'))
  const element = selector => root.querySelector('dialog ' + selector).dataset.damageElement
  assert.equal(element('.trace-number span'), 'physical')
  assert.equal(element('.trace-previous span'), 'pyro')
  assert.equal(element('.trace-total'), 'physical')
  await click(root.querySelector('dialog .trace-switch button'))
  assert.equal(element('.trace-total'), 'pyro')
})

test('角色状态推算出的猎人层数变化不误报圣遗物已修改', async t => {
  const { root, press } = mount(t, 'single', ['local-1'], '10000046', '15031')
  await click(root.querySelector('[aria-label="处于彼岸蝶舞状态"]'))
  const tabs = [...root.querySelectorAll('.categories button')]
  const edited = name => tabs.find(el => el.textContent.trim() === name).dataset.edited
  assert.equal(edited('角色'), 'true')
  assert.equal(edited('圣遗物'), 'false')
  await press('圣遗物')
  assert.equal(root.querySelector('.relic-control').dataset.edited, 'false')
  assert.equal(root.querySelector('.section-reset'), null)
})

test('甘雨的月兆档位和蓄念开关归圣遗物管理，修改或重置队伍不影响选择', async t => {
  const { root, press, current, baseline } = mount(t, 'single', ['local-1'], '10000037', '15041')
  await press('圣遗物')
  const note = () => root.querySelector('.relic-note').textContent
  const trigger = () => root.querySelector('input[aria-label="4 秒内在场获得蓄念"]')
  const crit = () => parseFloat([...root.querySelectorAll('.stats dt')].find(el => el.textContent === '暴击率').nextElementSibling.textContent)
  const fullCrit = crit()
  assert.match(note(), /满辉.*暴击率 \+30%/)
  assert.equal(trigger().checked, true)
  const full = current('arrow')
  await choose('月兆等级', '初辉')
  assert.match(note(), /初辉.*暴击率 \+15%/)
  assert.equal(crit(), fullCrit - 15)
  assert.ok(current('arrow') < full)
  assert.equal(baseline('arrow'), full)
  await press('队伍')
  assert.doesNotMatch(root.querySelector('.settings').textContent, /月兆等级/)
  await choose('队友 1 元素', '水')
  await press('重置队伍')
  await press('圣遗物')
  assert.match(note(), /初辉.*暴击率 \+15%/)
  await click(trigger())
  assert.match(note(), /初辉.*暴击率 \+0%/)
  assert.equal(crit(), fullCrit - 30)
  await choose('月兆等级', '无月兆')
  assert.equal(trigger(), null)
  await press('还原圣遗物')
  assert.equal(current('arrow'), full)
  assert.equal(crit(), fullCrit)
  assert.match(note(), /满辉.*暴击率 \+30%/)
})

test('甘雨对比时穹境与纺月分别设置月兆，只有对应列的伤害变化', async t => {
  const { root, row } = mount(t, 'compare', ['local-1', 'local-2'], '10000037', '15041', (build, index) => {
    if (index === 1) for (const piece of build.artifacts.slice(0, 4)) piece.set = '15042'
  })
  await click(root.querySelector('.ca-options'))
  await choose('命中前附着', '火附着')
  assert.equal(row('chargedTotal'), null)
  const hits = () => [...row('arrow').querySelectorAll('td')].map(amount)
  const full = hits()
  await choose('穹境示现之夜 · 月兆等级', '初辉')
  const first = hits()
  assert.ok(first[0] < full[0])
  assert.equal(first[1], full[1])
  await choose('纺月的夜歌 · 月兆等级', '无月兆')
  const second = hits()
  assert.equal(second[0], first[0])
  assert.ok(second[1] < first[1])
  await choose('队友 1 元素', '水')
  assert.deepEqual(hits(), second)
})

test('甘雨与其他角色使用同一套武器常驻区和条件区', async t => {
  const { root, press } = mount(t, 'single', ['local-1'], '10000037')
  await press('武器')
  assert.match(root.querySelector('.fixed-benefits').textContent, /普攻.*重击.*\+12%/)
  assert.ok(root.querySelector('.fixed-benefits + .buff-field'))
  assert.doesNotMatch(root.querySelector('.bow-effects').textContent, /\+52%/)
  await click(root.querySelector('.profile-weapon'))
  await click(root.querySelector('.bow-choice[aria-label="若水"]'))
  assert.match(root.querySelector('.fixed-benefits').textContent, /生命值.*\+16%/)
  assert.match(root.querySelector('.fixed-benefits + .buff-field').textContent, /附近敌人.*\+20%/)
  await click(root.querySelector('.profile-weapon'))
  await click(root.querySelector('.bow-choice[aria-label="猎弓"]'))
  assert.equal(root.querySelector('.fixed-benefits'), null)
  assert.equal(root.querySelector('.buff-field'), null)
})

test('胡桃与护摩分别控制半血边界，基准、模拟及重置各自生效', async t => {
  const { root, press, row, current, baseline } = mount(t, 'single', ['local-1'])
  const role = () => root.querySelector('[aria-label="生命值不高于 50%"]')
  const weapon = () => root.querySelector('[aria-label="命中时生命值低于 50%"]')
  const settings = () => root.querySelector('.settings').textContent
  await selectAttack('元素爆发')
  assert.ok(role().checked)
  assert.match(settings(), /血之灶火.*33%/)
  assert.match(settings(), /战技 Lv\.10.*生命上限.*转化率.*基础攻击力.*攻击力 \+/)
  assert.doesNotMatch(settings(), /受到护盾保护|角色在后台|填 0|手填/)
  assert.equal(root.querySelector('.settings input[type="number"]'), null)
  const variants = () => [current('burst.1'), current('burst.1@2')]
  assert.match(row('burst.1').textContent, /生命值高于 50%/)
  assert.match(row('burst.1@2').textContent, /生命值不高于 50%/)
  const initial = variants()
  assert.ok(initial[1] > initial[0])
  await selectAttack('元素战技')
  const full = current()
  await press('武器')
  const fixed = () => root.querySelector('.bow-effects > .fixed-benefits:first-child')
  assert.match(fixed().textContent, /生命值 *\+20%.*攻击力 *\+149/)
  assert.ok(root.querySelector('.fixed-benefits + .buff-field'))
  assert.match(root.querySelector('.buff-field').textContent, /低于 50%.*额外攻击力 *\+187/)
  assert.doesNotMatch(root.querySelector('.buff-field').textContent, /生命值上限|转化为|精炼|本次|\+336/)
  assert.equal(root.querySelector('.bow-effects .passive'), null)
  assert.match(root.querySelector('.passive-label + .bow-desc').textContent, /生命值.*20%/)
  assert.equal(weapon().getAttribute('role'), 'switch')
  assert.equal(weapon().checked, true)
  await click(weapon())
  assert.match(fixed().textContent, /生命值 *\+20%.*攻击力 *\+149/)
  assert.doesNotMatch(root.querySelector('.buff-field').textContent, /额外攻击力|\+187/)
  const half = current()
  assert.ok(half < full)
  assert.equal(baseline(), full)
  await press('角色')
  assert.equal(role().checked, true)
  await selectAttack('元素爆发')
  const weaponOff = variants()
  assert.ok(weaponOff.every((v, i) => v < initial[i]))
  await click(role())
  assert.deepEqual(variants(), weaponOff, '爆发两档各自使用命中时的生命条件')
  await selectAttack('元素战技')
  const high = current()
  assert.ok(high < half)
  await click(root.querySelector('.inspect-reference'))
  assert.match(root.querySelector('.reference-dialog .base-person').textContent, /胡桃/)
  assert.match(root.querySelector('.reference-dialog table').textContent, /生命值不高于 50%开启关闭/)
  assert.match(root.querySelector('.reference-dialog table').textContent, /护摩之杖.*低于 50%开启关闭/)
  await click(root.querySelector('.reference-dialog [aria-label^="关闭"]'))
  await press('设为基准')
  assert.equal(baseline(), high)
  assert.ok(root.querySelector('.saved-reference'))
  await click(role())
  assert.equal(current(), half)
  await press('恢复基准')
  assert.equal(current(), high)
  await press('全部重置')
  await press('确认重置')
  assert.equal(current(), full)
  assert.equal(baseline(), full)
  await press('武器')
  assert.equal(weapon().checked, true)
  await press('词条模拟')
  await click(root.querySelector('[aria-label="增加固定生命值"]'))
  assert.ok(current() > full)
  assert.equal(baseline(), full)
})

test('盾与后台仅在影响当前伤害时进入队伍页，队伍重置不改角色基准', async t => {
  const { root, press, current } = mount(t, 'single', ['local-1'])
  const shield = () => root.querySelector('input[aria-label="受到护盾保护"]')
  await press('队伍')
  assert.equal(shield(), null)
  assert.equal(root.querySelector('input[aria-label="角色在后台"]'), null)
  for (const [n, el] of ['岩','岩','水'].entries()) await choose('队友 ' + (n + 1) + ' 元素', el)
  assert.match(root.querySelector('.settings').textContent, /坚定之岩.*15%/)
  const before = current()
  await click(shield())
  assert.ok(current() > before)
  assert.equal(root.querySelector('.compare-tools'), null)
  await press('重置队伍')
  assert.equal(shield(), null)
})

test('夜兰在后台时提示失去的天赋，开关可逆，护盾无影响时隐藏', async t => {
  const { root, press, current } = mount(t, 'single', ['local-1'], '10000060')
  const backstage = () => root.querySelector('input[aria-label="角色在后台"]')
  assert.equal(backstage(), null)
  await press('队伍')
  const before = current()
  assert.match(root.querySelector('.settings').textContent, /后台.*妙转随心/)
  await click(backstage())
  assert.ok(current() < before)
  assert.equal(root.querySelector('.compare-tools'), null)
  assert.ok(backstage().checked)
  await press('角色')
  assert.equal(root.querySelector('input[aria-label="玄掷玲珑持续中"]'), null)
  await press('队伍')
  await click(backstage())
  assert.equal(current(), before)
  assert.equal(root.querySelector('.section-reset'), null)
})

test('雷电将军的队伍选项开关复原后清除修改标记', async t => {
  const { root, press } = mount(t, 'single', ['local-1'], '10000052')
  await press('队伍')
  for (const label of ['按队友消耗与微粒估算愿力', '联机 · 其他玩家触发协同攻击']) {
    const toggle = () => root.querySelector('input[aria-label="' + label + '"]')
    await click(toggle())
    assert.ok(root.querySelector('.section-reset'))
    await click(toggle())
    assert.equal(root.querySelector('.section-reset'), null)
  }
})

test('weapon replacement and substat simulations affect the trial without mutating saved builds', async t => {
  const { root, press, current, baseline } = mount(t, 'single', ['local-1'])
  await selectAttack('元素爆发')
  const original = current()
  await press('武器')
  await click(root.querySelector('.profile-weapon'))
  await click(root.querySelector('.bow-choice[aria-label="新手长枪"]'))
  assert.match(root.querySelector('.box.profile').textContent, /新手长枪/)
  assert.ok(current() < original)
  assert.equal(baseline(), original)
  await click(root.querySelector('.section-reset'))
  assert.equal(current(), original)
  await press('词条模拟')
  const tip = root.querySelector('.work-heading .gain-tip')
  assert.ok(tip.querySelector('svg'))
  assert.match(tip.textContent, /点击上方数值切换/)
  assert.equal(root.querySelector('.work-heading .roll-tally'), null)
  const tally = root.querySelector('.roll-view-bar .roll-tally')
  assert.match(tally.textContent, /净变化 0/)
  assert.equal(root.querySelectorAll('.sim-row output').length, 10)
  assert.equal(root.querySelector('.sim-row input'), null)
  const count = root.querySelector('output[aria-label="固定攻击力模拟条数"]')
  assert.equal(count.textContent, '0')
  const attack = () => root.querySelector('[aria-label="固定攻击力"] strong').textContent
  const before = attack()
  await click(root.querySelector('[aria-label="增加固定攻击力"]'))
  assert.equal(count.textContent, '+1')
  assert.match(tally.textContent, /净变化 \+1/)
  assert.match(tip.textContent, /点上方(伤害|计算)项切换/)
  assert.ok(current() > original)
  assert.equal(baseline(), original)
  await click(root.querySelector('.roll-tally'))
  assert.match(root.querySelector('dialog').textContent, /增加 1 条/)
  const change = root.querySelector('dialog table:last-of-type td.raised-stat')
  assert.equal(change.previousElementSibling.textContent, before)
  assert.equal(change.textContent, attack())
  assert.notEqual(attack(), before)
  await click(root.querySelector('[aria-label="关闭模拟词条明细"]'))
  await click(root.querySelector('[aria-label="清空模拟词条"]'))
  assert.equal(count.textContent, '0')
  assert.match(tally.textContent, /净变化 0/)
  assert.equal(current(), original)
  await press('配置调整')
  await press('圣遗物')
  assert.match(root.querySelector('.box.editor').textContent, /未装备圣遗物/)
  await press('更换套装')
  await click(root.querySelector('[aria-label="炽烈的炎之魔女"]'))
  await press('确认更换')
  assert.match(root.querySelector('.relic-heading').textContent, /炽烈的炎之魔女.*4 件套/)
  assert.ok(current() > original)
  await click(root.querySelector('.section-reset'))
  assert.equal(current(), original)
})

test('夜兰玄掷玲珑按单发结算，天赋的三发仅作标注，蒸发详情与重置同步', async t => {
  const { root, press, current, row } = mount(t, 'single', ['local-1'], '10000060')
  await selectAttack('元素爆发')
  const id = 'burst.2'
  assert.equal([...root.querySelectorAll('tr[data-hit]')].filter(r => r.textContent.includes('玄掷玲珑')).length, 1)
  assert.match(row(id).textContent, /玄掷玲珑伤害.*× 3/)
  assert.doesNotMatch(root.querySelector('.hit-window').textContent, /首轮|合计/)
  const original = current(id)
  await press('元素反应')
  await choose('命中前附着', '火附着')
  assert.equal(root.querySelector('.hit-options'), null)
  assert.equal(row(id).querySelector('.damage-reaction-tag').textContent, '蒸发')
  const once = current(id)
  assert.ok(once > original)
  await click(row(id).querySelector('.hit-amount'))
  const dialog = root.querySelector('dialog')
  assert.match(dialog.textContent, /蒸发.*增幅倍率/)
  assert.equal(amount(dialog.querySelector('.trace-metric:first-child .trace-number span')), current(id))
  await click(dialog.querySelector('[aria-label^="关闭"]'))
  await click(root.querySelector('.section-reset'))
  assert.equal(current(id), original)
})

test('夜兰二命额外水箭与三连发分行，切回零命不残留旧轮次', async t => {
  const { root, row } = mount(t, 'single', ['local-1'], '10000060')
  await selectAttack('元素爆发')
  assert.equal(row('burst.arrow'), null)
  await choose('角色命座', '2 命')
  assert.match(row('burst.arrow').textContent, /二命 · 额外水箭/)
  assert.doesNotMatch(row('burst.arrow').textContent, /×/)
  assert.match(row('burst.2').textContent, /玄掷玲珑伤害.*× 3/)
  assert.equal(root.querySelector('[data-hit$=".next"]'), null)
  await choose('角色命座', '0 命')
  assert.equal(row('burst.arrow'), null)
})

test('迪卢克六命通过一个开关试算本次普攻，四段独立生效且不增益重击', async t => {
  const { root, current } = mount(t, 'single', ['local-1'], '10000016', null, a => { a.constellation = 6 })
  await selectAttack('普通攻击')
  const toggle = () => root.querySelector('[data-key="actor.blade"] input[role="switch"]')
  assert.ok(toggle()?.checked)
  const normal = () => [1, 2, 3, 4].map(n => current('normal.' + n))
  const enhanced = normal()
  await click(toggle())
  assert.ok(normal().every((v, i) => v < enhanced[i]))
  const charged = current('normal.5')
  await click(toggle())
  assert.equal(current('normal.5'), charged)
})

test('the traveler discloses star mode while retaining ordinary cryo talents', async t => {
  const { root, current } = mount(t, 'single', ['local-1'], '10000005-冰')
  assert.match(root.querySelector('.settings .passive-note').textContent, /投矛与冰凝.*极星辉域/)
  assert.equal(root.querySelector('[aria-label="辉映状态"]'), null)
  await selectAttack('元素爆发')
  assert.match(root.querySelector('.hit-window').textContent, /投矛单段伤害/)
  for (const name of ['星超导','星扩散']) assert.ok(root.querySelector('tr [data-reaction^="'+name+'"]'))
  const original = current()
  await choose('爆发天赋等级', '1 级')
  assert.ok(current() > 0 && current() < original)
})

test('基准与模拟草稿沿用同一工作区，替换装备会清空草稿', async t => {
  const { root, press } = mount(t, 'single', ['local-1'], '10000060')
  await selectAttack('普通攻击')
  assert.match(root.querySelector('.hit-window').textContent, /破局矢/)
  assert.match(root.querySelector('.hit-window').textContent, /高空坠地/)
  await press('词条模拟')
  await click(root.querySelector('[aria-label="增加暴击率"]'))
  await click(root.querySelector('.work-options button'))
  assert.ok(root.querySelector('.draft-mark'))
  await press('队伍')
  await choose('队友 1 元素', '火')
  assert.ok(root.querySelector('.draft-mark'))
  await click(root.querySelector('.profile-weapon'))
  await click(root.querySelector('.bow-choice[aria-label="猎弓"]'))
  assert.equal(root.querySelector('.draft-mark'), null)
  assert.ok(root.querySelector('.compare-tools'))
  await press('恢复基准')
  assert.equal(root.querySelector('.compare-tools'), null)
  await press('队伍')
  assert.ok(root.querySelector('.members label').textContent.includes('火'))
})

test('comparison keeps builds distinct while applying shared conditions and changing the reference', async t => {
  const { root, press } = mount(t, 'compare', ['local-1', 'local-2'])
  await press('元素战技')
  const ranks = () => [...root.querySelectorAll('.ca-out .y-score')]
  const amounts = () => ranks().map(r => amount(r.querySelector('strong')))
  const full = amounts()
  assert.equal(full.length, 2)
  assert.ok(full[0] > full[1] && full[1] > 0)
  assert.match(ranks()[0].textContent, /甲.*基准/)
  await choose('对比基准', '乙')
  assert.match(ranks()[1].textContent, /乙.*基准/)
  assert.match(ranks()[0].textContent, /\+\d+\.\d%/)
  await click(root.querySelector('.ca-hit td button'))
  assert.equal(amount(root.querySelector('dialog .trace-metric:first-child .trace-number span')), full[0])
  await click(root.querySelector('dialog [aria-label^="关闭"]'))
  await click(root.querySelector('.ca-options'))
  const actorLow = root.querySelector('input[aria-label="生命值不高于 50%"]')
  const weaponLow = root.querySelector('input[aria-label="护摩之杖 · 命中时生命值低于 50%"]')
  assert.ok(actorLow.checked && weaponLow.checked)
  await click(weaponLow)
  const half = amounts()
  assert.ok(half.every((value, index) => value < full[index]))
  await click(actorLow)
  assert.ok(amounts().every((value, index) => value < half[index]))
  const low = amounts()
  assert.equal(root.querySelector('.enemy-options'), null)
  await choose('火元素抗性', '50%')
  assert.ok(amounts().every((value, index) => value < low[index]))
  await press('全部重置')
  assert.deepEqual(amounts(), full)
})

test('杜林空队独立调整天之美赐，不改变黑蚀和角色课业', async t => {
  const { root, press, current, baseline } = mount(t, 'single', ['local-1'], '10000123', '15045', a => { a.weaponId = 11518 })
  const input = name => root.querySelector('.relic-control input[aria-label="' + name + '"]')
  await press('圣遗物')
  const full = current()
  for (const key of ['已完成魔女的课业', '20 秒内已施放战技', '魔导·秘仪生效']) assert.ok(input(key).checked)
  await click(input('魔导·秘仪生效'))
  const half = current()
  assert.ok(half < full)
  assert.equal(baseline(), full)
  await press('武器')
  assert.equal(root.querySelector('[data-key="weapon.11518.hex"] input').checked, false)
  await press('队伍')
  const actor = root.querySelector('[aria-label="已完成魔女的课业"]')
  assert.ok(actor.checked)
  await click(actor)
  assert.equal(current(), half)
  await press('圣遗物')
  assert.ok(input('已完成魔女的课业').checked)
  assert.equal(input('魔导·秘仪生效').checked, false)
  await click(input('已完成魔女的课业'))
  assert.equal(input('魔导·秘仪生效'), null)
  assert.ok(current() < half)
  await click(root.querySelector('.section-reset'))
  assert.equal(current(), full)
  await press('队伍')
  assert.equal(root.querySelector('[aria-label="已完成魔女的课业"]').checked, false)
})

test('穹境示现之夜的月兆单独进入基准，修改或重置队伍保留套装档位', async t => {
  const { root, press, current, baseline } = mount(t, 'single', ['local-1'], '10000120', '15041', a => { a.weaponId = 13433 })
  const level = () => root.querySelector('.relic-control [aria-label="月兆等级"]').textContent
  await press('圣遗物')
  const full = current()
  assert.match(level(), /满辉/)
  await choose('月兆等级', '初辉')
  const half = current()
  assert.ok(half < full)
  assert.equal(baseline(), full)
  await click(root.querySelector('.inspect-reference'))
  assert.match(root.querySelector('.reference-dialog table').textContent, /穹境示现之夜.*月兆等级满辉初辉/)
  await click(root.querySelector('.reference-dialog [aria-label^="关闭"]'))
  await press('队伍')
  await choose('队友 1 元素', '水')
  await choose('队伍月兆等级（含自身）', '满辉')
  await press('圣遗物')
  assert.match(level(), /初辉/)
  await press('队伍')
  await click(root.querySelector('.section-reset'))
  await press('圣遗物')
  assert.match(level(), /初辉/)
  assert.equal(current(), half)
  await press('设为基准')
  await choose('月兆等级', '无月兆')
  assert.ok(current() < half)
  assert.equal(baseline(), half)
  await press('恢复基准')
  assert.match(level(), /初辉/)
})

test('通用角色对比只修改对应四件套的月兆，重置恢复各自满辉', async t => {
  const { root, press } = mount(t, 'compare', ['local-1', 'local-2'], '10000120', '15041', (a, i) => {
    a.weaponId = 13433
    if (i === 1) for (const p of a.artifacts.slice(0, 4)) p.set = '15042'
  })
  const score = name => amount([...root.querySelectorAll('.ca-out .y-score')].find(r => r.textContent.includes(name)).querySelector('strong'))
  await click(root.querySelector('.ca-options'))
  await click(root.querySelector('[data-hit="burst.last"] .ca-row'))
  const a = score('甲'), b = score('乙')
  await choose('穹境示现之夜 · 月兆等级', '无月兆')
  assert.ok(score('甲') < a)
  assert.equal(score('乙'), b)
  await choose('纺月的夜歌 · 月兆等级', '初辉')
  assert.ok(score('乙') < b)
  await press('全部重置')
  assert.equal(score('甲'), a)
  assert.equal(score('乙'), b)
})

for (const [name, avatar, weaponId] of [['纳西妲', '10000073', 14511], ['甘雨', '10000037', 15502]]) {
  test(name + '的饰金之梦在空队调整人数并单独还原，关闭触发保留人数', async t => {
    const { root, press, current, baseline } = mount(t, 'single', ['local-1'], avatar, '15026', a => { a.weaponId = weaponId })
    const damage = () => current(name === '甘雨' ? 'arrow' : '')
    const field = label => root.querySelector('.relic-control [aria-label="' + label + '"]')
    const trigger = '8 秒内已触发元素反应'
    await press('圣遗物')
    const base = damage()
    assert.ok(field(trigger).checked)
    assert.match(field('同元素队友').textContent, /0 人/)
    await choose('同元素队友', '1 人')
    await click(field('异元素队友'))
    const options = document.querySelectorAll('[role="listbox"][aria-label="异元素队友"] [role=option]')
    assert.equal(options[3].getAttribute('aria-disabled'), 'true')
    await click(options[2])
    const summary = () => field(trigger).closest('.condition-group').querySelector('.condition-benefits')
    assert.doesNotMatch(field('同元素队友').closest('label').textContent, /当前/)
    assert.doesNotMatch(field('异元素队友').closest('label').textContent, /当前/)
    assert.equal(summary().textContent, '当前攻击力 +14% · 精通 +100')
    const active = damage()
    assert.ok(active > base)
    assert.equal(baseline(name === '甘雨' ? 'arrow' : ''), base)
    await click(field(trigger))
    assert.equal(damage(), base)
    assert.equal(field('异元素队友'), null)
    assert.equal(field('同元素队友'), null)
    assert.equal(summary(), null)
    await click(field(trigger))
    assert.equal(summary().textContent, '当前攻击力 +14% · 精通 +100')
    assert.equal(field('异元素队友').closest('.condition-group'), field(trigger).closest('.condition-group'))
    assert.match(field('异元素队友').textContent, /2 人/)
    await press('队伍')
    await choose('队友 1 元素', '火')
    await press('重置队伍')
    assert.equal(damage(), active)
    if (name === '纳西妲') {
      await press('武器')
      await choose('同元素队友', '3 人')
      assert.match(root.querySelector('.bow-effects').textContent, /精通 \+96/)
    }
    await press('圣遗物')
    assert.match(field('同元素队友').textContent, /1 人/)
    assert.match(field('异元素队友').textContent, /2 人/)
    await press('还原圣遗物')
    assert.match(field('同元素队友').textContent, /0 人/)
    assert.equal(summary().textContent, '当前攻击力 +0% · 精通 +0')
    if (name === '纳西妲') {
      await press('武器')
      assert.match(root.querySelector('.bow-effects').textContent, /精通 \+96/)
    }
  })

  test(name + '对比时饰金人数只影响穿戴四件套的配装', async t => {
    const { root, press } = mount(t, 'compare', ['local-1', 'local-2'], avatar, '15026', (a, i) => {
      a.weaponId = weaponId
      if (i === 1) a.artifacts[3].set = 'none'
    })
    await click(root.querySelector('.ca-options'))
    const hits = () => [...root.querySelectorAll('.ca-hit:first-child td')].map(amount)
    const before = hits()
    assert.equal(before.length, 2)
    await choose('饰金之梦 · 异元素队友', '2 人')
    await click(root.querySelector('button[aria-label="饰金之梦 · 同元素队友"]'))
    const opts = document.querySelectorAll('[role="listbox"][aria-label="饰金之梦 · 同元素队友"] [role=option]')
    assert.equal(opts[2].getAttribute('aria-disabled'), 'true')
    await click(opts[1])
    assert.ok(hits()[0] > before[0])
    assert.equal(hits()[1], before[1])
    await click(root.querySelector('input[aria-label="饰金之梦 · 8 秒内已触发元素反应"]'))
    assert.deepEqual(hits(), before)
    if (name === '甘雨') {
      await choose('队友 1 元素', '火')
      await click(root.querySelector('button[aria-label="还原饰金之梦"]'))
      assert.match(root.querySelector('button[aria-label="饰金之梦 · 同元素队友"]').textContent, /0 人/)
      assert.match(root.querySelector('button[aria-label="队友 1 元素"]').textContent, /火/)
      await choose('饰金之梦 · 同元素队友', '3 人')
      await click(root.querySelector('button[aria-label="重置队伍"]'))
      assert.match(root.querySelector('button[aria-label="饰金之梦 · 同元素队友"]').textContent, /3 人/)
    }
    await press('全部重置')
    assert.deepEqual(hits(), before)
    assert.match(root.querySelector('button[aria-label="饰金之梦 · 同元素队友"]').textContent, /0 人/)
    assert.ok(root.querySelector('input[aria-label="饰金之梦 · 8 秒内已触发元素反应"]').checked)
  })
}

test('星锋剑精二的额外共鸣在武器内调整，关闭旅行者强化不改武器', async t => {
  const { root, press } = mount(t, 'single', ['local-1'], '10000007-草', null, a => { a.weaponId = 11521 })
  await press('武器')
  const summary = () => root.querySelector('.bow-effects').textContent
  assert.doesNotMatch(summary(), /额外共鸣元素种类/)
  await choose('精炼等级', '精炼 2 阶')
  assert.match(summary(), /暴击伤害 \+6%.*额外共鸣元素种类.*额外暴击伤害 \+36%/)
  await choose('额外共鸣元素种类', '2 种')
  assert.match(summary(), /额外暴击伤害 \+12%/)
  await press('队伍')
  await click(root.querySelector('input[aria-label="已完成「空月之歌」第八幕"]'))
  assert.doesNotMatch(root.querySelector('.settings').textContent, /曾与.*元素共鸣/)
  await press('武器')
  assert.match(summary(), /额外暴击伤害 \+12%/)
})

test('温迪能在黎明破晓之史内独立试算普通命中和秘仪恢复档数', async t => {
  const { root, press } = mount(t, 'single', ['local-1'], '10000022', null, a => { a.weaponId = 15515 })
  await press('武器')
  await choose('命中前普攻增伤档数', '2 档')
  await choose('命中前战技增伤档数', '0 档')
  await choose('上一次命中的攻击', '普通攻击')
  const field = key => root.querySelector('[data-key="weapon.15515.' + key + '"]')
  const buffs = key => [...root.querySelectorAll('[data-benefit="weapon.15515.' + key + '"]')].map(s => s.textContent).join(' ')
  assert.match(buffs('dayHit'), /额外普攻增伤 \+10%/)
  await click(field('hex').querySelector('input'))
  assert.match(buffs('hex'), /额外普攻增伤 \+10%.*战技增伤 \+20%/)
  await press('还原武器')
  assert.equal(field('hex'), null)
})

test('千夜浮梦在武器栏独立试算，同异元素合计不超过三人，队伍重置不改被动', async t => {
  const { root, press, current, baseline } = mount(t, 'single', ['local-1'], '10000073', '15025', a => { a.weaponId = 14511 })
  const footer = () => root.querySelector('.settings .passive-note').textContent
  const summary = () => root.querySelector('.bow-effects').textContent
  assert.match(footer(), /同元素队友 0 人，异元素队友 0 人/)
  const initial = current()
  await press('武器')
  assert.match(summary(), /同元素队友.*精通 \+0.*异元素队友.*草元素伤害 \+0%.*与队伍和共鸣独立/)
  assert.ok(root.querySelector('.passive-label + .bow-desc')?.textContent.trim())
  assert.ok(!root.querySelector('.bow-effects input, .party-jump, .fixed-benefits'))
  await choose('同元素队友', '1 人')
  await click(root.querySelector('button[aria-label="异元素队友"]'))
  const options = [...document.querySelectorAll('[role="listbox"][aria-label="异元素队友"] [role=option]')]
  assert.equal(options[3].getAttribute('aria-disabled'), 'true')
  await click(options[2])
  assert.match(summary(), /精通 \+32.*草元素伤害 \+20%/)
  const boosted = current()
  assert.ok(boosted > initial)
  assert.equal(baseline(), initial)
  await press('角色')
  assert.match(footer(), /同元素队友 1 人，异元素队友 2 人/)
  await press('队伍')
  assert.ok(!root.querySelector('.weapon-party'))
  await choose('队友 1 元素', '火')
  await choose('队友 2 元素', '火')
  await choose('队友 3 元素', '雷')
  await press('武器')
  assert.match(summary(), /精通 \+32.*草元素伤害 \+20%/)
  await press('队伍')
  await press('重置队伍')
  assert.equal(current(), boosted)
  await press('武器')
  await choose('精炼等级', '精炼 5 阶')
  assert.match(summary(), /精通 \+64.*草元素伤害 \+52%/)
  await click(root.querySelector('.section-reset'))
  assert.equal(current(), initial)
  assert.match(summary(), /精通 \+0.*草元素伤害 \+0%/)
  await click(root.querySelector('.profile-weapon'))
  await click(root.querySelector('.bow-choice[aria-label="祭礼残章"]'))
  assert.doesNotMatch(summary(), /同元素队友|异元素队友/)
})

test('千夜浮梦对比共享本武器人数，按各自精炼结算', async t => {
  const { root } = mount(t, 'compare', ['local-1', 'local-2'], '10000073', '15025', (a, i) => {
    a.weaponId = 14511
    a.refinement = i ? 5 : 1
  })
  await click(root.querySelector('.ca-options'))
  const summary = () => root.querySelector('button[aria-label="千夜浮梦 · 异元素队友"]').closest('label').textContent
  const amounts = () => [...root.querySelectorAll('.ca-out .y-score strong')].map(amount)
  await choose('队友 1 元素', '火')
  assert.match(summary(), /精炼 1.*草元素伤害 \+0%.*精炼 5.*草元素伤害 \+0%/)
  const before = amounts()
  assert.equal(before.length, 2)
  await choose('千夜浮梦 · 异元素队友', '1 人')
  assert.match(summary(), /精炼 1.*草元素伤害 \+10%.*精炼 5.*草元素伤害 \+26%/)
  assert.ok(amounts().every((n, i) => n > before[i]))
  await choose('队友 1 元素', '未选择')
  assert.match(summary(), /精炼 1.*草元素伤害 \+10%.*精炼 5.*草元素伤害 \+26%/)
})

test('断浪长鳍沿用甘雨的总能量选择和自定义输入，下限取装备者的能量上限', async t => {
  const { root, press } = mount(t, 'single', ['local-1'], '10000052', undefined, a => { a.weaponId = 13416 })
  await press('武器')
  const total = () => root.querySelector('button[aria-label="队伍能量上限总和"]').textContent
  assert.match(total(), /90 点/)
  await choose('队伍能量上限总和', '240 点')
  assert.match(root.querySelector('.bow-effects').textContent, /28\.8%/)
  await choose('队伍能量上限总和', '自定义…')
  const input = root.querySelector('.bow-effects input')
  assert.equal(input.min, '90')
  assert.equal(input.max, '390')
  for (const value of ['60', '275']) {
    input.value = value
    input.dispatchEvent(new Event('input', { bubbles: true }))
    await nextTick()
    input.dispatchEvent(new Event('blur'))
    await nextTick()
    if (value === '60') assert.match(root.querySelector('.bow-effects [role=alert]').textContent, /90 至 390/)
  }
  assert.match(total(), /275 点/)
  assert.match(root.querySelector('.bow-effects').textContent, /33%/)
})

for (const view of ['single', 'compare']) {
  test('万叶命座和装备开关说明在切换前后可见，原计算说明保持不变 · ' + view, async t => {
    const { root, press } = mount(t, view, view === 'single' ? ['local-1'] : ['local-1', 'local-2'],
      '10000047', '15002', a => { a.weaponId = 11503; a.constellation = 6 })
    if (view === 'compare') await click(root.querySelector('.ca-options'))
    const hint = key => root.querySelector('input[aria-label*="' + key + '"]').closest('label').querySelector('small').textContent
    assert.match(hint('二命 · 流风秋野'), /精通.*不重复叠加/)
    assert.match(root.querySelector('input[aria-label*="二命 · 流风秋野"]').closest('label').textContent, /精通 \+200/)
    assert.match(hint('六命 · 施放千早振'), /风元素附魔.*0.2%/)
    await click(root.querySelector('input[aria-label^="六命 · 施放千早振"]'))
    assert.match(hint('六命 · 施放千早振'), /0.2%/)
    assert.match(root.querySelector(view === 'single' ? '.passive-note' : '.ca-notes').textContent, /流风秋野的直接伤害取施放时面板，扩散取命中时精通/)
    if (view === 'single') await press('武器')
    assert.match(hint('抗争之歌'), /攻击力.*12 秒/)
    if (view === 'single') await press('圣遗物')
    assert.match(hint('在场已扩散水'), /水元素抗性降低 40%/)
  })
}

test('安娜丝塔夏未加护的弓箭不带慈爱，战技与爆发的双星烁各有独立反应、数字和公式', async t => {
  const { root, row } = mount(t,'single',['local-1'],'10000149', null, a => { a.constellation = 0 })
  assert.equal(root.querySelector('[aria-label="辉映·星烁"]'), null)
  assert.equal(root.querySelector('[aria-label="极星圣裁加护"]'), null)
  await selectAttack('普通攻击')
  assert.ok(row('normal.1') && row('normal.6') && row('normal.10'))
  assert.equal(root.querySelector('tr .damage-form-tag'), null)
  for (const [view, target] of [['元素战技', 'skill.spear3'], ['元素爆发', 'burst.triumph']]) {
    await selectAttack(view)
    assert.equal(row(view === '元素战技' ? 'skill.1' : 'burst.1').querySelector('.damage-value').dataset.damageTone,'cryo')
    const alternatives = [...root.querySelectorAll('tr[data-hit]')].filter(el => el.dataset.hit.split('@')[0] === target)
    assert.equal(alternatives.length, 2)
    for (const [i, [name,tone]] of [['星超导','starSuperconductCryo'],['星扩散','starSwirlCryo']].entries()) {
      const hit = alternatives[i]
      assert.equal(hit.querySelector('.damage-form-tag'), null)
      assert.equal(hit.querySelector('th').textContent.split(name).length, 2)
      assert.equal(hit.querySelector('.damage-reaction-tag').dataset.reaction, name)
      assert.equal(hit.querySelectorAll('.damage-value[data-damage-tone="'+tone+'"]').length, 2)
      assert.equal(root.querySelector('.kind[data-damage-tone="'+tone+'"]').textContent, name)
      await click(hit.querySelector('.hit-amount'))
      assert.ok(root.querySelector('dialog .trace-number [data-damage-tone="'+tone+'"]'))
      await click(root.querySelector('dialog [aria-label^="关闭"]'))
    }
  }
  const field = root.querySelector('input[aria-label="处于极星辉域"]')
  assert.ok(field.checked)
  const label = '极星辉域 · 冰雷附着次数'
  const benefits = () => [...root.querySelector('[aria-label="'+label+'"]').closest('.condition-group').querySelectorAll('.current-benefit')].map(el=>el.textContent)
  const full = ['当前冰伤 +40% · 雷伤 +40%', '当前星超导基础反应系数 ×2.00（已满）']
  assert.deepEqual(benefits(),full)
  await choose(label,'0次')
  assert.deepEqual(benefits(),['当前冰伤 +29% · 雷伤 +29%', '当前星超导基础反应系数 ×1.45'])
  await choose(label,'11次')
  assert.deepEqual(benefits(),full)
  await click(field)
  assert.equal(root.querySelector('[aria-label="极星辉域 · 冰雷附着次数"]'), null)
  assert.match(row('burst.triumph').textContent, /星超导/)
  assert.ok(root.querySelector('tr[data-hit^="burst.triumph@"] [data-reaction="星扩散"]'))
})

test('万叶的独立扩散行与公式使用被扩散元素的颜色，攻击方式不重复列反应', async t => {
  const { root, press, row } = mount(t, 'single', ['local-1'], '10000047')
  await press('元素反应')
  await choose('命中前附着', '水附着')
  assert.equal(row().querySelector('td').dataset.damageElement, 'anemo')
  await click(row().querySelector('.hit-amount'))
  assert.doesNotMatch(root.querySelector('dialog').textContent, /独立反应伤害|等级系数\s*×\s*反应倍率/)
  await click(root.querySelector('dialog [aria-label^="关闭"]'))
  const proc = root.querySelector('tr[data-hit*=".reaction.swirl.hydro"]')
  assert.match(proc.textContent, /单次额外伤害/)
  assert.equal(proc.querySelector('td').dataset.damageElement, 'hydro')
  await click(proc.querySelector('.hit-amount'))
  const formula = [...root.querySelectorAll('dialog .trace-step')]
  const swirl = formula.find(el => el.getAttribute('aria-label').includes('扩散'))
  assert.equal(swirl.querySelector('.trace-total').dataset.damageElement, 'hydro')
  await click(root.querySelector('dialog [aria-label^="关闭"]'))
  const options = attackButtons(root).map(button => button.textContent.trim())
  assert.ok(options.includes('元素战技'))
  assert.ok(!options.includes('反应拆分'))
})

test('全局附着保留剧变反应独立试算与重置', async t => {
  const { root, press, current, row } = mount(t, 'single', ['local-1'], '10000016')
  await selectAttack('元素战技')
  await press('元素反应')
  await choose('命中前附着', '感电中')
  assert.match(root.querySelector('.settings').textContent, /剧变伤害单独列出/)
  assert.equal(row('skill.1').querySelector('.damage-reaction-tag').textContent, '蒸发')
  assert.doesNotMatch(row('skill.1').textContent, /超载/)
  assert.equal(root.querySelector('tr[data-hit$=".direct"]'),null)
  const overloadId = [...root.querySelectorAll('tr[data-hit]')].find(r => r.textContent.includes('超载')).dataset.hit
  const overload = current(overloadId)
  assert.equal(row(overloadId).querySelector('.damage-value').dataset.damageTone, 'overload')
  assert.equal(row('skill.1').querySelector('.damage-value').dataset.damageTone, 'pyro')
  assert.ok(overload > 0)
  await press('词条模拟')
  await click(row(overloadId).querySelector('input[type="radio"]'))
  assert.ok(row(overloadId).classList.contains('gain-focus'))
  await click(root.querySelector('[aria-label="增加固定攻击力"]'))
  assert.equal(current(overloadId), overload)
  await click(root.querySelector('[aria-label="增加元素精通"]'))
  assert.ok(current(overloadId) > overload)
  await click(root.querySelector('.work-options button'))
  await press('全部重置')
  await press('确认重置')
  assert.doesNotMatch(root.querySelector('.hit-window').textContent, /超载/)
})

test('杜林雷附着时两种形态的超载均独立列一次，各段直伤不叠加超载', async t => {
  const {root,press,row,current} = mount(t,'single',['local-1'],'10000123',null,a=>{a.constellation=2; a.weaponId=11518})
  assert.equal(root.querySelector('[aria-label="精质转变"]'),null)
  await press('元素反应')
  const scores = () => [...root.querySelectorAll('tr[data-hit]:not([data-support]):not([data-hit*=".reaction."])')].map(el=>[el.dataset.hit, current(el.dataset.hit)])
  for (const view of ['主要攻击','元素战技','元素爆发']) {
    if (view !== '主要攻击') await selectAttack(view)
    const plain = scores()
    await choose('命中前附着','雷附着')
    assert.deepEqual(scores(),plain)
    const extras = root.querySelectorAll('tr[data-hit*=".reaction.overload."]')
    assert.equal(extras.length,2)
    assert.match(extras[0].textContent,/白化.*单次额外伤害.*超载.*不可暴击/)
    assert.match(extras[1].textContent,/黑度.*单次额外伤害.*超载.*不可暴击/)
    assert.notEqual(current(extras[0].dataset.hit),current(extras[1].dataset.hit))
    assert.ok(current(extras[0].dataset.hit)>0)
    assert.equal(root.querySelectorAll('tr[data-hit] .damage-reaction-tag').length,2)
    assert.equal(extras[0].querySelector('.damage-reaction-tag').textContent,'超载')
    await click(row().querySelector('.hit-amount'))
    assert.match(root.querySelector('dialog').textContent,/剧变反应伤害单独结算/)
    assert.equal(root.querySelector('dialog .damage-reaction-tag'),null)
    await click(root.querySelector('dialog [aria-label^="关闭"]'))
    if (view === '主要攻击') {
      await click(extras[0].querySelector('.hit-amount'))
      await choose('查看伤害项','黑度 · 黑度法·如星阴燃 · 第3击 · 超载（火伤）')
      const dialog = root.querySelector('dialog')
      assert.match(dialog.textContent,/黑度法·如星阴燃 · 第3击 · 超载/)
      assert.match(dialog.textContent,/等级系数\s*×\s*反应倍率/)
      await click(dialog.querySelector('[aria-label^="关闭"]'))
    }
    await choose('命中前附着','无附着')
    assert.equal(root.querySelector('tr[data-hit*=".reaction.overload."]'),null)
  }
})

test('甘雨对比的超导独立成行，未命中的箭矢不触发超导，切换暴击列不计入直伤', async t => {
  const { root, row } = mount(t,'compare',['local-1','local-2'],'10000037')
  await click(root.querySelector('.ca-options'))
  assert.equal(row('chargedTotal'), null)
  const direct = () => ['arrow', 'bloom'].flatMap(id => [...row(id).querySelectorAll('td')].map(amount))
  const before = direct()
  await choose('命中前附着', '雷附着')
  assert.deepEqual(direct(), before)
  const proc = () => row('superconduct-charged')
  assert.equal(root.querySelectorAll('.ca-hit .damage-reaction-tag').length, 1)
  assert.equal(proc().querySelector('.damage-reaction-tag').textContent, '超导')
  assert.ok([...proc().querySelectorAll('td')].every(td => amount(td) > 0))
  await click(root.querySelector('input[aria-label="霜华矢直接命中"]'))
  assert.equal(row('arrow'), null)
  assert.ok(row('bloom'))
  assert.ok(proc())
  assert.equal(root.querySelector('[data-key="bloomElectro"]'), null)
  await choose('伤害类型','暴击伤害')
  assert.deepEqual([...proc().querySelectorAll('td')].map(td => td.textContent), ['不可暴击','不可暴击'])
  await choose('命中前附着','无附着')
  assert.equal(root.querySelector('[data-hit="superconduct-charged"]'),null)
})

test('菲米尼四命排在前面时，六命可切回三层，四命收益仍封顶两层', async t => {
  const { root } = mount(t,'compare',['local-1','local-2'],'10000085',undefined,(b,i) => { b.constellation = i === 0 ? 4 : 6 })
  await click(root.querySelector('.ca-options'))
  const label = '四命 · 冰元素反应层数'
  const column = index => [...root.querySelectorAll('.ca-hit')].map(tr=>tr.querySelectorAll('td')[index].textContent)
  await choose(label,'2层')
  const low = column(0), high = column(1)
  await choose(label,'3层')
  assert.match(root.querySelector('[aria-label="'+label+'"]').textContent, /3层/)
  assert.deepEqual(column(0), low)
  assert.notDeepEqual(column(1), high)
})

test('草旅行者双套对比共用附着并独立结算绽放，无逐段操作', async t => {
  const { root, press } = mount(t,'compare',['local-1','local-2'],'10000007-草',undefined,(b,i) => { b.constellation = i === 1 ? 6 : 0 })
  await press('元素爆发')
  await click(root.querySelector('.ca-options'))
  await choose('命中前附着','水附着')
  assert.equal(root.querySelector('.hit-options'), null)
  const cells = () => [...root.querySelectorAll('.ca-hit[data-hit^="burst.1.reaction.bloom."] td .damage-value')].map(amount)
  assert.equal(cells().length, 2)
  assert.ok(cells().every(n => n > 0))
  await choose('命中前附着','无附着')
  assert.deepEqual(cells(), [])
})

test('双套对比把超载独立成行，保持两套技能原值', async t => {
  const {root,press} = mount(t,'compare',['local-1','local-2'],'10000123')
  await press('元素爆发')
  const direct = () => [...root.querySelectorAll('.ca-hit:not([data-hit*=".reaction."]) td')].map(el=>el.textContent)
  const before = direct()
  assert.ok(before.length >= 4)
  await click(root.querySelector('.ca-options'))
  await choose('命中前附着','雷附着')
  assert.deepEqual(direct(),before)
  assert.doesNotMatch(root.querySelector('[role="group"][aria-label="攻击方式"]').textContent,/反应拆分/)
  const extras=root.querySelectorAll('.ca-hit[data-hit*=".reaction.overload."]')
  assert.equal(extras.length,2)
  assert.match(extras[1].textContent,/黑度.*超载/)
  assert.equal(extras[0].querySelectorAll('td button').length,2)
  assert.match(extras[0].textContent,/单次额外伤害.*超载/)
  assert.equal(root.querySelector('.ca-hit:not([data-hit*=".reaction."]) .damage-reaction-tag'),null)
  await click(extras[0].querySelector('td button'))
  assert.match(root.querySelector('dialog').textContent,/等级系数\s*×\s*反应倍率/)
})
test('全部角色使用同一套单人布局、条件开关和伤害列，不向本地配装写入试算值',async()=>{
  for(const {key} of loadoutCharacters){
    if(pilotKeys.includes(key))continue
    const close=[]
    try{
      const {root}=mount({after:fn=>close.push(fn)},'single',['local-1'],key,null,a=>{a.constellation=6})
      const panel=root.querySelector('.damage-work > .damage-single')
      assert.ok(panel,key)
      const text=selector=>[...panel.querySelectorAll(selector)].map(n=>n.textContent.trim())
      assert.equal(text('.profile > .summary .talent').length,3,key)
      assert.equal(text('.profile > .stats > div').length,8,key)
      assert.deepEqual(text('.work-panels > .dock > .report .hit-window thead th'),[panel.querySelector('[data-support]') ? '计算项' : '伤害项','期望伤害','暴击伤害'],key)
      assert.deepEqual(text('.editor > .categories button'),['角色','武器','圣遗物','队伍','敌人','元素反应'],key)
      assert.ok(panel.querySelector('.hit-window [data-hit] .hit-amount'),key)
      assert.equal(panel.querySelectorAll('.hit-window td:not(.state-text) .damage-value:is([data-damage-tone],[data-damage-element])').length,
        panel.querySelectorAll('.hit-window td:not(.state-text)').length,key)
      for(const node of panel.querySelectorAll('label.setting input[role="switch"]')){
        const field=node.closest('label')
        assert.ok(field.querySelector('small')?.textContent.trim(),key+' '+field.textContent)
        const group = field.closest('.condition-group') ?? field
        assert.equal(group.querySelectorAll('img').length,1,key+' '+group.textContent)
      }
      const other=mount({after:fn=>close.push(fn)},'compare',['local-1','local-2'],key,null,(build,i)=>{build.constellation=i?0:6})
      assert.equal(other.root.querySelectorAll('.ca-out .y-score .y-track').length,2,key)
      assert.ok(other.root.querySelector('.ca-base [aria-label="对比基准"]'),key)
      assert.ok(other.root.querySelector('.ca-table .ca-hit .ca-row[aria-pressed="true"]'),key)
    } finally {
      for (const fn of close)fn()
    }
  }
})

test('同名的三把「一心传」名刀可以按当前等级的副属性区分', async t => {
  const {root} = mount(t, 'single', ['local-1'], '10000047')
  await click(root.querySelector('.profile-weapon'))
  const options = [...root.querySelectorAll('.bow-choice')].filter(b => b.querySelector('b').textContent === '「一心传」名刀')
  assert.equal(options.length, 3)
  assert.equal(new Set(options.map(b => b.getAttribute('aria-label'))).size, 3)
  for (const b of options) assert.ok(b.getAttribute('aria-label').includes(b.querySelector('small').textContent))
})

test('赛索斯的瞑弦矢按重击结算，普攻按天赋列出各段且不再合计', async t => {
  const {root, row} = mount(t, 'single', ['local-1'], '10000097')
  await selectAttack('普通攻击')
  assert.equal(root.querySelector('[data-hit*=".total."]'), null)
  assert.equal(root.querySelector('[aria-label="瞑弦矢持续中"]'),null)
  assert.match(row('normal.2').textContent,/常态/)
  assert.match(row('normal.2@2').textContent,/瞑弦矢/)
  assert.ok(row('normal.3') && row('normal.5') && row('normal.11'))
})

test('达达利亚的普攻、瞄准和下落同时出现，近战技能独立显示', async t => {
  const {root, row} = mount(t, 'single', ['local-1'], '10000033')
  await selectAttack('普通攻击')
  assert.equal(root.querySelector('[aria-label="断流 · 攻击形态"]'),null)
  assert.ok(row('normal.1') && row('normal.7') && row('normal.13'))
  assert.equal(row('skill.1'), null)
  await selectAttack('元素战技')
  assert.ok(row('skill.1'))
  assert.equal(row('normal.1'), null)
})

test('米提亚稳态也能预览过载重击，切换面板不替换明细，零信标注明预览数量', async t => {
  const { root, row, current, press } = mount(t, 'single', ['local-1'], '10000136', null, a => { a.constellation = 0 })
  assert.equal(root.querySelector('[aria-label="律定·变量侦测"]'), null)
  await selectAttack('普通攻击')
  const ids = ['normal.4', 'normal.9', 'normal.detonate']
  const initial = ids.map(current)
  assert.match(row('normal.detonate').querySelector('th').textContent, /过载.*星超导/)
  assert.doesNotMatch(row('normal.detonate').querySelector('th').textContent, /×/)
  await choose('侦测炉心状态', '过载')
  assert.deepEqual(ids.map(current), initial)
  await choose('持有递变信标', '0层')
  assert.match(row('normal.detonate').querySelector('th').textContent, /过载 · 4 → 1 枚/)
  await selectAttack('元素战技')
  assert.ok(row('skill.1') && row('skill.2') && row('skill.3'))
  assert.match(row('skill.detonate').querySelector('th').textContent, /稳态 · 4 → 1 枚/)
  assert.doesNotMatch(row('skill.3').querySelector('th').textContent, /1 枚/)
  await press('设为基准')
  assert.match(row('skill.detonate').querySelector('th').textContent, /稳态 · 1 枚/)
})

test('万叶点按长按和低空高空分别显示，点击不同高度可查看各自公式', async t => {
  const { root, row, current } = mount(t, 'single', ['local-1'], '10000047')
  await selectAttack('元素战技')
  assert.ok(current('skill.1') < current('skill.3'))
  const low = 'skill.midare', high = 'skill.midare@4'
  assert.ok(current(low) < current(high))
  for (const id of [low, high]) {
    await click(row(id).querySelector('.hit-amount'))
    assert.equal(amount(root.querySelector('dialog .trace-number .damage-value')), current(id))
    await click(root.querySelector('dialog [aria-label^="关闭"]'))
  }
})

test('米提亚极星辉域按当前命座提示减抗，切回零命不残留命座说明或收益', async t => {
  const { root } = mount(t, 'single', ['local-1'], '10000136', null, a => { a.constellation = 0 })
  const field = () => root.querySelector('input[aria-label="处于极星辉域"]').closest('label')
  const hint = () => field().querySelector('small').textContent
  assert.equal(hint(), '强化星超导，降低敌人物抗 40%')
  for (const rank of [1, 2, 6, 0]) {
    await choose('角色命座', rank + ' 命')
    if (rank < 2) {
      assert.equal(hint(), '强化星超导，降低敌人物抗 40%')
      assert.doesNotMatch(field().textContent, /二命|雷抗|冰抗|抗性降低/)
    } else {
      assert.match(hint(), /二命.*炉心.*雷抗和冰抗/)
      assert.match(field().closest('.condition-group').textContent, /当前冰抗、雷抗 −20%/)
    }
  }
  await choose('角色命座', '2 命')
  await choose('侦测炉心状态', '离场')
  assert.doesNotMatch(field().closest('.condition-group').textContent, /当前冰抗、雷抗/)
  await click(root.querySelector('.section-reset'))
  assert.equal(hint(), '强化星超导，降低敌人物抗 40%')
})

test('冰神对比按每套配装的突破等级显示冰雷增伤与星超导系数',async t=>{
  const {root}=mount(t,'compare',['local-1','local-2'],'10000149',null,(a,i)=>{
    a.level=60
    a.ascension=i?4:3
  })
  await click(root.querySelector('.ca-options'))
  const label='极星辉域 · 冰雷附着次数'
  await choose(label,'11次')
  const group=root.querySelector('[aria-label="'+label+'"]').closest('.condition-group')
  const lines=[...group.querySelectorAll('.current-benefit')].map(el=>el.textContent)
  assert.equal(lines.length,4)
  assert.match(lines[0],/冰伤 \+39% · 雷伤 \+39%$/)
  assert.match(lines[1],/星超导基础反应系数 ×1.95$/)
  assert.match(lines[2],/冰伤 \+40% · 雷伤 \+40%$/)
  assert.match(lines[3],/星超导基础反应系数 ×2.00（已满）$/)
})

test('米提亚混合命座对比按各自配装说明极星辉域', async t => {
  const { root } = mount(t, 'compare', ['local-1', 'local-2'], '10000136', null, (a,i) => { a.constellation = i ? 2 : 0 })
  await click(root.querySelector('.ca-options'))
  const field = root.querySelector('input[aria-label="处于极星辉域"]').closest('label')
  const hints = [...field.querySelectorAll('small:not(.current-benefit)')].map(el => el.textContent)
  assert.equal(hints.length, 2)
  assert.match(hints[0], / · 强化星超导，降低敌人物抗 40%$/)
  assert.match(hints[1], / · 强化星超导，降低敌人物抗 40%.*二命.*雷抗和冰抗/)
})

test('芙宁娜的形态和气氛值按本套命座切换，重置后恢复满增益',async t=>{
  const {root,press,current}=mount(t,'single',['local-1'],'10000089',null,a=>{a.constellation=2})
  await selectAttack('元素战技')
  assert.match(root.querySelector('.hit-window').textContent,/乌瑟勋爵/)
  const max=current('skill.3')
  await change('万众狂欢 · 气氛值',400)
  const reduced=current('skill.3')
  assert.ok(reduced<max)
  await choose('始基力属性','芒性')
  assert.match(root.querySelector('tr[data-hit="skill.3"]').textContent,/荒性/)
  assert.equal(current('skill.3'),reduced)
  assert.doesNotMatch(root.querySelector('.hit-window').textContent,/无此项/)
  await click(root.querySelector('.section-reset'))
  await press('角色')
  await selectAttack('元素战技')
  assert.equal(current('skill.3'),max)
})
test('杜林直接并列两种形态的主要攻击，冰附着显示融化，改天赋只比较同一形态', async t => {
  const {root, press} = mount(t, 'single', ['local-1'], '10000123', null, a => {
    a.constellation = 2
    a.weaponId = 11518
  })
  const table = () => root.querySelector('.hit-window').textContent
  assert.match(table(), /转变·白化之是.*白化法·如光流变 · 第1击.*白化法·如光流变 · 第3击.*白焰之龙/)
  assert.doesNotMatch(table(),/一段伤害|合计/)
  assert.equal(root.querySelectorAll('.hit-window tr[data-hit]:not([data-support])').length,12)
  assert.match(root.querySelector('.settings').textContent,/当前攻击力 .*\/ 2,500间歇攻击增伤 .*\/ 75%距满还需/)
  assert.equal(root.querySelector('[aria-label="精质转变"]'),null)
  assert.match(table(), /期望伤害.*暴击伤害.*黑度之否 · 第3击.*黑度法·如星阴燃 · 第3击.*黑蚀之龙/)
  assert.doesNotMatch(table(),/基准|新增|移除|无此项/)
  assert.equal(root.querySelector('.section-reset'),null)
  await press('元素反应')
  await choose('命中前附着', '冰附着')
  assert.equal(root.querySelectorAll('tr[data-hit] .damage-reaction-tag').length,12)
  assert.match(table(),/融化/)
  assert.doesNotMatch(table(),/融化 ×/)
  await press('角色')
  await choose('战技天赋等级','7 级')
  assert.match(table(),/基准.*当前.*黑蚀之龙/)
  assert.doesNotMatch(table(),/新增|移除|无此项/)
  await click(root.querySelector('.section-reset'))
  assert.match(table(),/白焰之龙.*融化/)
  assert.doesNotMatch(table(),/基准/)
  await press('队伍')
  const witch = root.querySelector('[aria-label="已完成魔女的课业"]')
  assert.ok(witch.checked)
  await click(witch)
  assert.ok(!witch.checked)
  await click(root.querySelector('.section-reset'))
  assert.ok(witch.checked)
  await press('武器')
  assert.match(root.querySelector('.passive-label + .bow-desc').textContent,/白昼之刃/)
  assert.equal(root.querySelector('.bow-effects button.passive'),null)
  assert.match(root.querySelector('.fixed-benefits').textContent,/爆发暴伤.*16%/)
  const passive = root.querySelector('[data-condition="weapon.11518.blade"]')
  assert.match(passive.querySelector('.group-buffs').textContent, /攻击力.*20%/)
  assert.doesNotMatch(passive.textContent, /\+15%/)
})

test('极星辉域开关和附着次数共用图标，关闭后保留次数，还原后恢复默认值', async t => {
  const { root, press } = mount(t, 'single', ['local-1'], '10000149')
  const group = () => root.querySelector('[data-condition="actor.polarField"]')
  const main = () => group().querySelector('input[role="switch"]')
  const count = () => group().querySelector('[data-key="actor.polestar"]')
  assert.equal(group().querySelectorAll('img').length, 1)
  assert.equal(count().querySelector('b').textContent, '冰雷附着次数')
  assert.equal(group().lastElementChild.className, 'condition-benefits')
  await choose('极星辉域 · 冰雷附着次数', '4次')
  const active = group().textContent
  await click(main())
  assert.equal(count(), null)
  assert.equal(group().querySelector('.condition-benefits'), null)
  await click(main())
  assert.equal(group().textContent, active)
  await press('还原角色')
  assert.match(count().textContent, /12次/)
})

test('夜兰的持续时间和增伤归在玄掷玲珑内，移除连续协同的轮次设置', async t => {
  const { root } = mount(t, 'single', ['local-1'], '10000060')
  const group = root.querySelector('[data-condition="actor.dice"]')
  assert.match(group.querySelector('.current-benefit').textContent, /50%/)
  await choose('玄掷玲珑已持续', '4秒')
  assert.match(group.querySelector('.current-benefit').textContent, /15%/)
  await click(group.querySelector('input'))
  assert.equal(group.querySelector('.current-benefit'), null)
  assert.equal(group.querySelector('[data-key="actor.diceTime"]'), null)
  assert.equal(root.querySelector('[data-key="actor.interval"]'), null)
  await click(group.querySelector('input'))
  assert.match(group.querySelector('.current-benefit').textContent, /15%/)
})

test('雷电将军队伍估算的消耗、触发次数及计算结果共用一个分组', async t => {
  const { root, press } = mount(t, 'single', ['local-1'], '10000052')
  await press('队伍')
  const group = root.querySelector('[data-condition="party.gather"]')
  await click(group.querySelector('input'))
  await change('万千的愿望有效触发次数', 4)
  assert.match(group.querySelector('.condition-benefits').textContent, /愿力 8 \/ 60 层/)
  await click(group.querySelector('input'))
  assert.equal(group.querySelectorAll('label').length, 1)
  assert.equal(group.querySelector('.current-benefit'), null)
  await click(group.querySelector('input'))
  assert.match(group.querySelector('.condition-benefits').textContent, /愿力 8 \/ 60 层/)
})

test('珐露珊六命预览保留风压坍陷，祈风之赐关闭后七窟遗智不参与伤害', async t => {
  const { root, current } = mount(t, 'single', ['local-1'], '10000076', null, a => { a.constellation = 6 })
  const main = () => root.querySelector('[data-key="actor.prayer"] input')
  const sub = () => root.querySelector('[data-key="actor.wisdom"] input')
  await selectAttack('元素战技')
  assert.ok(sub().checked)
  await click(main())
  const off = current('skill.vortex')
  assert.equal(sub(), null)
  await click(main())
  assert.ok(current('skill.vortex') > off)
  await click(sub())
  await click(main())
  assert.equal(current('skill.vortex'), off)
  await click(main())
  assert.equal(sub().checked, false)
})

test('沃雅妮莎实页分别更新爆发、战技和生命转化，关闭后没有残留收益', async t => {
  const {root} = mount(t,'single',['local-1'],'10000140')
  const field = key => root.querySelector('[data-key="actor.' + key + '"]')
  const text = key => field(key).textContent
  assert.match(text('horn'),/当前战技 Lv\.10 · 水抗、冰抗 −30%/)
  assert.match(text('song'),/当前爆发 Lv\.10 · 爆发增伤 \+86\.4%/)
  assert.match(text('chorus'),/当前生命上限 .+ \/ 65,000.*附加值 \+0 \/ 3,500.*未超过转化门槛/)
  await choose('战技天赋等级','9 级')
  assert.match(text('horn'),/当前战技 Lv\.9 · 水抗、冰抗 −28\.5%/)
  assert.match(text('song'),/当前爆发 Lv\.10/)
  await choose('爆发天赋等级','9 级')
  assert.match(text('song'),/当前爆发 Lv\.9 · 爆发增伤 \+81\.6%/)
  for (const key of ['horn','song','chorus']) {
    const content = text(key)
    await click(field(key).querySelector('input'))
    assert.equal(field(key).querySelector('.current-benefit'),null)
    await click(field(key).querySelector('input'))
    assert.equal(text(key),content)
  }
})

test('两套沃雅妮莎按各自面板、天赋与命座显示增益', async t => {
  const {root} = mount(t,'compare',['local-1','local-2'],'10000140',null,(a,i)=>{
    if (i) a.constellation = 6
  })
  await click(root.querySelector('.ca-options'))
  const gains = key=>[...root.querySelectorAll('[data-key="actor.'+key+'"] .current-benefit')].map(n=>n.textContent)
  assert.ok(gains('song').some(v=>v.startsWith('甲 · 爆发 Lv.10') && v.includes('86.4%')))
  assert.ok(gains('song').some(v=>v.startsWith('乙 · 爆发 Lv.') && !v.includes('86.4%')))
  assert.deepEqual(gains('song').filter(v=>v.includes('水伤、冰伤')),['乙 · 水伤、冰伤 +60%'])
  assert.equal(gains('chorus').filter(v=>v.includes(' / 65,000')).length,2)
})

test('尼可的尘光七谕和天之美赐不新增攻击分组，护盾仍在元素战技中', async t => {
  const { root } = mount(t,'single',['local-1'],'10000131','15045',a => { a.weaponId = 14523 })
  assert.ok(!attackButtons(root).some(button => button.textContent.includes('装备')))
  await selectAttack('元素战技')
  assert.match(root.querySelector('.report').textContent,/炽光护盾/)
  assert.equal(root.querySelector('.report [data-hit^="gear."]'),null)
})

test('对比中仅装备附伤可单独查看，辅助收益不混入附伤', async t => {
  const { root, press } = mount(t,'compare',['local-1','local-2'],'10000037',undefined,
    (a,i) => { a.weaponId = i ? 15501 : 15401 })
  const tabs = root.querySelector('.ca-table .y-tabs')
  assert.doesNotMatch(tabs.textContent,/装备效果/)
  await press('装备附伤')
  assert.match(root.querySelector('.ca-table').textContent,/天空之翼/)
  assert.equal(root.querySelector('.ca-table [data-hit^="gear."]'),null)
})

test('甘雨的装备附伤可以更改物抗，海染泡沫在对比与展柜中均不可暴击', async t => {
  const {root, press, row} = mount(t,'compare',['local-1','local-2'],'10000037','15022',
    (a,i) => { a.weaponId = i ? 15501 : 15303 })
  await press('装备附伤')
  await click(root.querySelector('.ca-options'))
  const value = () => amount(row('set-clam').querySelector('td'))
  assert.equal(value(),24300)
  await choose('物理抗性','50%')
  assert.equal(value(),13500)
  await choose('伤害类型','暴击伤害')
  assert.match(row('set-clam').textContent,/不可暴击/)
  assert.ok(amount(row('weapon-harp').querySelectorAll('td')[1]) > 0)
  await press('元素战技')
  await click(root.querySelector('.ca-table [data-hit^="utility."] .ca-row'))
  assert.doesNotMatch(root.querySelector('.ca-options').textContent,/冰抗|物抗/)
  const { gear, build } = fixture('10000037')
  const artifacts = build.artifacts.map(a => ({ ...a, set:'15022' }))
  const card = showcase(t,'10000037',{...gear,weaponId:15303,artifacts})
  const extra = [...card.root.querySelectorAll('details')].find(el => el.querySelector('summary b').textContent === '装备附伤')
  assert.match(extra.querySelector('tbody').textContent,/泡沫爆炸.*不可暴击/)
})

test('芭芭拉纯治疗的配装对比不带暴击或期望伤害标签', async t => {
  const {root,press}=mount(t,'compare',['local-1','local-2'],'10000014')
  await press('元素爆发')
  assert.equal(root.querySelector('.ca-table table').getAttribute('aria-label'),'元素爆发的技能效果')
  assert.equal(root.querySelector('.ca-title [aria-label="伤害类型"]'),null)
})

test('芭芭拉无直伤的爆发可看、可点、可比较且无需选择暴击类型', async t => {
  const {root,row} = mount(t,'single',['local-1'],'10000014')
  await selectAttack('元素爆发')
  const skill = () => row('sustain.miracle')
  assert.equal(skill().querySelector('td').colSpan,2)
  assert.equal(skill().querySelector('.damage-value').dataset.damageElement,'hydro')
  assert.doesNotMatch(root.querySelector('.report').textContent,/暴击|物伤|水伤/)
  await click(skill().querySelector('button'))
  assert.match(root.querySelector('dialog').textContent,/生命上限.*治疗加成/)
  await click(root.querySelector('[aria-label="关闭计算详情"]'))
  await choose('爆发天赋等级','7 级')
  assert.equal(skill().querySelectorAll('td').length,3)
  assert.equal(root.querySelector('[aria-label="对比伤害类型"]'),null)
  assert.ok(skill().querySelector('.diff'))
})

test('心海的单次治疗跟随生命词条变化，模拟详情显示两侧取值', async t => {
  const {root,press,row} = mount(t,'single',['local-1'],'10000054')
  assert.ok(row('sustain.jellyfish'))
  await selectAttack('元素战技')
  const heal = () => row('sustain.jellyfish')
  await press('词条模拟')
  await click(heal().querySelector('input'))
  assert.match(root.querySelector('.gain-target').textContent,/化海月/)
  assert.doesNotMatch(root.querySelector('.gain-target').textContent,/暴击|期望/)
  await click(root.querySelector('[aria-label="增加固定生命值"]'))
  const cells = heal().querySelectorAll('td')
  assert.ok(amount(cells[1])>amount(cells[0]))
  assert.match(cells[2].textContent,/\+/)
  await click(root.querySelector('.gain-target'))
  assert.match(root.querySelector('dialog').textContent,/模拟前.*生命上限.*模拟后.*生命上限/s)
})

test('钟离护盾可对比两套配装，切换暴击类型不影响盾量', async t => {
  const {root} = mount(t,'compare',['local-1','local-2'],'10000030')
  const shield = () => root.querySelector('[data-hit="sustain.jade"]')
  const cells = () => [...shield().querySelectorAll('td')].map(amount)
  const initial = cells()
  assert.notEqual(initial[0],initial[1])
  await choose('伤害类型','暴击伤害')
  assert.deepEqual(cells(),initial)
  await click(shield().querySelectorAll('td button')[1])
  assert.match(root.querySelector('dialog').textContent,/基准.*护盾强效.*当前.*护盾强效/s)
  assert.equal(root.querySelector('.ca-title [aria-label="伤害类型"]'),null)
})
