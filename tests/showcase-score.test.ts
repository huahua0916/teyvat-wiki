import test from 'node:test';
import assert from 'node:assert/strict';
import { grade, showcaseScore } from '../app/domain/showcase-score.ts';
import type { Stat } from '../app/domain/artifact-stats.ts';
import type { ShowcasePiece } from '../app/domain/character-showcase.ts';

function piece(main: [Stat,number], subs: [Stat,number][]): ShowcasePiece {
  return {set:'fixture', rarity:5, level:20, main:{stat:main[0],value:main[1]},
    subs:subs.map(([stat,value]) => ({stat,value,shown:value,precision:'uid'}))};
}
const gear = [
  piece(['hp',4780], [['atkPct',5.8],['em',60.6],['cr',9.3],['cd',14]]),
  piece(['atk',311], [['atkPct',5.3],['em',39.6],['cr',7.4],['cd',28]]),
  piece(['atkPct',46.6], [['cd',18.7],['em',21],['cr',13.6],['defPct',5.1]]),
  piece(['pyro',46.6], [['cr',6.2],['cd',26.4],['atkPct',8.2],['hpPct',4.1]]),
  piece(['cd',62.2], [['atk',15.6],['atkPct',14],['cr',9.3],['em',42]]),
];
const base = {hp:12552,atk:359,def:792};
const score = (pieces: (ShowcasePiece|null)[]) => showcaseScore(pieces, '玛薇卡', '10000106', '火', base);

test('approved five-piece scores and crit value include the main affix exactly once', () => {
  const r = score(gear);
  assert.equal(r.total?.toFixed(1), '272.1');
  assert.equal(r.tier, 'ACE');
  assert.equal(r.crit?.toFixed(1), '240.9');
  assert.equal(r.subs.find(s => s.key === 'cd')?.value.toFixed(1), '87.1');
  assert.equal(grade(r.scores[1]!), 'MAX');
  const crHat = score([null,null,null,null,piece(['cr',31.1], [['cd',17.9]])]);
  assert.equal(crHat.crit?.toFixed(1), '80.1');
  assert.equal(crHat.subs.length, 1);
});
test('empty slots, missing sources and grades at the upper boundary', () => {
  assert.equal(score(Array(5).fill(null)).total, null);
  const partial = score([gear[0]!,null,null,null,null]);
  assert.equal(partial.total, partial.scores[0]);
  assert.equal(partial.tier, grade(partial.total! / 5));
  assert.equal(grade(70), 'MAX');
  for (const r of [showcaseScore(gear,'未知','','火',base),showcaseScore(gear,'玛薇卡','','火')]) {
    assert.equal(r.total, null);
    assert.equal(r.tier, null);
    assert.equal(r.crit?.toFixed(1), '240.9');
  }
});
test('elemental cups and support stats use the current character profile', () => {
  const cup = (stat: Stat) => [null,null,null,piece([stat,46.6],[]),null];
  assert.ok(score(cup('pyro')).total! > score(cup('cryo')).total!);
  const crown = [null,null,null,null,piece(['healing',35.9],[['hp',239],['def',16.2],['er',5.2]])];
  const r = showcaseScore(crown,'芭芭拉','10000014','水',base);
  assert.ok(r.scores[4]! > 0);
  assert.deepEqual(['hp','er','def'].map(stat => r.subs.find(s=>s.key===stat)?.weight), [100,55,0]);
});
