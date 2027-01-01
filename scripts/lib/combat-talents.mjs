// Compile the reviewed talent-table formats once, never parse rounded UI values in the browser.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import db from './source-db.mjs';
import enhancements from '../data/character-enhancements-7.2.json' with { type: 'json' };
import travelers from '../data/character-archive-supplement-7.2.json' with { type: 'json' };
import skills from '../../app/data/showcase-skills.json' with { type: 'json' };
import { attributes } from './talent-attributes.mjs';

const slots = ['normal', 'skill', 'burst'];
const elements = { 火:'pyro', 水:'hydro', 冰:'cryo', 雷:'electro', 风:'anemo', 岩:'geo', 草:'dendro' };
const travelerDepot = { 火:2, 水:3, 风:4, 冰:5, 岩:6, 雷:7, 草:8 };
const stats = { 攻击力:'atk', 生命值上限:'hp', 防御力:'def', 元素精通:'em' };
const paramsIn = text => [...text.matchAll(/\{param(\d+):[A-Z0-9]+\}/g)].map(m => Number(m[1]));

// Use the very same source overrides as the archive, before percentage formatting.
// Talent IDs and proud-skill groups for the twins differ even when the text is shared.
function sourceSlot(id, talent, slot) {
  const { labels, parameters } = talent.attributes;
  const params = Object.fromEntries(Object.entries(parameters).map(([key, values]) => [Number(key.slice(5)), values]));
  const levels = enhancements.characters[id]?.talents.find(t => t.name === talent.name)?.promote;
  let rows = labels;
  if (levels) {
    rows = levels[0].description.filter(row => row &&
      !(id === '10000035' && slot === 'skill' && row.includes('{param7:')));
    for (const n of new Set(rows.flatMap(paramsIn))) params[n] = levels.map(l => l.params[n - 1]);
  }
  if (id === '10000005' && slot === 'normal') {
    const refs = paramsIn(rows.find(r => r.startsWith('重击伤害|')));
    if (refs.length !== 2) throw new Error('Unexpected Aether charged attack');
    refs.forEach((n, i) => { params[n] = travelers.aetherChargedAttack.map(pair => pair[i]); });
  }
  return { rows, params };
}

// Compare the exported values against all 15 archived levels. The formatted
// values are checks only; the runtime always reads the unrounded source curves.
function verifyLevels(actor, talent, block, rows, params) {
  const parameters = Object.fromEntries(Object.entries(params).map(([n, values]) => ['param' + n, values]));
  const rendered = attributes({ labels: rows, parameters });
  for (const [i, row] of rendered.entries()) {
    const expected = block.attributes[i];
    if (row.values.length !== 15 || expected.values.length !== 15)
      throw new Error('Invalid archive level count: ' + actor.name + ' ' + talent.name + ' ' + row.label);
    for (const [j, value] of row.values.entries()) {
      if (value !== expected.values[j]) {
        throw new Error(`Mismatch: ${actor.name} ${talent.name} ${row.label} Lv.${j + 1}: ${value} vs ${expected.values[j]}`);
      }
    }
  }
}

// The level boost is not always for skill/burst. Match the exact talent
// title in the constellation of this element's depot, including normal attacks.
function talentBoosts(actor, source, talents) {
  const blocks = source.sections.find(s => s.title === '命之座')?.blocks;
  if (blocks?.length !== 6) throw new Error('Invalid constellation archive: ' + source.name);
  if (actor.id === '10000062' && blocks.every(b => b.description === '点亮此人一方星空之刻尚未到来。')) return [];
  const result = [];
  for (const [index, block] of blocks.entries()) {
    const match = block.description.match(/技能等级提[高升](\d+)级/);
    if (!match) continue;
    const names = slots.filter(slot => block.description.includes(talents[slot].name));
    if (names.length !== 1 || !block.title.startsWith((index + 1) + ' 命') || Number(match[1]) !== 3)
      throw new Error('Unreviewed talent level bonus: ' + source.name + ' ' + block.title);
    result.push({ constellation: index + 1, talent: names[0], levels: Number(match[1]) });
  }
  if (result.length !== 2 || result[0].constellation !== 3 || result[1].constellation !== 5 || result[0].talent === result[1].talent)
    throw new Error('Unreviewed constellation progression: ' + source.name);
  return result;
}

