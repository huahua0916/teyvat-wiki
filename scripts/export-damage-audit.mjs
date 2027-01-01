// Run from the project root with Node 24+ and @oai/artifact-tool available.
// A symlink to this script next to an external node_modules also works with
// node --preserve-symlinks-main. The output path can be overridden with argv[2].
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { FileBlob, SpreadsheetFile, Workbook } from '@oai/artifact-tool'

const root = resolve('app/calculator')
const moduleAt = file => import(pathToFileURL(join(root, file)).href)
const { supportNames, formatSupport } = await moduleAt('damage/support/view.ts')
const { weaponSupportRules, artifactSupportRules } = await moduleAt('damage/support/gear.ts')
const { damageConfigs, talentConfigs, weaponConfigs, artifactConfigs } = await moduleAt('damage/config/index.ts')
const { highlightConfigs, highlightIds, hitCountSuffix, standbyAttacks } = await moduleAt('damage/config/highlights.ts')
const { actionControls } = await moduleAt('damage/config/conditions.ts')
const { characterGroups } = await moduleAt('damage/config/character-groups.ts')
const { weaponGroups } = await moduleAt('damage/config/weapons/groups.ts')
const { artifactGroups } = await moduleAt('damage/config/artifacts/groups.ts')
const { artifactBenefitLines, artifactPassiveLines } = await moduleAt('damage/config/artifacts/benefits.ts')
const { ganyuActorBenefit } = await moduleAt('damage/config/pilots/ganyu.ts')
const { replaceWeapon } = await moduleAt('damage/trial.ts')
const { applyBundle } = await moduleAt('ganyu/artifact-edit.js')
const { loadoutMembers, loadoutShowcases } = await moduleAt('loadout-roster.ts')
const { parseCharacterBackup, showcaseRosters } = await moduleAt('../domain/my-characters.ts')
const { formPlan } = await moduleAt('damage/config/forms/index.ts')
const { conditionList } = await moduleAt('damage/condition-list.ts')
const { fieldKey, includesHit } = await moduleAt('damage/config/forms/types.ts')
const { evaluateForms } = await moduleAt('damage/forms.ts')
const { actorBenefitLines, actorHint } = await moduleAt('damage/actor-hints.ts')
const { weaponLayout } = await moduleAt('damage/weapon-view.ts')
const { damageBuild, damageSetup } = await moduleAt('ganyu/damage-report.ts')
const { createConfig, evaluate: evaluateGanyu } = await moduleAt('ganyu/single-report.js')
const { passiveLayout } = await moduleAt('ganyu/damage-weapon.js')
const { polestarEffect, polestarLimit } = await moduleAt('damage/mechanics/direct.ts')
const { reactionTitle, reactionView } = await moduleAt('damage/reaction-view.ts')
const { createScene } = await moduleAt('damage/scene.ts')
const { attributeConfigs, travelerResonances } = await moduleAt('damage/config/attributes.ts')
const { lunarByActor } = await moduleAt('damage/config/lunar.ts')
const { stellarByActor } = await moduleAt('damage/config/stellar.ts')
const { resolveHits, talentInfo, talentParam, talentRepeat } = await moduleAt('damage/basic.ts')
const { loadoutCharacters, loadoutProfile, newLoadout } = await moduleAt('loadout.ts')
const { bladeSamples } = await moduleAt('../../scripts/lib/test-build-blades.mjs')
const { polearmSamples } = await moduleAt('../../scripts/lib/test-build-polearms.mjs')
const { rangedSamples } = await moduleAt('../../scripts/lib/test-build-ranged.mjs')
const sampleEquipment = { ...bladeSamples, ...polearmSamples, ...rangedSamples }
const destination = resolve(process.argv[2] ?? 'outputs/01a2c0f4-c82e-7680-b327-8fa26ad4b95d/全角色伤害配置核查表-技能与辅助效果.xlsx')
const previews = await fs.mkdtemp(join(tmpdir(),'damage-audit-'))
const output = join(previews, 'audit.xlsx')
const version = JSON.parse(await fs.readFile(join(root, 'damage/talents.json'), 'utf8')).source

const element = { pyro:'火', hydro:'水', anemo:'风', electro:'雷', dendro:'草', cryo:'冰', geo:'岩', physical:'物理' }
const color = { 火:'#A6482C', 水:'#275BA2', 风:'#267D68', 雷:'#744A9F', 草:'#56772D', 冰:'#28708E', 岩:'#926A20', 物理:'#59616A' }
const group = { normal:'普通攻击', skill:'元素战技', burst:'元素爆发', plunge:'下落攻击', charged:'重击', extra:'附加伤害' }
const stats = {
  atk:'攻击力', def:'防御力', hp:'生命上限', baseAtk:'基础攻击力', em:'元素精通', er:'元素充能效率',
  flat:'固定值', cr:'暴击率', cd:'暴击伤害', healing:'治疗加成', bonus:'伤害加成',
  defDown:'降低防御', shred:'降低抗性', multiplier:'倍率', ignoreDef:'无视防御',
  hpPct:'生命值百分比', atkPct:'攻击力百分比', defPct:'防御力百分比',
  reactionBonus:'反应增伤', elevate:'擢升', baseBonus:'基础伤害增幅',
}
const reactionNames = {
  stellar:'星烁', starSwirl:'星扩散', starSuperconduct:'星超导', lunarCharged:'月感电',
  lunarCrystallize:'月结晶', lunarBloom:'月绽放', superconduct:'超导', swirl:'扩散',
  electroCharged:'感电', spread:'蔓激化', burning:'燃烧', bloom:'绽放', hyperbloom:'超绽放',
  burgeon:'烈绽放', vaporize:'蒸发', melt:'融化', aggravate:'超激化', overload:'超载',
}
const effects = {
  modifier:'伤害修正', panel:'面板属性', talentLevel:'天赋等级', kind:'伤害类别', reaction:'反应增伤',
  reactionFlat:'反应伤害值', resistance:'降低抗性', defense:'降低防御', baseAttack:'基础攻击力',
  reactionCrit:'反应暴击', infuse:'元素附魔', hide:'隐藏技能段',
  copy:'衍生技能段', strike:'额外技能段', select:'选择技能段', note:'计算说明', infusion:'附魔',
  stat:'面板属性', baseAtk:'基础攻击力', blade:'火焰之刃', bonus:'伤害加成', conviction:'罪罚裁断',
  sweeping:'大扫除', crit:'暴击率', shred:'降低抗性', paramita:'生命转攻击', bloodBlossom:'血梅香',
  alternate:'替换倍率', beforeWeapon:'武器换算前', absorb:'元素转化', swirl:'扩散', crimson:'血赤',
  autumnField:'流风秋野', resolve:'愿力', eye:'雷罚恶曜之眼', pierce:'无视防御', visitor:'队伍外触发',
  adapt:'妙转随心', insight:'净善摄受明论', coreCrit:'草原核暴击', awakening:'慧明缘觉智论', palace:'摩耶之殿',
  polestar:'极星辉域',
}
const partyNames = {
  sameOther:'同元素和异元素队友', cryoElectro:'冰和雷元素队友', liyue:'璃月队友', hydro:'水元素队友',
  elements:'元素种类', totalEnergy:'队伍能量上限', moon:'月兆状态', magicHand:'手法层数',
  vulture:'异元素增益', chain:'碎链层数', witch:'魔女的课业',
}
const names = { ...element, ...group, ...stats, ...reactionNames, attacks:'普攻、重击和下落攻击', all:'全部', A:'普攻天赋', E:'战技天赋', Q:'爆发天赋' }
const describe = value => Array.isArray(value) ? value.map(describe).join('、') : names[value] ?? value
const lines = (...values) => [...new Set(values.flat().filter(value => value != null && value !== ''))].join('\n') || null
const requirements = {
  '!actor.dawn':'未处于黎明的火附魔阶段', healthyEnemy:'敌人生命值高于 50%', 'actor.shieldEnd':'护心铠结束或破裂',
  electro:'目标带雷附着', pyro:'目标带火附着',
  ...Object.fromEntries(['pyro','hydro','electro','cryo'].map(e => ['absorbed.'+e, '战技或爆发接触' + element[e] + '元素'])),
  '!actor.hold':'点按千早振', 'actor.hold':'长按千早振', 'actor.skillElement':'千早振接触可转化元素',
  'actor.burstElement':'流风秋野发生元素转化', canGather:'突破 1 阶、已有队友或已启用愿力估算',
  electroAlly:'开启愿力估算且有雷元素队友', otherAlly:'开启愿力估算且有非雷元素队友',
  'party.gather':'开启愿力估算', '!party.gather':'手动设置愿力', onField:'角色在前台',
  'actor.dice':'玄掷玲珑生效',
  beforeC4:'未解锁四命', alliedPalace:'摩耶之殿内，角色在前台且有队友', marked:'目标带有蕴种印',
  markedOnField:'目标带有蕴种印且角色在前台', 'actor.karmic':'灭净三业·业障除生效',
}
const requirement = key => {
  if (!key) return null
  if (typeof key === 'function') return '按场景判定'
  assert.ok(requirements[key], '缺少条件说明 ' + key)
  return requirements[key]
}
const gate = c => lines(c.gate && (c.gate[0] === 'a' ? '突破' + c.gate[1] + '阶' : c.gate[1] + '命'),
  c.ascension && '突破' + c.ascension + '阶', c.constellation && c.constellation + '命', requirement(c.when),
  c.test ? '按场景判定' : null)
