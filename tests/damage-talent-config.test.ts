import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import catalog from '../app/data/catalog.json' with { type: 'json' }
import { loadoutCharacters } from '../app/calculator/loadout.ts'
import { talentConfigs } from '../app/calculator/damage/config/talents/index.ts'
import { talentInfo, talentParam } from '../app/calculator/damage/basic.ts'
import damage from '../app/calculator/damage/talents.json' with { type: 'json' }
import { combatTalents } from '../scripts/lib/combat-talents.mjs'

test('all talent configuration rows regenerate from the archive and cover all 15 levels', async () => {
  const { configs } = await combatTalents(catalog)
  assert.deepEqual(talentConfigs, configs)
  assert.deepEqual(Object.keys(talentConfigs).sort(), loadoutCharacters.map(c => c.key).sort())
  let rows = 0
  for (const c of loadoutCharacters) {
    const cfg = talentConfigs[c.key]!
    assert.equal(cfg.key, c.key)
    assert.equal(cfg.name, c.name)
    for (const slot of ['normal','skill','burst'] as const) {
      for (const row of cfg.rows[slot]) {
        rows++
        for (const n of row.params) for (let lv = 1; lv <= 15; lv++) {
          assert.ok(Number.isFinite(talentParam(c.key,slot,n,lv)), c.name + row.label + ' Lv.' + lv)
        }
      }
    }
  }
  assert.equal(rows,2760)
})

test('constellation boosts use exact talent names instead of assuming both skill and burst', async () => {
  let total = 0, normals = 0
  for (const c of loadoutCharacters) {
    const detail = JSON.parse(await readFile(new URL('../app/data/details/characters/' + c.id + '.json', import.meta.url),'utf8'))
    const src = c.variantElement ? detail.variants.find((v: {name: string}) => v.name === '旅行者 (' + c.variantElement + '元素)') : detail
    const blocks = src.sections.find((s: {title: string}) => s.title === '命之座').blocks
    const boosts = talentConfigs[c.key]!.boosts
    const talents = talentInfo(c.key)
    assert.deepEqual(boosts.map(b => b.constellation), c.id === '10000062' ? [] : [3,5], c.name)
    for (const b of boosts) {
      const description: string = blocks[b.constellation-1].description
      assert.ok(description.includes(talents[b.talent].name), c.name + description)
      assert.equal(b.levels,3)
      if (b.talent === 'normal') normals++
      total++
    }
  }
  assert.equal(total,274)
  assert.equal(normals,10)
})

test('described hit limits are not applied as multipliers', () => {
  for (const [key,slot,n] of [
    ['10000038','burst',2,7], ['10000049','normal',8,3], ['10000056','burst',2,4],
    ['10000074','skill',2,4], ['10000096','skill',3,2], ['10000005-雷','skill',1,3], ['10000007-雷','skill',1,3],
  ] as const) {
    const attr = damage.actors[key][slot] as {hits:{terms:(string|number)[][], count?:number, maxCount?:number}[]}
    const row = attr.hits.find(h => h.terms[0]![0] === n)!
    assert.equal(row.maxCount,undefined,key)
    assert.equal(row.count,undefined,key)
  }
  assert.equal(talentConfigs['10000005-水']!.rows.skill.filter(r => r.kind === 'direct').length,3)
})