// These are not independent direct hits. Keep their raw parameters for character rules.
// Some reaction damage is not named as such in the coefficient table.
const reactionOnly = {
  10000119: ['长按二段伤害'],
  10000120: ['雷霆交响伤害', '雷霆交响额外伤害'],
  10000122: ['幻戏虚影一段', '幻戏虚影二段', '幻戏虚影三段'],
  10000125: ['月露涤荡伤害'],
  10000126: ['灵驹飞踏第二段伤害', '月转时隙第四段额外伤害', '技能第二段伤害'],
  10000130: ['露米加力重锤伤害', '露米百万吨重锤伤害'],
  // Both beacon attacks are Stellar-Conduct. Only the core's periodic hit
  // is ordinary Electro damage. https://library.keqingmains.com/characters/electro/mitya
  10000136: ['稳态炉心消耗递变信标伤害', '稳态炉心引爆伤害'],
};
const converted = /附加元素伤害|附带元素伤害|聚风真眼伤害|彩练术弹伤害|焕光追影弹伤害|溢光索魂弹伤害|镇静标记伤害|猫猫球伤害|裁魔之惩伤害/;

function omitReason(id, label, template) {
  if (!/伤害|瞄准射击|幻戏虚影/.test(label)) return 'other';
  if (/总伤害/.test(label)) return 'aggregate';
  if (/提升|增加|提高|加成|减免|间隔|每层能量伤害/.test(label)) return 'modifier';
  if (/星超导|星扩散|月感电|月绽放|月结晶/.test(label) || reactionOnly[id]?.includes(label)) return 'reaction';
  if (converted.test(label) || (id === '10000128' && /狂飙突进|四风将起|苍噬/.test(label))) return 'conversion';
  if (/普通攻击伤害|重击伤害/.test(template)) return 'derived';
  if (label === '奥迹造影伤害' || label === '臼炮直射·抵近轰击伤害') return 'derived';
}

// The talent providing the multiplier and the damage bonus bucket are independent.
function damageKind(id, slot, label) {
  // Unlock skill in the burst table. https://alioth.wiki/gi/char/149
  if (id === '10000149' && label === '裁灭一段冰元素伤害') return 'skill';
  if (slot === 'normal') {
    if (/下坠|坠地/.test(label)) return 'plunge';
    if (/重击|瞄准|霜华|星璇|焰硝矢|荒泷逆袈裟|左一文字|破局矢|花筥箭|藏蕴花矢|隐具|礼花术弹|小小关心|贯影箭|雷霆飞缒|唤灵之祷|功率过载|递变聚爆/.test(label)) return 'charged';
    return 'normal';
  }
  if (label.includes('大火山崩落') || label.includes('踏云献瑞') || label === '闲云冲击波伤害') return 'plunge';
  if (slot === 'skill' || (slot === 'burst' && id === '10000071')) {
    if (/瞬水剑|驰猎伤害|贯夜伤害|鲨鲨撕咬|多重瞄准点按|秘药弹|普通攻击|月转时隙.段伤害/.test(label)) return 'normal';
    if (/重击|^追影弹|幻戏自身/.test(label)) return 'charged';
    if (/下坠|坠地/.test(label)) return 'plunge';
    if (/^[一二三四五六]段(?:冰元素)?伤害$/.test(label) &&
        ['10000033','10000071','10000114','10000120','10000129','10000149'].includes(id)) return 'normal';
  }
  return slot;
}

function damageElement(actor, slot, label) {
  const element = elements[actor.element];
  if (slot === 'normal') {
    if (actor.weaponType === '法器' || /蓄力|霜华|断流|焰硝矢|破局矢|花筥箭|藏蕴花矢|隐具|礼花术弹|灵息之刺|小小关心|贯影箭|刃轮巡猎|雷霆飞缒|重击扫射|冷凝射线|功率过载/.test(label)) return element;
    return 'physical';
  }
  if (actor.id === '10000044' && slot === 'burst' && label === '技能伤害') return 'physical';
  if (label === '光降之剑基础伤害' || label === '四阶高压粉碎伤害') return 'physical';
  return element;
}