const formatTerm = t => t.talent ? group[t.talent] + ' P' + t.param + (t.factor != null ? ' × ' + t.factor : '') : '固定倍率'
const settlement = hit => hit.talentTotal ? '图鉴总倍率' : '单次命中'
const totalHint = '直接采用图鉴总倍率，不推算命中次数、附着反应或逐次附加值。'
const tally = field => typeof field === 'function' ? '按场景计算' : field
const blank = value => value == null ? null : value
const asText = v => typeof v === 'string' ? v.replaceAll('；','。') : blank(v)
const hints = rule => lines(Object.entries(rule.hints ?? {}).map(([key, text]) => key + '　' + text))
const defaults = rule => typeof rule.defaults === 'function' ? '按角色和场景判定'
  : lines(Object.entries(rule.defaults ?? {}).map(([key, n]) => key + ' = ' + n))
const reactionScope = weapon => {
  const extra = weapon.lunar ?? weapon.stellar
  if (!extra) return weapon.exclusion?.note
  const label = extra.type !== 'all' ? describe(extra.type) : weapon.lunar ? '月曜' : '星烁'
  return label + '专属增益只对适用角色的' + label + '直伤生效。'
}
const weaponRows = Object.values(weaponConfigs).map(w => [
  w.name, String(w.id), w.weaponType, w.passiveName || '无被动', w.maxRefinement,
  w.inactive === 'noPassive' ? '无被动' : w.inactive === 'utility' ? '功能效果' :
    w.proc ? (w.apply ? '属性和单次追击' : '单次独立追击') : '属性或增益',
  partyNames[w.party], lines(defaults(w),w.lunar?.defaults && '月曜角色　' + defaults(w.lunar),
    w.stellar?.defaults && '星烁角色　' + defaults(w.stellar)),
  hints(w), lines(reactionScope(w), w.shieldHint, w.fieldHint, w.stellar?.fieldHint),
  w.ranks[0]?.description, w.ranks.length > 1 ? w.ranks.at(-1).description : null, w.ganyu?.note, weaponSupportRules[w.id] ? '有独立结算' : '不单列',
])
const setRows = Object.values(artifactConfigs).sort((a, b) => a.catalogId - b.catalogId).map(s => [
  s.name, String(s.catalogId), s.id, s.rarity, s.one || s.two, s.four || null, defaults(s), hints(s),
  lines(s.defaults?.same != null ? '同元素和异元素队友' : null, s.defaults?.moon != null ? '月兆等级' : null, s.defaults?.witch != null ? '魔女的课业' : null,
    s.defaults?.hex != null ? '魔导·秘仪' : null),
  lines(s.fieldHint, s.shieldHint, s.highHint, s.superconductHint, s.lunarFieldHint), s.ganyu.note, artifactSupportRules[s.id] ? '有独立结算' : '不单列',
])

// Group adjacent ranks only. A hint can change at several constellations,
// and a field bonus may independently change with ascension.
function rankText(resolveHint, unit = '命', first = 0) {
  const spans = []
  for (let i = first; i <= 6; i++) {
    const text = resolveHint(i)
    if (spans.length && spans.at(-1).text === text) spans.at(-1).end = i
    else spans.push({ start:i, end:i, text })
  }
  return lines(spans.filter(s => s.text).map(({ start, end, text }) => {
    if (start === 0 && end === 6) return text
    const range = start === end ? String(start) : start + '–' + end
    const prefix = (unit === '阶' ? '突破 ' : '') + range + ' ' + unit + '　'
    return text.split('\n').map(line => prefix + line).join('\n')
  }))
}
const controlHint = f => f?.hintAt ? rankText(f.hintAt) : f?.hint
// Include optional and constellation-gated fields even when the default
// character build cannot enter the field. Use the same two lines as the UI.
function polestarPreview(profile, build) {
  const trial = {...build,constellation:6}
  const scene = createScene({a:trial})
  const parent = characterGroups(profile.character.key)['actor.polestar']?.parent
  assert.ok(parent, profile.character.key + ' 缺少极星辉域开关')
  scene.values[parent] = 1
  scene.values['actor.polestar'] = polestarLimit
  const report = evaluateForms(profile,trial,scene)
  const field = report.controls.find(c=>c.key==='actor.polestar')
  assert.ok(field, profile.character.key + ' 未显示极星辉域附着次数')
  const gains = actorBenefitLines(field,report,'当前')
  assert.ok(gains.length)
  return lines('满层时',gains)
}
const polestarRange = [0,1,polestarLimit].map(n=>{
  const { coefficient, bonus } = polestarEffect(n)
  return { n, factor:'×'+coefficient.toFixed(2), percent:'+'+Math.round(bonus*100)+'%' }
})
function fieldHint(field) {
  if (!field) return null
  const hint = rankText(a => rankText(c => typeof field.hint === 'function' ? field.hint(c,a) : field.hint,
    '命',field.constellation), '阶',field.ascension)
  return lines(field.control && ('关联条件 ' + fieldKey(field.control)), hint)
}

// Collect one reachable example for each link. Never assume that a parent
// must be on. Manual stacks, for example, can require an inactive trigger.
const groupedRows = []
function sampleValue(c) {
  const unit = c.unit ?? (c.key === 'reverie' ? '档' : c.max > 100 ? '' : '层')
  return c.choices?.[c.value] ?? c.options?.find(option => option.n === c.value)?.text ??
    (c.max === 1 ? (c.value ? '开启' : '关闭') : c.value + unit)
}
function collectGroups(links, pending, fields, name, id, sample, category, report) {
  const byKey = new Map(fields.map(c => [c.key, c]))
  for (const key of pending) {
    const link = links[key], child = byKey.get(key), parent = byKey.get(link.parent)
    if (!child || !parent) continue
    assert.equal(parent.group, child.group, name + ' 跨栏目条件 ' + key)
    const tab = category ?? (key.startsWith('party.') ? '队伍' : '角色')
    const hint = link.hint ?? child.singleHint ?? (report && actorHint(child, report)) ?? child.hint
    const title = c => links[c.key]?.label ?? c.label.replace(name + ' · ', '')
    groupedRows.push([name, String(id), tab, title(parent), title(child), sample,
      sampleValue(parent), sampleValue(child), hint || null, parent.key, child.key])
    pending.delete(key)
  }
}
function actorGroupsFor(profile, build) {
  const { name, key } = profile.character
  const links = characterGroups(key)
  const pending = new Set(Object.keys(links))
  for (let constellation = 0; pending.size && constellation <= 6; constellation++) {
    const trial = { ...build, constellation }
    const scene = createScene({ a:trial, partyTraits:{witch:1, witchAlly:1},
      partyElements:key === '10000070' ? ['草','水','草'] : ['雷','水','冰'] })
    Object.assign(scene.values, {
      'actor.soul':32, 'actor.skillElement':1, 'actor.stellar':1,
      'actor.polarField':1, 'actor.radiance':1, 'party.gather':1,
    })
    const report = evaluateForms(profile,trial,scene)
    collectGroups(links,pending,report.controls,name,key,constellation+' 命',null,report)
  }
  assert.deepEqual([...pending],[],name + ' 缺少角色或队伍条件')
}

function collectEquipmentGroups(links, category, catalog) {
  const isWeapon = category === '武器'
  const pending = new Set(Object.keys(links))
  const ids = new Set([...pending].map(key => key.split('.')[1]).filter(Boolean))
  // A Ganyu-only child need not have a matching link in the generic
  // calculator. Hunter's Path, for example, distinguishes arrow and bloom.
  if (isWeapon) for (const item of Object.values(catalog)) {
    if (item.weaponType === '弓') ids.add(String(item.id))
  }
  for (const id of ids) {
    const item = catalog[id]
    const keys = [...pending].filter(key => key.split('.')[1] === id)
    const choices = Object.fromEntries(keys.map(key => [links[key].parent, 1]))
    if (isWeapon && id === '15513') choices['weapon.15513.layers'] = 0
    if (isWeapon && id === '14525') choices['weapon.14525.layers'] = 1
    if (!isWeapon && id === '15026') Object.assign(choices, { 'artifact.15026.same':1, 'artifact.15026.other':2 })
    // Prefer a matching wearer from the local test UID. Four-star weapons
    // need another compatible wearer because its builds use five-stars.
    const matched = actor => sampleEquipment[actor.key]?.[isWeapon ? 0 : 1] === item.id
    const candidates = keys.length ? loadoutCharacters.filter(actor => actor.key !== '10000037' &&
      (!isWeapon || actor.weaponType === item.weaponType)) : []
    candidates.sort((a,b)=>Number(matched(b)) - Number(matched(a)))
    for (const actor of candidates) {
      const profile = loadoutProfile(actor.key,'calculator'), build = newLoadout(profile)
      if (isWeapon) build.weaponId = item.id
      else for (const piece of build.artifacts.slice(0,4)) piece.set = id
      const scene = createScene({a:build,partyElements:['水','水','雷']})
      Object.assign(scene.values,choices)
      const report = evaluateForms(profile,build,scene)
      const fields = isWeapon ? weaponLayout(profile.weaponById.get(item.id),report).fields : report.controls
      collectGroups(links,pending,fields,item.name,id,actor.name,category)
      if (!keys.some(key => pending.has(key))) break
    }
    // Ganyu's dedicated page has separate labels and storage keys.
    if ((isWeapon && item.weaponType !== '弓') || ![...pending].some(key => !key.includes('.'))) continue
    const a = newLoadout(loadoutProfile('10000037','calculator'))
    if (isWeapon) a.weaponId = item.id
    else for (const piece of a.artifacts.slice(0,4)) piece.set = id
    if (!isWeapon && id === '15033') a.weaponId = 15303
    a.equipmentBuffs = Object.fromEntries([...pending].filter(key => !key.includes('.')).map(key => [links[key].parent,1]))
    if (!isWeapon && id === '15026') Object.assign(a.equipmentBuffs, {ptGildedSame:1,ptGildedOther:2})
    const config = createConfig(a,damageSetup({a}))
    const result = evaluateGanyu(config,a)
    const fields = isWeapon ? passiveLayout(item,a.refinement,config.stacks,result).fields
      : result.suits.flatMap(s => s.items.map(c => ({...c,value:result.ev[c.key]})))
    collectGroups(links,pending,fields,item.name,id,id === '15033' ? '甘雨专用 · 反曲弓' : '甘雨专用',category)
  }
  assert.deepEqual([...pending],[],category + ' 缺少条件')
}

const actorRows = [], formRows = [], hitRows = [], fieldRows = [], effectRows = []
const branchName = (form, i) => (i+1) + '　' + (form.tag || '无标签')
const settings = (values, op) => lines(Object.entries(values ?? {}).map(([k,n]) => fieldKey(k) + ' ' + op + ' ' + n))
const keyed = values => new Map(Object.entries(values ?? {}).map(([k,n]) => [fieldKey(k),n]))
const numeric = f => !f.choices && f.max > 1
// A reaction badge can be the only visible difference between two forms.
// Ganyu uses her own hit definitions, without a settled reaction report.
function attackName(h) {
  if (!h.details) return h.label + hitCountSuffix(h)
  const { reactionTag } = reactionView(h)
  const form = h.formTag ? '【' + h.formTag + '】' : ''
  const reaction = reactionTag ? '（' + reactionTag + '）' : ''
  return form + reactionTitle(h) + hitCountSuffix(h) + reaction
}
function tagRule(form) {
  if (form.hideTag) return '隐藏形态标签'
  if (!form.tag) return '无标签'
  return lines('技能名已含分支名时省略标签',
    form.quantityUnit && ('数量变化时显示前后数量，单位为' + form.quantityUnit))
}

// Read the settled rows. Source IDs alone are
// ambiguous when two branches share a parameter (e.g. tap and hold).
function defaultAttacksByForm(report, forms, mainIds) {
  const output = new Map(forms.map(form => [form,{names:[], primary:[]}]))
  for (const hit of report?.rows ?? []) {
    const branch = report?.formReports?.get(hit.id)
    if (!branch || hit.split) continue
    const { constellation, ascension } = branch.build
    // The first matching branch keeps the original ID. Later branches
    // sharing it receive @<ordinal>, even if they need no fixed values.
    const form = forms.find((f,i) => includesHit(f, hit.originalId ?? hit.id)
      && (hit.id === hit.originalId || hit.id.endsWith('@' + (i+1)))
      && constellation >= (f.minC ?? 0) && constellation <= (f.maxC ?? 6) && ascension >= (f.minA ?? 0)
      && Object.entries(f.minimum ?? {}).every(([k,n]) => (branch.scene.values[fieldKey(k)] ?? n) >= n)
      && Object.entries(f.values).every(([k,n]) => branch.scene.values[fieldKey(k)] === n))
    assert.ok(form, report.profile.character.name + ' 形态缺少来源 ' + hit.id)
    if (form.hideTag) assert.ok(!hit.formTag, '形态标签应隐藏 ' + hit.id)
    if (form.label) assert.ok(hit.label.includes(form.label), '分支显示名称不一致 ' + hit.id)
    const row = output.get(form)
    row.names.push(hit.label + hitCountSuffix(hit))
    if (mainIds.has(hit.id)) row.primary.push(attackName(hit))
  }
  return output
}

function appendForms(actor, forms, hits, attacks) {
  const { name, key } = actor
  for (const [i,form] of forms.entries()) {
    const gate = lines(form.minC != null ? '至少 ' + form.minC + ' 命' : null,
      form.maxC != null ? '至多 ' + form.maxC + ' 命' : null,
      form.minA != null ? '突破至少 ' + form.minA + ' 阶' : null,
      form.requires && ('需解锁 ' + fieldKey(form.requires)))
    // A category copy has one configuration record, but runtime IDs also
    // contain the original hit ID (for example normal.hurricane.normal.6).
    const sources = hits.filter(({id}) => includesHit(form, id) || form.rows.includes(id + '.*'))
    for (const pattern of form.rows) {
      assert.ok(sources.some(({id}) => includesHit({rows:[pattern]},id) || pattern === id + '.*'),
        key + ' 形态 ' + (i+1) + ' 找不到来源 ' + pattern)
    }
    for (const hit of sources) hit.branches.push(branchName(form,i))
    formRows.push([name,key,i+1,form.tag || '无标签',lines(sources.map(hit=>hit.label)),
      form.rows.join('、'),gate,settings(form.values,'='),
      lines(settings(form.minimum,'≥'),settings(form.defaults,'未设置时取'),
        form.minimumTag && ('低于下限时预览「' + form.minimumTag + '」')),
      attacks.get(form).primary.join('\n') || null,
      form.main == null ? '按技能段与形态判定' : form.main ? '选入主攻' : '不选入主攻',
      form.fallback ? '只补充原场景缺少的技能段' : '替换原场景对应技能段', tagRule(form),
      lines(attacks.get(form).names) ?? form.label])
  }
  for (const {row, branches} of hits) hitRows.push([...row,lines(branches)])
}
// Attribute rules are applied in the loadout pass. Resolve the form first,
// so a Wind-only bonus never appears in another Traveler's audit records.
const attributeSources = new Set()
function attributesFor(actor) {
  const { id, key, name } = actor
  const profile = attributeConfigs[id]
  if (!profile) return []
  attributeSources.add(id)
  const rows = []
  for (const stage of ['before','after']) {
    for (const rule of profile[stage] ?? []) {
      if (rule.onlyElement && rule.onlyElement !== actor.element) continue
      const label = stage === 'before' ? '面板常驻属性' : '面板属性转化'
      const source = 'attributes.' + stage
      const fixed = typeof rule.bonuses === 'object' ? Object.entries(rule.bonuses) : []
      const scope = lines(gate({ ...rule,when:undefined }),rule.team ? '按队伍配置' : null,
        rule.onlyElement ? rule.onlyElement + '元素形态' : null)
      if (rule.requires === 'party.travelerUnlocked') {
        const history = Object.entries(travelerResonances).map(([el,r]) => el + '　' + r.hint)
        rows.push([name,key,rule.name,label,'完成「空月之歌」第八幕',rule.requires,'自身','历次共鸣',null,
          '按已共鸣元素逐项计入，包含当前元素。',lines(history),source])
      } else if (fixed.length) {
        for (const [stat,amount] of fixed) {
          const text = element[stat] ? element[stat]+'元素伤害加成' : describe(stat)
          rows.push([name,key,rule.name,label,scope,null,'自身',text,amount,null,rule.auditHint,source])
        }
      } else {
        assert.ok(rule.auditHint, name + '缺少属性转化说明 ' + rule.name)
        rows.push([name,key,rule.name,label,scope,null,'自身',null,null,rule.auditHint,
          stage === 'after' ? '结算面板属性后计算，使用攻击力时扣除武器的攻击力转化值。' : null,source])
      }
    }
  }
  if (profile.condition) {
    const c = profile.condition
    rows.push([name,key,c.name,'独立面板条件',lines(gate(c),c.label),c.key,'自身',null,null,null,
      '该条件用于角色面板。伤害试算单独读取实战条件，不与面板重复叠加。','attributes.condition'])
  }
  return rows
}
const representative = key => damageConfigs[key]?.engine !== 'configured'
const ids = Object.keys(talentConfigs).sort((a,b) => Number(representative(b)) - Number(representative(a)) || a.localeCompare(b,'zh'))
assert.equal(ids.length, loadoutCharacters.length)
assert.equal(ids.length, Object.keys(damageConfigs).length)