function alternatives(label) {
  if (label.includes('低空/高空')) return ['低空', '高空'].map(h => label.replace('低空/高空', h));
  if (label.includes('剑舞步/旋舞步')) return ['剑舞步', '旋舞步'].map(m => label.replace('剑舞步/旋舞步', m));
  switch (label) {
    case '岩脊伤害/共鸣伤害': return ['岩脊伤害','共鸣伤害'];
    case '水月/水轮伤害': return ['水月伤害','水轮伤害'];
    case '总伤害': return ['总伤害 · 生命值＞50%','总伤害 · 生命值≤50%'];
    case '重击伤害': return [0,1,2,3,4].map(n => '重击伤害 · ' + n + ' 枚丹火印');
    case '闲云冲击波伤害': return [1,2,3].map(n => '闲云冲击波 · 步天梯 ' + n + ' 次');
    case '驰猎伤害': return ['驰猎 · 生命之契 ≥100%', '驰猎 · 生命之契 <100%'];
    case '贯夜伤害': return ['贯夜 · 无生命之契', '贯夜 · 生命之契不足100%', '贯夜·契令'];
    default: throw new Error('Unreviewed alternatives: ' + label);
  }
}

function compileHits(actor, slot, name, label, template) {
  const kind = damageKind(actor.id, slot, label);
  const element = damageElement(actor, slot, label);
  const make = (title, terms, count = 1, attr = element) => ({
    label: title, kind, element: attr, terms, ...(count > 1 ? {talentRepeat:count} : {}),
    ...(/总伤害/.test(label) ? {talentTotal:true, noReaction:true} : {}),
    ...(/灵息之刺|流涌之刃/.test(label) || actor.id === '10000087' && label === '水瀑伤害'
      ? {noReaction:true} : {}),
  });
  const expr = template.replace(/^每[个朵]/, '').replace(/\{param(\d+):(?:F\d+)?P\}/g, '$1');
  const parts = expr.match(/^\(?(\d+)(攻击力|元素精通)\+(\d+)(元素精通|生命值上限|防御力)\)?(?:\*(\d+))?$/);
  if (parts) return [make(label, [[+parts[1],stats[parts[2]]],[+parts[3],stats[parts[4]]]], Number(parts[5] ?? 1))];
  const split = expr.match(/^(\d+)冰元素\+(\d+)物理$/);
  if (split) return [
    { ...make(label+' · 冰', [[+split[1],'atk']]), sequence:slot+'.'+split[1] },
    { ...make(label+' · 物理', [[+split[2],'atk']], 1, 'physical'), sequence:slot+'.'+split[1] },
  ];
  // A trailing stat may qualify all of the listed hits, e.g. 兹白's double hit.
  const attr = expr.match(/生命值上限|防御力|元素精通|攻击力/)?.[0];
  const stat = attr ? stats[attr] : 'atk';
  const values = expr.replace(/生命值上限|防御力|元素精通|攻击力/g, '');
  if (!/^\d+(?:\*\d+)?(?:[+/]\d+(?:\*\d+)?)*$/.test(values)) {
    throw new Error('Unreviewed talent template: ' + [name, label, template].join(' '));
  }
  const terms = values.split(/[+/]/);
  const single = (title, part) => {
    const [n, count = 1] = part.split('*').map(Number);
    return make(title, [[n,stat]], count);
  };
  if (values.includes('/')) {
    const names = alternatives(label);
    if (names.length !== terms.length) throw new Error('Mismatched alternatives: ' + name + label);
    return terms.map((s,i) => single(names[i],s));
  }
  if (terms.length > 1 && new Set(terms).size > 1) {
    return terms.map((part,i) => ({
      ...single(label+' · 第'+(i+1)+'击', part),
      sequence:slot+'.'+terms[0].split('*')[0]
    }));
  }
  const [n, count = 1] = terms[0].split('*').map(Number);
  return [make(label, [[n,stat]], count * terms.length)];
}