// Recreate the same local fixture as the test UID. These are snapshots of
// the real page output, never inputs to a second calculator in the workbook.
const fixture = join(previews,'test-roster.json')
execFileSync(process.execPath, [resolve('scripts/create-test-roster.mjs'),fixture])
const backup = parseCharacterBackup(await fs.readFile(fixture,'utf8'))
const members = showcaseRosters(backup).get('100000000')
const editions = loadoutShowcases(loadoutMembers(members,backup))
const examples = ids.map(key => {
  const profile = loadoutProfile(key,'calculator')
  const build = damageBuild(editions.get(key)[0].snapshot.a,profile)
  assert.ok(build && !build.constellation && build.refinement === 1, key)
  return { profile, build, actor:profile.character, bow:profile.avatarKey === 'ganyu' }
})
const benefitRows = []
const supportRows = []
const featuredEffects = new Map()
function supportExample(actor, source, scenario, report, category = '角色', prefix) {
  const rows = report.support.filter(row => prefix ? row.id.startsWith(prefix) : row.group !== 'extra')
  if (category === '角色' && !featuredEffects.has(actor.key))
    featuredEffects.set(actor.key, rows.filter(r=>r.main).map(r=>r.label))
  for (const r of rows) {
    assert.ok(Number.isFinite(r.value) && r.value >= 0 && r.note.trim(),actor.name+' '+r.label)
    const slot = r.group === 'extra' ? category + '被动' : group[r.action ?? r.group]
    supportRows.push([source.name, String(source.key ?? source.id), category, actor.name, actor.element, scenario,
      slot, supportNames[r.kind], r.label, r.main ? '是' : '否', formatSupport(r), r.note, r.id])
  }
}
const pairs = values => values.map(([title,value])=>title + ' ' + value)
function capture(item, tab, actor, scene, label, value, hint, benefits, key) {
  const row = [item.name,String(item.key ?? item.id),tab,actor,scene,label,value,hint,lines(benefits),key]
  for (const text of row) if (text) assert.doesNotMatch(String(text), /undefined|NaN|Infinity/, item.name + ' ' + label)
  benefitRows.push(row)
}
function actorExamples({actor, profile, build, bow}) {
  const links = characterGroups(actor.key)
  const start = benefitRows.length
  const seen = new Set()
  for (const constellation of actor.key === '10000062' ? [0] : [0,6]) {
    const a = { ...build, constellation }
    const partyElements = constellation ? (actor.key === '10000070' ? ['水','草','草'] : ['雷','水','冰']) : []
    const fullMoon = constellation && damageConfigs[actor.key].spec.party?.moon
    const scenario = constellation ? '6 命，队友' + partyElements.join('、') + (fullMoon ? '，满辉' : '') : '0 命，单人'
    if (bow) {
      const trial = evaluateGanyu(createConfig(a,damageSetup({a})),a)
      supportExample(actor,actor,constellation+' 命，单人',trial)
      for (const c of trial.controls.filter(c => ['a1','a4','c1','c4'].includes(c.key))) {
        const value = trial.sv[c.key]
        const benefit = ganyuActorBenefit(c.key,value,!!trial.sv.arrowHits,a)
        capture(actor,'角色',actor.name,constellation + ' 命，单人',c.label,sampleValue({...c,value}),c.hint,benefit,c.key)
      }
      continue
    }
    const scene = createScene({a,partyElements,partyTraits:constellation ? {witch:1,witchAlly:1} : {}})
    if (fullMoon) scene.values['party.moon'] = 2
    if (constellation) Object.assign(scene.values, {
      'actor.soul':32, 'actor.skillElement':1, 'actor.stellar':1,
      'actor.polarField':1, 'actor.radiance':1, 'party.gather':1,
    })
    const report = evaluateForms(profile,a,scene)
    supportExample(actor,actor,scenario,report)
    if (!constellation && actor.element === '岩') {
      supportExample(actor,actor,'0 命，火附着',evaluateForms(profile,a,{...scene,aura:'pyro'}),'角色','crystal.')
    }
    for (const c of report.controls.filter(c => c.key.startsWith('actor.') || c.group === 'party')) {
      const hint = links[c.key]?.hint ?? actorHint(c,report) ?? c.hint
      const gains = actorBenefitLines(c,report,'当前')
      const stamp = JSON.stringify([c.key,c.value,hint,gains])
      if (seen.has(stamp)) continue
      seen.add(stamp)
      capture(actor,c.group === 'party' ? '队伍' : '角色',actor.name,scenario,links[c.key]?.label ?? c.label,
        sampleValue(c),hint,gains,c.key)
    }
  }
  if (benefitRows.length === start) capture(actor,'角色',actor.name,'0 命及 6 命','无独立条件')
}

function compatible(item, weapon) {
  const score = ({actor,build}) => {
    if (weapon) {
      if (build.weaponId === item.id) return 5
      const school = item.lunar ? lunarByActor[actor.id] : stellarByActor[actor.key]
      const scope = item.lunar ?? item.stellar
      if (scope && school && (scope.type === 'all' || school.includes(scope.type))) return 4
      if (item.hints?.hex && damageConfigs[actor.key].spec.party?.witch) return 3
    } else {
      // Cases with more than one reachable field need an eligible wearer.
      const owner = {15002:'10000047',15028:'10000119',15037:'10000107',15038:'10000107',
        15041:'10000120',15042:'10000120',15043:'10000120',15044:'10000123',15045:'10000123',
        15047:'10000150',15048:'10000150',15049:'10000150'}[item.id]
      if (owner === actor.key) return 6
      if (sampleEquipment[actor.key]?.[1] === item.id) return 5
    }
    return 0
  }
  const choices = examples.filter(x => !x.bow && (!weapon || x.actor.weaponType === item.weaponType))
  return choices.sort((a,b)=>score(b)-score(a))[0]
}
function weaponExample(item, {actor, profile, build, bow}) {
  const a = replaceWeapon(profile,build,item.id)
  const run = () => {
    if (bow) {
      const config = createConfig(a,damageSetup({a}))
      return passiveLayout(item,a.refinement,config.stacks,evaluateGanyu(config,a))
    }
    const scene = createScene({a})
    for (const [key, link] of Object.entries(weaponGroups)) {
      if (key.startsWith('weapon.' + item.id + '.')) scene.values[link.parent] = 1
    }
    if (item.id === 15513) scene.values['weapon.15513.layers'] = 0
    const report = evaluateForms(profile,a,scene)
    supportExample(actor,item,'0 命，精炼 1',report,'武器','gear.weapon.'+item.id+'.')
    return weaponLayout(profile.weaponById.get(item.id),report)
  }
  const layout = run()
  const add = (...args) => capture(item,'武器',actor.name,'0 命，精炼 1',...args)
  const start = benefitRows.length
  if (layout.fixed.length || layout.fixedBasis.length) {
    add('常驻被动',null,item.passiveName,[...layout.fixedBasis,...pairs(layout.fixed)])
  }
  for (const c of layout.fields) {
    const link = weaponGroups[c.key]
    add(link?.label ?? c.label,sampleValue(c),link?.hint ?? c.hint,[...c.basis,...pairs(c.benefits)],c.key)
  }
  if (layout.totals.length || layout.totalBasis.length || layout.note) {
    add('其他被动效果',null,layout.note,[...layout.totalBasis,...pairs(layout.totals)])
  }
  if (start === benefitRows.length && !bow) add(item.passiveName || '无被动',null,
    item.inactive === 'utility' ? '功能效果' : item.proc ? '独立附加伤害见伤害明细' : item.ranks[0]?.description)
}