function compileSlot(actor, slot, talent, block, skillId, curve) {
  const { rows, params } = sourceSlot(actor.id, talent, slot);
  if (!skillId || !block?.image || block.attributes.length !== rows.length) {
    throw new Error('Talent archive mismatch: ' + actor.name + ' ' + talent.name);
  }
  verifyLevels(actor, talent, block, rows, params);
  const hits = [], omitted = [], ids = new Set();
  const categories = [], references = [], repeats = {};
  for (const [i,row] of rows.entries()) {
    let [label, template] = row.split('|');
    if (label !== block.attributes[i].label) throw new Error('Talent row mismatch: ' + actor.name + label);
    const refs = paramsIn(template);
    for (const n of refs) {
      if (!params[n]) throw new Error('Missing talent param: ' + actor.name + label + n);
    }
    label = label.trim().replace(/ 伤害/g, '伤害');
    // 达妮卡's first and fifth hits include both a direct and a separate reaction value.
    if (actor.id === '10000147' && label.endsWith('/星超导伤害')) {
      omitted.push(label.split('/')[0].slice(0,2)+'星超导伤害');
      label = label.split('/')[0];
      template = template.split('/')[0];
    }
    const reason = omitReason(actor.id,label,template);
    categories.push(reason || 'direct');
    references.push({ label: block.attributes[i].label, params: refs, kind: reason || 'direct' });
    // A coefficient repeated in the archive is a label, never a hit budget.
    // Converted attacks use these same source parameters in their own rules.
    if (reason && reason !== 'aggregate') {
      for (const [,param,n] of template.matchAll(/\{param(\d+):[A-Z0-9]+\}[^+*/|]*\*(\d+)/g)) {
        repeats[param] = Number(n);
      }
      if (['reaction','conversion','derived'].includes(reason)) omitted.push(label);
      continue;
    }
    for (const hit of compileHits(actor,slot,talent.name,label,template)) {
      const id = hit.terms[0][0];
      if (ids.has(id) || !hit.element || !hit.terms.every(([n,stat]) => stat && params[n]?.every(v => v > 0))) {
        throw new Error('Invalid hit: ' + actor.name + label);
      }
      if (hit.talentRepeat) repeats[id] = hit.talentRepeat;
      ids.add(id);
      hits.push(hit);
    }
  }
  const indices = Object.fromEntries(Object.entries(params).map(([n,p]) => [n,curve(p)]));
  const data = { id:skillId, name:talent.name, image:block.image, params:indices, hits };
  if (Object.keys(repeats).length) data.repeats = repeats;
  if (omitted.length) data.omitted = omitted;
  return { data, categories, references };
}

export async function combatTalents(archive) {
  const actors = {}, curves = [], indices = new Map(), coverage = {}, configs = {};
  function curve(values) {
    if (values.length !== 15 || !values.every(Number.isFinite)) throw new Error('Invalid combat talent curve');
    const key = JSON.stringify(values);
    if (!indices.has(key)) { indices.set(key, curves.length); curves.push(values); }
    return indices.get(key);
  }
  for (const c of archive.entries.filter(e => e.kind === 'characters' && !e.hidden).sort((a,b) => a.id.localeCompare(b.id))) {
    const file = new URL('../../app/data/details/characters/'+c.id+'.json', import.meta.url);
    const detail = JSON.parse(await readFile(file, 'utf8'));
    for (const element of c.variantElements ?? ['']) {
      const key = element ? c.id+'-'+element : c.id;
      const source = element ? detail.variants.find(v => v.name === '旅行者 ('+element+'元素)') : detail;
      const talents = db.talents(source.name, {matchCategories:false});
      const blocks = source.sections.find(s => s.title === '天赋与技能').blocks;
      const skillKey = element ? c.id+'-'+((c.id === '10000005' ? 500 : 700) + travelerDepot[element]) : c.id;
      const actor = element ? {...c,element, name:c.name + '（' + element + '）'} : c;
      actors[key] = {};
      coverage[key] = {};
      const rows = {};
      slots.forEach((slot,i) => {
        const raw = talents['combat'+(i+1)];
        const block = blocks.find(b => b.title === raw.name);
        const { data, categories, references } = compileSlot(actor,slot,raw,block,skills[skillKey]?.[i]?.[0],curve);
        actors[key][slot] = data;
        coverage[key][slot] = categories;
        rows[slot] = references;
      });
      const constellations = source.sections.find(s=>s.title==='命之座')?.blocks ?? [];
      const icons = Object.fromEntries([
        ['a1',blocks[3]?.image],['a4',blocks[4]?.image],
        ...constellations.map((b,i)=>['c'+(i+1),b.image]),
      ].filter(([,path])=>path));
      configs[key] = { key, name: actor.name, icons, boosts: talentBoosts(actor, source, actors[key]), rows };
    }
  }
  return { data: { source: archive.meta.sourceVersion, supplement: archive.meta.supplement,
    enhancements: enhancements.version, curves, actors }, coverage, configs };
}

export async function exportCombatTalents(archive) {
  const { data, configs } = await combatTalents(archive);
  const target = new URL('../../app/calculator/damage/', import.meta.url);
  await mkdir(target, {recursive:true});
  await mkdir(new URL('config/talents/', target), {recursive:true});
  await writeFile(new URL('talents.json', target), JSON.stringify(data)+'\n');
  await writeFile(new URL('config/talents/registry.json', target), JSON.stringify(configs)+'\n');
  console.log('Combat talents: '+Object.keys(data.actors).length+' characters and variants, '+data.curves.length+' unique parameter curves.');
}