function artifactExample(item, {actor,profile,build,bow}) {
  const a = structuredClone(build)
  const healingBow = bow && ['15022','15033'].includes(item.id)
  if (healingBow) a.weaponId = 15303
  const scenario = healingBow ? '0 命，四件套，反曲弓' : item.four ? '0 命，四件套' : '0 命，一件套'
  const add = (...args) => capture(item,'圣遗物',actor.name,scenario,...args)
  if (!item.four) {
    if (!bow) add('一件套效果',null,item.one)
    return
  }
  const el = Object.keys(element).find(k=>element[k] === actor.element)
  applyBundle(a,item.id,actor.id,el,[0,1,2,3])
  let fields, panel, note
  if (bow) {
    const trial = evaluateGanyu(createConfig(a,damageSetup({a})),a)
    const group = trial.suits.find(g=>g.set.id === item.id)
    fields = group.items.map(c=>({...c,value:trial.ev[c.key]}))
    panel = trial.r.panel
    note = group.note
  } else {
    const scene = createScene({a})
    // Show intermediate values as well as caps. Iterate to include the
    // second and third levels that appear only after their parent is on.
    for (let depth=0;depth<4;depth++) {
      const report = evaluateForms(profile,a,scene)
      fields = report.controls.filter(c=>c.key.startsWith('artifact.' + item.id + '.'))
      panel = report.panel
      if (depth === 3) {
        supportExample(actor,item,'0 命，四件套',report,'圣遗物','gear.artifact.'+item.id+'.')
        break
      }
      for (const c of fields) {
        const n = c.max > 100 ? 10000 : c.max > 2 ? 2 : 1
        scene.values[c.key] = c.key === 'artifact.15026.same' ? 1 : c.key === 'artifact.15040.burst' ? 0 : n
      }
    }
  }
  const passive = artifactPassiveLines(item.id,panel)
  if (passive.length) add('常驻四件套',null,item.four,passive)
  if (!fields.length && !passive.length && !bow) add('四件套效果',null,item.four)
  for (const {main,rows} of conditionList(fields,artifactGroups)) {
    const labels = rows.map(c => artifactGroups[c.key]?.label ?? c.label.replace(item.name+' · ',''))
    const hints = rows.map(c => artifactGroups[c.key]?.hint ?? c.singleHint ?? c.hint)
    add(labels.join('\n'),rows.map(sampleValue).join('\n'),lines(hints),
      [note,...artifactBenefitLines(main,panel)],rows.map(c=>c.key).join('\n'))
  }
}
for (const example of examples) actorExamples(example)
const ganyu = examples.find(e=>e.bow)
for (const item of Object.values(weaponConfigs)) {
  weaponExample(item,compatible(item,true))
  if (item.weaponType === '弓') weaponExample(item,ganyu)
}
for (const item of Object.values(artifactConfigs)) {
  artifactExample(item,compatible(item,false))
  artifactExample(item,ganyu)
}
for (const [label, tabs, catalog] of [['角色',['角色','队伍'],damageConfigs],['武器',['武器'],weaponConfigs],['圣遗物',['圣遗物'],artifactConfigs]]) {
  const rows = benefitRows.filter(r=>tabs.includes(r[2]))
  assert.deepEqual(new Set(rows.map(r=>r[1])),new Set(Object.keys(catalog)))
  console.log(label,'试算记录',rows.length,'含数值收益或依据',rows.filter(r=>r[8]).length)
}
const expectedCounts = []
for (const key of ids) {
  const actor = loadoutCharacters.find(c => c.key === key)
  const t = talentConfigs[key]
  const pilot = representative(key)
  const c = damageConfigs[key]?.spec
  assert.ok(c && actor && c.key === key, '缺少角色配置 ' + key)
  const info = talentInfo(key)
  const selected = highlightConfigs[key]
  const shared = actionControls(key)
  const plan = formPlan(key)
  const forms = plan?.forms ?? []
  const hidden = new Set(plan?.hide?.map(fieldKey))
  const hideBelow = keyed(plan?.hideBelow)
  const panelDefaults = keyed(plan?.defaults)
  const panelMin = keyed(plan?.minimum)
  const retainedLabel = f => f.label + (hideBelow.has(f.key) ? '（' + hideBelow.get(f.key) + ' 命起）' : '')
  assert.ok(selected?.size, key + ' 缺少主要攻击')
  const profile = loadoutProfile(key, 'calculator')
  const build = newLoadout(profile)
  actorGroupsFor(profile,build)
  const report = key === '10000037' ? null : evaluateForms(profile, build, createScene({a:build}))
  const mainIds = report && highlightIds([report])
  const primary = (report?.rows ?? c.hits).filter(h => h.group !== 'extra' && (mainIds ? mainIds.has(h.id) : h.main))
  assert.ok(primary.length, key + ' 默认主要攻击为空')
  const selection = id => {
    if (standbyAttacks[key] === id) return '形态关闭且无其他主要攻击时显示'
    const matches = [...selected].filter(([hit]) => hit === id || hit.startsWith(id + '.normal.'))
    if (!matches.length) return null
    const alias = lines(matches.map(([key,label]) => label || (key !== id ? key : null)))
    return lines('选入',alias)
  }
  const rules = c.rules ?? []
  const controls = pilot ? c.controls.map(f => [f,f]) : rules.filter(r => r.control).map(r => [r.control,r])
  const fields = controls.map(([f]) => f)
  const retained = fields.filter(f => !hidden.has(f.key))
  const switches = fields.filter(f => hidden.has(f.key) || hideBelow.has(f.key))
  const configured = new Set(fields.map(f => f.key))
  const branchesByControl = new Map()
  for (const [i,form] of forms.entries()) {
    function record(k,rule) {
      const id = fieldKey(k)
      if (!branchesByControl.has(id)) branchesByControl.set(id,new Map())
      const branches = branchesByControl.get(id)
      const label = (form.tag || '无标签') + '　' + rule
      if (!branches.has(label)) branches.set(label,[])
      branches.get(label).push(i+1)
    }
    if (form.requires) record(form.requires,'需解锁')
    for (const [obj,op] of [[form.values,'固定为 '],[form.minimum,'至少 '],[form.defaults,'未设置时取 ']]) {
      for (const [k,n] of Object.entries(obj ?? {})) record(k,op+n)
    }
  }
  const used = new Set([...hidden,...hideBelow.keys(),...panelDefaults.keys(),...panelMin.keys(),...branchesByControl.keys()])
  for (const k of used) assert.ok(k === 'backstage' || configured.has(k), key + ' 形态缺少条件 ' + k)
  for (const f of report?.controls ?? []) {
    assert.ok(!hidden.has(f.key) && build.constellation >= (hideBelow.get(f.key) ?? 0), key + ' 误显示 ' + f.key)
  }
  const polarField = report?.controls.find(f => f.key === 'actor.polarField')
  if (panelDefaults.has('actor.polarField')) {
    assert.equal(polarField?.value,panelDefaults.get('actor.polarField'),key + ' 极星辉域默认值不一致')
    assert.ok(configured.has('actor.polestar'),key + ' 缺少极星辉域附着次数')
  }
  const conditionGate = r => {
    if (panelDefaults.has('actor.polarField') && r.control?.key === 'actor.polarField') return '形态并列展示时'
    if (r.control?.key === 'actor.polestar') return configured.has('actor.stellar')
      ? '六命斫雷期间开启辉映·星超导' : '开启极星辉域'
    return gate(r)
  }
  const modifiers = pilot ? c.effects.map(e => [e, { name:e.name, control:c.controls.find(f => f.key === e.control) }])
    : rules.flatMap(r => r.effects.map(e => [e,r]))
  const notes = lines(c.notes ?? [], modifiers.filter(([e]) => e.type === 'note')
    .map(([e,r]) => typeof e.text === 'function' ? r.name + '按试算条件显示说明。' : e.text || e.name))
  const name = actor.name
  const boosts = c.boosts.map(b => b.constellation + '命 ' + group[b.talent] + ' +' + b.levels).join('，')
  actorRows.push([name, key, actor.element, actor.weaponType, pilot ? '代表角色' : '通用规则', null, null, null,
    boosts, notes, info.normal.name, info.skill.name, info.burst.name,
    describe(lunarByActor[actor.id] ?? stellarByActor[key]), lines(c.party?.moon ? '月兆' : null,
      c.party?.witch ? '魔女的课业' : null, fieldHint(c.party?.field),
      polarField && ('极星辉域独立开关，默认' + (polarField.value ? '开启' : '关闭'))),
    [...primary.map(attackName), ...featuredEffects.get(key)].join('\n'),
    lines(retained.filter(f => shared.has(f.key)).map(retainedLabel)), null,
    lines(switches.map(f => f.label + (hideBelow.has(f.key) ? '（' + hideBelow.get(f.key) + ' 命前）' : ''))),
    lines(retained.filter(numeric).map(retainedLabel))])
  const hits = []
  const addHit = ({id,label},row) => hits.push({id,label,row,branches:[]})
  const resolved = resolveHits(c.hits, key, { normal:10, skill:10, burst:10 })
  for (const [slot,rows] of Object.entries(t.rows)) {
    for (const row of rows.filter(r => r.kind === 'aggregate')) for (const param of row.params) {
      assert.ok(c.hits.some(h => h.talentTotal && h.group === slot && h.terms[0].param === param),
        key + ' 图鉴总倍率未列出 ' + slot + ' P' + param)
    }
  }
  for (const [index,h] of c.hits.entries()) {
    assert.ok(h.terms.length > 0 && h.terms.length <= 2, key + ' ' + h.id)
    const [a,b] = h.terms
    const hit = resolved[index]
    const check = h.terms.flatMap(term => term.talent ? t.rows[term.talent].filter(row => row.params.includes(term.param)).map(row => row.label) : [])
    if (hit.talentTotal) {
      assert.ok(hit.noReaction && !hit.talentRepeat && t.rows[h.group].some(row =>
        row.kind === 'aggregate' && row.params.includes(a.param)), key + ' 图鉴总倍率配置错误 ' + h.id)
    }
    addHit(h,[name, key, '基础技能段', group[h.group], h.label, describe(h.kind), element[h.element], describe(a.stat),
      hit.terms[0].ratio, formatTerm(a), h.id, b ? describe(b.stat) : null, hit.terms[1]?.ratio, b && formatTerm(b),
      settlement(hit), hitCountSuffix(hit).trim(), gate(h), lines(h.note,hit.talentTotal ? totalHint : null),
      h.archiveLabel || lines(check), null, selection(h.id)])
  }
  for (const [f,r] of controls) {
    const min = Math.max(f.min ?? 0, panelMin.get(f.key) ?? 0)
    const preset = Math.min(f.max, Math.max(min, panelDefaults.get(f.key) ?? f.full ?? f.value))
    assert.ok(Number.isFinite(preset), f.key)
    const rank = hideBelow.get(f.key)
    const status = hidden.has(f.key) ? '隐藏切换控件' : rank != null ? rank + ' 命前隐藏，解锁后保留'
      : f.key === 'actor.polarField' ? '独立开关' : numeric(f) ? '保留数值' : f.choices ? '保留选项' : '保留开关'
    fieldRows.push([name, key, f.label, conditionGate(r), preset, min, f.max,
      f.choices ? '选项' : f.unit ?? (f.max === 1 ? '开关' : '数值'),
      controlHint(f), f.key, lines(f.choices?.map((label, i) => i + '　' + label) ?? []), f.compareHint,
      shared.has(f.key) && !hidden.has(f.key) ? (rank != null ? rank + ' 命起共享' : '共享攻击形态') : null,
      status, lines(f.key === 'actor.polarField' ? '各形态共用同一开关' : null,
        f.key === 'actor.polestar' ? polestarPreview(profile,build) : null,
        panelDefaults.has(f.key) ? '未设置时取 ' + panelDefaults.get(f.key) : null,
        panelMin.has(f.key) ? '面板下限 ' + panelMin.get(f.key) : null),
      lines(Array.from(branchesByControl.get(f.key) ?? [], ([label,ids]) => ids.join('、') + '　' + label))])
  }
  for (const [e,r] of modifiers) {
    const control = r.control
    const args = []
    for (const [k,label] of Object.entries({factor:'系数', cap:'上限', offset:'偏移', max:'最大值', cr:'暴击率', cd:'暴击伤害', index:'索引'})) {
      if (e[k] != null) args.push(label + ' ' + tally(e[k]))
    }
    if (e.param) args.push(group[e.talent] + ' P' + e.param)
    if (e.element) args.push(element[e.element] + '伤')
    if (e.lunar || e.stellar) args.push(describe(e.lunar ?? e.stellar))
    if (e.kind) args.push(group[e.kind])
    if (e.stage === 'late') args.push('面板结算后')
    if (e.id) args.push(e.id)
    if (e.label) args.push(e.label)
    if (control?.key === 'actor.polestar') {
      const coefficient = e.type === 'polestar'
      args.push(coefficient ? '冰、雷星超导共用，星扩散不变' : '普通元素增伤，不计入星超导')
      args.push(...polestarRange.map(p=>'有效附着 '+p.n+' 次　'+(coefficient?p.factor:p.percent)))
    }
    const input = e.display?.input ?? e.amount?.input
    if (input) {
      const stat = stats[input.stat]
      if (input.start) args.push('起算' + stat + ' ' + input.start.toLocaleString('zh-CN'))
      const full = typeof input.full === 'function' ? '随天赋或档位计算' :
        input.stat === 'er' ? (input.full * 100).toFixed(1)+'%' : Math.ceil(input.full-1e-8).toLocaleString('zh-CN')
      args.push('满额所需' + stat + ' ' + full)
    }
    if (e.amount?.cap != null && e.display?.cap == null) args.push('收益上限 ' + e.amount.cap)
    if (e.amount?.per != null) args.push('每单位 ' + e.amount.per)
    if (e.display) {
      args.push('动态收益 · ' + e.display.label)
      if (e.display.cap != null && e.type!=='polestar') args.push('收益上限 ' + tally(e.display.cap))
      if (e.display.control) args.push('显示于 actor.' + e.display.control)
    }
    // A copy may target an entire damage category. Record one definition per
    // rule, without treating a mutually exclusive branch as another hit.
    if (e.type === 'strike' || e.type === 'copy') {
      const copy = e.type === 'copy'
      const original = copy && c.hits.find(h => h.id === e.target)
      const source = describe(e.lunar ?? e.stellar) ?? (copy ? '衍生技能段' : '额外技能段')
      const param = !copy && e.amount?.source
      const label = param && lines(t.rows[param[0]].filter(row => row.params.includes(param[1])).map(row => row.label))
      const repeat = param ? talentRepeat(key,...param) : null
      const ratio = param ? e.amount({ param:(slot,n) => talentParam(key,slot,n,10) }) : typeof e.amount === 'number' ? e.amount : null
      const term = copy ? '引用 ' + describe(e.target) + ' × ' + tally(e.factor)
        : param ? group[param[0]] + ' P' + param[1] : typeof e.amount === 'number' ? '固定倍率' : '按试算条件计算'
      addHit(e,[name, key, source, group[e.group ?? original?.group] ?? '随原攻击', e.label,
        group[e.kind ?? original?.kind] ?? '随原攻击', element[e.element ?? original?.element] ?? '随原攻击',
        describe(e.stat) ?? '随原攻击', ratio, term, e.id, null, null, null,
        settlement(original || e), hitCountSuffix({talentRepeat:repeat}).trim(), lines(gate(r),gate(e),r.name),
        controlHint(control), label || null, control?.key, selection(e.id)])
    }
    effectRows.push([name, key, r.name, effects[e.type] ?? e.type, lines(conditionGate(r),gate(e)),
      control?.key || e.control || null, e.type==='polestar' ? '星超导' : describe(e.target ?? e.talent),
      e.type==='polestar' ? '基础反应系数' : describe(e.stat),
      typeof e.amount === 'number' ? e.amount : null, lines(typeof e.amount === 'function' ? '按角色属性或条件计算' : null, args),
      typeof e.text === 'function' ? '试算时根据当前条件生成说明。' : e.text ?? controlHint(control), e.type])
  }
  appendForms(actor,forms,hits,defaultAttacksByForm(report,forms,mainIds))
  const attributes = attributesFor(actor)
  effectRows.push(...attributes)
  expectedCounts.push([hits.length, controls.length, modifiers.length + attributes.length, forms.length])
}
assert.equal(attributeSources.size,Object.keys(attributeConfigs).length,'属性配置存在未收录角色')
collectEquipmentGroups(weaponGroups,'武器',weaponConfigs)
collectEquipmentGroups(artifactGroups,'圣遗物',artifactConfigs)
const categories = ['角色','队伍','武器','圣遗物']
groupedRows.sort((a,b) => categories.indexOf(a[2]) - categories.indexOf(b[2]) || a[1].localeCompare(b[1],'zh'))
for (const category of categories) {
  const rows = groupedRows.filter(r => r[2] === category)
  console.log(category, '分组对象', new Set(rows.map(r=>r[1])).size, '子项', rows.length)
}
console.log('面板属性配置',attributeSources.size,'项，效果表记录',effectRows.filter(row=>row.at(-1).startsWith('attributes.')).length)

assert.equal(featuredEffects.size,ids.length)
console.log('技能与辅助',supportRows.length,'记录，独立装备规则',Object.keys(weaponSupportRules).length,Object.keys(artifactSupportRules).length)
const workbook = Workbook.create({ defaultFont:'Helvetica Neue' })
const pages = [
  {
    name:'角色', table:'Characters', title:'单人伤害配置核查', rows:actorRows,
    note:'天赋档案 ' + version + '。主要攻击含零命核心辅助项，装备独立效果见技能与辅助。形态数包含未解锁分支，互斥形态分别计算。',
    fields:['角色','角色键','元素','武器类型','配置类型','技能段数','条件数','效果数','命座提升天赋','计算范围与限制','普攻天赋','元素战技','元素爆发','月曜及星烁直伤','队伍、场地与前后台条件','默认主要攻击','共享攻击形态','形态数','隐藏的切换条件','保留的数值条件'],
    widths:[147,138,82,106,112,100,90,90,265,430,240,220,220,215,320,380,340,92,290,290], number:'GHIS', tone:'D',
  },
  {
    name:'攻击形态', table:'AttackForms', title:'攻击形态与技能段来源', rows:formRows,
    note:'形态并列展示，各自按分支条件计算。星号匹配同前缀技能段。显示名称和主攻按零命新配装列出，未入选的主攻留空。隐藏标签仍保留分支原名。',
    fields:['角色','角色键','分支序号','分支原名','来源技能段名称','覆盖技能段键','分支条件','分支固定值','分支下限、预设与提示','默认主要攻击','主要攻击规则','覆盖方式','页面标签规则','单项显示名称'],
    widths:[147,138,105,146,335,318,206,265,270,352,192,236,294,358], number:'D',
  },
  {
    name:'技能段', table:'SkillHits', title:'技能段与倍率来源', rows:hitRows,
    note:'P 为图鉴倍率参数序号。×N 只标明图鉴写出的段数，数值及反应按单次命中计算。天赋明列的总倍率单独展示。',
    fields:['角色','角色键','来源分类','所属天赋','技能段名称','伤害分类','初始属性','依据一','十级倍率一','参数一','技能段键','依据二','十级倍率二','参数二','计算方式','图鉴段数标识','触发条件','补充说明','图鉴倍率名称','关联条件键','主要攻击与简称','覆盖分支序号与形态'],
    widths:[147,138,128,104,215,104,105,105,128,186,185,105,128,174,128,138,244,338,310,218,240,230], ratio:'JN', tone:'H',
  },
  {
    name:'条件', table:'ConditionDefaults', title:'角色条件与试算默认值', rows:fieldRows,
    note:'开关 1 为开启，0 为关闭。限次增益由开关决定本次是否生效，影响倍率的层数单独设置。形态条件按分支取值，共享条件同步应用于基准和试算。',
    fields:['角色','角色键','条件名称','解锁条件','预设值','最小值','最大值','单位','页面提示','条件键','选项编号与名称','对比页专用提示','试算联动','页面控件','面板取值规则','分支序号、原名与取值'],
    widths:[147,138,276,146,93,94,94,90,405,218,300,359,168,204,285,322], number:'FGH',
  },
  {
    name:'条件分组', table:'ConditionGroups', title:'主条件与附属选项', rows:groupedRows,
    note:'每行示例中主条件与子项同时可见。按角色或装备筛选，示例列为角色命座或装备佩戴者。甘雨专用项另列。取值和提示随试算变化。',
    fields:['所属角色或装备','角色键或编号','页面栏目','主条件','子项','示例','主项取值','子项取值','子项提示或当前收益','主项键','子项键'],
    widths:[192,145,105,270,245,164,155,155,364,257,263],
  },
  {
    name:'条件收益', table:'ConditionBenefits', title:'单人试算收益与依据', rows:benefitRows,
    note:'使用测试 UID 100000000 的配装，装备按行替换。6 命补充变化项。每组按所列取值独立试算，空白表示页面未单列数值。',
    fields:['角色或装备','角色键或编号','栏目','试算角色','试算场景','条件或被动','取值','页面说明','实际收益与计算依据','条件键'],
    widths:[195,145,100,155,199,290,148,375,448,268],
  },
  {
    name:'效果', table:'CharacterEffects', title:'角色效果与计算条件', rows:effectRows,
    note:'来源为角色效果和面板属性配置。动态收益与上限见其他参数列，按当前面板与天赋实算。比例 0.2 代表 20%。',
    fields:['角色','角色键','效果来源','作用方式','触发要求','关联条件键','生效对象','影响属性','固定值','其他参数与计算方式','作用说明','效果类型键'],
    widths:[147,138,258,143,147,198,200,152,113,260,405,180], decimal:'J',
  },
  {
    name:'技能与辅助', table:'SupportEffects', title:'治疗、护盾、辅助增益与能量恢复', rows:supportRows,
    note:'角色列出零命和六命样例。装备被动单独核算，不在计算明细中另设分组。队友限制见计算依据。结晶盾按火附着举例。',
    fields:['来源','角色键或装备编号','类别','试算角色','元素','试算条件','所属技能或被动','效果类型','计算项','主要攻击','试算数值','计算依据与生效范围','效果键'],
    widths:[190,165,104,156,86,202,136,155,300,120,145,530,295], tone:'F',
  },
  {
    name:'武器', table:'WeaponRules', title:'武器被动与独立组队条件', rows:weaponRows,
    note:'武器组队条件独立设置。限次增益按本次开关生效，独立追击只计算单次。预设未指定的条件由场景或存档决定。',
    fields:['武器','武器编号','武器类型','被动名称','精炼上限','作用方式','独立组队设置','条件预设','条件键与提示','限制及环境影响','精炼一效果','最高精炼效果','甘雨专用说明','辅助效果'],
    widths:[226,115,105,217,107,159,186,187,350,320,458,458,360,160], number:'F',
  },
  {
    name:'圣遗物', table:'ArtifactSets', title:'圣遗物套装与生效条件', rows:setRows,
    note:'同异元素队友人数、月兆、课业和魔导·秘仪按四件套独立试算。昔时之歌和来歆余响按本次命中生效，记录治疗量只决定附加值。',
    fields:['套装','图鉴编号','套装键','最高星级','一件或两件效果','四件效果','条件预设','条件键与提示','套装独立条件','环境影响与限制','甘雨专用说明','辅助效果'],
    widths:[224,112,142,103,253,495,186,330,149,329,355,160], number:'E',
  },
]
const letter = column => String.fromCharCode(65+column)
const first = 7
const font = (bold = false, color = '#203D39', size = 10) => ({ name:'Helvetica Neue', bold, size, color })
const lineCount = (text, width) => typeof text !== 'string' ? 1 : text.split('\n').reduce((sum, line) => {
  const px = [...line].reduce((len, char) => len + (char.codePointAt(0) > 255 ? 14.2 : 7.6), 0)
  return sum + Math.max(1, Math.ceil(px / (width - 19)))
},0)
for (const p of pages) {
  assert.ok(p.rows.length > 0)
  assert.equal(p.widths.length,p.fields.length)
  p.sheet = workbook.worksheets.add(p.name)
  p.end = p.rows.length + 6
  p.last = letter(p.fields.length)
  p.rows = p.rows.map(row => {
    assert.equal(row.length, p.widths.length, p.name)
    return row.map(asText).map((v, j) => {
      assert.ok(v == null || typeof v === 'string' || Number.isFinite(v),
        [p.name, row[0], p.fields[j], String(v)].join(' '))
      if (typeof v === 'string') assert.doesNotMatch(v,/=>|\bfunction\b|\bMath\.|\breturn\b|\?\.|&&|\|\|/,
        [p.name,row[0],p.fields[j],'应使用中文说明'].join(' '))
      return v
    })
  })
}
for (const p of pages) {
  const { sheet:s, rows, end, last, fields, widths } = p
  console.log(p.name, rows.length)
  s.showGridLines = false
  const r = address => s.getRange(address)
  r('A1:A' + end).format.columnWidth = 2
  r('A6').values = [['x']]
  r('A6').format.font = font(false, '#A3C2B9')
  r('B2').values = [[p.title]]
  r('B2:' + last + '2').format.borders = { bottom:{style:'thin',color:'#93BAAB'} }
  r('B2').format.font = font(true, '#114D41',14)
  r('B2').format.rowHeight = 24
  r('B3').values = [[p.name]]
  r('B3').format.font = font(false, '#447668')
  r('B4').format.rowHeight = 8
  r('B5').values = [[p.note]]
  r('B5').format.font = { ...font(false, '#485E57'), italic:true }
  r('B5').format.rowHeight = 23
  const region = 'B6:' + last + end
  const tableRange = r(region)
  tableRange.values = [fields,...rows]
  tableRange.format.font = font()
  tableRange.format.verticalAlignment = 'center'
  const table = s.tables.add(region,true,p.table)
  table.style = 'TableStyleLight1'
  table.showFilterButton = true
  r('B6:' + last + '6').format = {
    fill:'#1F5E51', font:font(true,'#FFFFFF'), horizontalAlignment:'center',
    verticalAlignment:'center', rowHeight:25, borders:{insideVertical:{style:'thin',color:'#FFFFFF'}},
  }
  const body = r('B7:' + last + end)
  body.format.wrapText = true
  body.format.fill = '#FFFFFF'
  body.format.borders = { insideHorizontal:{ style:'thin', color:'#D5E7E0' } }
  body.format.horizontalAlignment = 'left'
  body.format.rowHeight = 22
  r('B7:B' + end).format.font = font(true, '#164F45')
  r('B7:B' + end).format.fill = '#F1F8F5'
  r('C7:C' + end).setNumberFormat('@')
  r('C7:C' + end).format.font = font(false, '#526760')
  widths.forEach((width,i) => { s.getCell(5,i+1).format.columnWidthPx = width })
  for (const [cols,format] of [[p.number,'#,##0'],[p.ratio,'0.000%'],[p.decimal,'0.0000']]) {
    for (const col of cols || '') {
      const cells = r(col+first+':'+col+end)
      cells.setNumberFormat(format + '"   "')
      cells.format.horizontalAlignment = 'right'
    }
  }
  if (p.tone) {
    const cells = r(p.tone+first+':'+p.tone+end)
    for (const [name,ink] of Object.entries(color)) {
      cells.conditionalFormats.addCustom('='+p.tone+'7="'+name+'"', {font:{color:ink,bold:true}})
    }
  }
  for (let i=0; i<rows.length; i++) {
    const count = Math.max(...rows[i].map((item,j) => lineCount(item,widths[j])))
    if (count > 1) s.getCell(i+6,1).format.rowHeight = Math.min(400, 8 + count * 15)
  }
  s.freezePanes.freezeRows(6)
  s.freezePanes.freezeColumns(3)
}
const main = pages[0]
const countRanges = ['技能段','条件','效果','攻击形态'].map(name => {
  const page = pages.find(p => p.name === name)
  const index = main.fields.indexOf(name === '攻击形态' ? '形态数' : name + '数')
  assert.ok(index >= 0, name)
  const column = letter(index+1)
  const range = column + first + ':' + column + main.end
  const formulas = main.rows.map((_,i) =>
    ["=COUNTIF('" + name + "'!$C$7:$C$" + page.end + ',$C' + (i+first) + ')'])
  main.sheet.getRange(range).formulas = formulas
  return { name,index,range,formulas }
})
workbook.recalculate()
const xlsx = await SpreadsheetFile.exportXlsx(workbook)
await xlsx.save(output)
console.log('已导出',output)

const saved = await SpreadsheetFile.importXlsx(await FileBlob.load(output))
console.log('校样',previews)
const readPart = part => execFileSync('unzip',['-p',output,part],{encoding:'utf8',maxBuffer:24*1024*1024})
const xmlRoot = readPart('xl/workbook.xml')
assert.doesNotMatch(xmlRoot,/activeTab="[1-9]/)
for (let i=0;i<pages.length;i++) {
  const p = pages[i]
  const sheet = saved.worksheets.getItemAt(i)
  assert.equal(sheet.name,p.name)
  assert.ok(sheet.tables.items.length)
  assert.deepEqual(sheet.getRange('B6:'+p.last+'6').values[0],p.fields)
  const records = sheet.getRange('B7:'+p.last+p.end).values
  for (const [index,row] of records.entries()) {
    const expected = [...p.rows[index]]
    if (p === main) countRanges.forEach((count,j) => { expected[count.index] = expectedCounts[index][j] })
    for (const [j, value] of row.entries()) {
      const source = expected[j]
      if (value === source || (!value && !source && typeof source !== 'number')) continue
      if (Number.isFinite(source) && Number.isFinite(value) && Math.abs(source - value) < 1e-10) continue
      assert.fail(p.name + ' ' + letter(j+1) + (7+index) + ' 核查值不一致')
    }
  }
  const xml = readPart('xl/worksheets/sheet'+(i+1)+'.xml')
  const count = tag => (xml.match(new RegExp('<(?:[a-z]+:)?'+tag+'(?=[ />])','g')) ?? []).length
  for (const tag of ['pane','hyperlinks','printOptions','pageMargins','pageSetup','drawing']) assert.ok(count(tag)<=1)
  const order = ['hyperlinks','printOptions','pageMargins','pageSetup','drawing'].map(tag=>xml.search(new RegExp('<(?:[a-z]+:)?'+tag+'(?=[ />])'))).filter(idx=>idx!==-1)
  assert.deepEqual(order,[...order].sort((a,b)=>a-b))
  assert.doesNotMatch(xml,/ t="e"/)
  const pane = xml.match(/<(?:[a-z]+:)?pane [^>]*>/)?.[0]
  const table = readPart('xl/tables/table'+(i+1)+'.xml')
  assert.match(table, /autoFilter/)
  assert.match(pane ?? '',/topLeftCell="D7"/)
  console.log(p.name, records.length, '已冻结至 D7')
  const preview = await saved.render({sheetName:p.name,range:'A1:' + (['武器','圣遗物'].includes(p.name)?'H10':'J12'),scale:1,format:'png'})
  await fs.writeFile(join(previews,i+'.png'),new Uint8Array(await preview.arrayBuffer()))
  if (p.name==='条件' || p.name==='效果') {
    const row = records.findIndex(r=>r[1]==='10000149' && r.includes('actor.polestar')) + 7
    assert.ok(row>=7)
    const range = p.name==='条件' ? 'J'+row+':P'+row : 'G'+row+':M'+(row+2)
    const field = await saved.render({sheetName:p.name,range,scale:1,format:'png'})
    await fs.writeFile(join(previews,p.name+'-极星辉域.png'),new Uint8Array(await field.arrayBuffer()))
  }
  if (p.name==='条件收益') {
    for (const [item,pattern] of [['护摩之杖',/生命上限/],['海染砗磲',/9,000/],['绝缘之旗印',/300%/]]) {
      const row = records.findIndex(r=>r[0]===item && pattern.test(r[8])) + 7
      assert.ok(row>=7, item+' 缺少换算依据')
      const preview = await saved.render({sheetName:p.name,range:'B'+row+':J'+(row+1),scale:1,format:'png'})
      await fs.writeFile(join(previews,p.name+'-'+item+'.png'),new Uint8Array(await preview.arrayBuffer()))
    }
  }
}
const samples = await saved.inspect({kind:'table',range:'角色!B6:I8',include:'values,formulas',tableMaxCols:8,tableMaxRows:3,maxChars:850})
console.log(samples.ndjson)
const groups = await saved.inspect({kind:'table',range:'条件分组!B6:L8',include:'values,formulas',tableMaxCols:11,tableMaxRows:3,maxChars:900})
console.log(groups.ndjson)
const benefits = await saved.inspect({kind:'table',range:'条件收益!B6:K8',include:'values,formulas',tableMaxCols:10,tableMaxRows:3,maxChars:900})
console.log(benefits.ndjson)
const errors = await saved.inspect({kind:'match',searchTerm:'#REF!|#DIV/0!|#VALUE!|#NAME\\?|#N/A|#NUM!|#NULL!|#SPILL!|#CALC!',options:{useRegex:true,maxResults:50},summary:'公式校验'})
console.log(errors.ndjson)
// Exercise every summary link on the in-memory copy. The first row of a
// detail tab need not belong to the first character in the summary.
const changes = countRanges.map(({name,range,formulas}) => {
  const counts = saved.worksheets.getItem(main.name).getRange(range)
  assert.deepEqual(counts.formulas,formulas)
  const test = saved.worksheets.getItem(name).getRange('C7')
  const index = ids.indexOf(test.values[0][0])
  assert.ok(index >= 0)
  const before = counts.values[index][0]
  test.values = [[null]]
  return { counts,index,before }
})
saved.recalculate()
for (const {counts,index,before} of changes) assert.equal(counts.values[index][0],before-1)
await fs.mkdir(resolve(destination,'..'), {recursive:true})
await fs.copyFile(output,destination)
console.log('复核完成',destination)
