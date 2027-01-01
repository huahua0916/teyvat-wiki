import type { PassiveContext } from '../../../weapon-passive.ts'
import { bowPartyEffects } from '../../../equipment-party.ts'
import { supportsStellar } from '../stellar.ts'

// Shared passives read the current refinement through a, b, c… in archive order.
export function royal({ a, layers, add }: PassiveContext) { add('cr', a * layers('专注层数', 5)); }

export function blackcliff({ a, layers, add }: PassiveContext) { add('atkPct', a * layers('击败敌人层数', 3)); }

export function whiteblind({ a, layers, add }: PassiveContext) {
  const n = layers('普攻或重击命中层数', 4);
  add('atkPct', a * n);
  add('defPct', a * n);
}

export function forest({ a, toggle, add }: PassiveContext) { add('em', a * toggle('leaf', '已拾取种识之叶')); }

export function endurance({ a, layers, add }: PassiveContext) { add('em', a * layers('已消耗的坚忍标记', 3)); }

export function defense({ a, add, skill }: PassiveContext) { add('defPct', a * skill()); }

export function gleam({ isLoadout, triggered, id, needs, a, b, add, reaction, party, moonSign }: PassiveContext) {
  const moon = moonSign();
  needs.moon = !isLoadout || (triggered && moon.max === 2);
  add(id === 11433 ? 'hpPct' : 'em', reaction() * (a + ((isLoadout ? moon.level : party.moon) === 2 ? b : 0)));
}

export function shielded({ a, b, layers, add, extra, shield }: PassiveContext) {
  extra('护盾强效', a);
  add('atkPct', b * layers('攻击命中层数', 5) * (1 + shield()));
}

export function lithic({ wearer, needs, notes, a, b, add, team, party, useTeam, trial }: PassiveContext) {
  needs.elements = true;
  if (!useTeam) return;
  needs.liyue = !trial && team.count > 0;
  const count = Number(wearer.region === '璃月') + party.liyue;
  notes.push('含装备者共 ' + count + ' 位璃月角色');
  add('atkPct', a * count);
  add('cr', b * count);
}

export function skillBonus({ a, persistent }: PassiveContext) { persistent('skill', a); }

export function masteryToAttack({ a, convertAtk, stat }: PassiveContext) { convertAtk(stat('em') * a / 100); }

export function wavewalker({ isLoadout, energy, needs, notes, a, b, persistent, team, useTeam, trial }: PassiveContext) {
  if (!useTeam) return;
  needs.energy = !trial && (!isLoadout || team.count > 0);
  const total = trial?.totalEnergy ?? energy + (isLoadout ? Math.min(team.energy, team.count * 100) : team.energy);
  notes.push('队伍能量上限合计 ' + total);
  persistent('burst', Math.min(b, total * a));
}

export function eventBonus({ id, a, b, toggle, add, reaction }: PassiveContext) {
  const active = id === 12418 ? toggle('trigger', '战技命中或触发元素反应') : reaction();
  add('atkPct', a * active);
  add('em', b * active);
}

export function unity({ a, b, layers, add, all }: PassiveContext) {
  const n = layers('已消耗的团结标记', 3);
  add('atkPct', a * n);
  all(b * n);
}

export function lunar({ isLoadout, id, needs, a, b, c, persistent, party, moonSign }: PassiveContext) {
  const moon = moonSign();
  needs.moon = !isLoadout || moon.max === 2;
  persistent(id === 13433 ? 'electroCharged' : 'bloom', a);
  persistent(id === 13433 ? 'lunarCharged' : 'lunarBloom', b + ((isLoadout ? moon.level : party.moon) === 2 ? c : 0));
}

export function pyroElectro({ a, extra, affected }: PassiveContext) { extra('target', a * affected('火或雷')); }

export function cursed({ persistent }: PassiveContext) { persistent('all', -50); }

export function hydroElectro({ a, extra, affected }: PassiveContext) { extra('target', a * affected('水或雷')); }

export function hydroPyro({ a, extra, affected }: PassiveContext) { extra('target', a * affected('水或火')); }

export function skillStat({ id, a, add, skill }: PassiveContext) { add(id === 15413 ? 'atkPct' : 'em', a * skill()); }

export function partyBow({ actor, id, refinement, wearer, needs, notes, a, toggle, add, extra, persistent, party, useTeam }: PassiveContext) {
  needs.elements = true;
  // A Cryo archer may trigger Stellar Swirl even without Anemo attacks.
  if (id === 15514 && (actor.element === '风' || supportsStellar(actor.id, 'starSwirl'))) {
    add('atkPct', a * toggle('swirl', '已触发扩散或星扩散'));
  }
  if (!useTeam) {
    if (id === 15512) persistent('charged', a);
    return;
  }
  const natlan = wearer.region === '纳塔';
  const effects = bowPartyEffects(id, refinement, party, natlan);
  add('atkPct', effects.atkPct * 100);
  add('em', effects.em);
  extra('移动速度', effects.speed * 100);
  persistent('charged', effects.charged * 100);
  persistent('burst', effects.burst * 100);
  if (id === 15512) {
    persistent('charged', a);
    notes.push('手法 ' + effects.hand + ' 层（含自身） · 演技 ' + effects.stage + ' 层');
  } else if (id === 15431) {
    needs.natlan = party.same > 0;
    notes.push('纳塔或异元素角色共 ' + (party.chain + Number(natlan)) + ' 人');
  } else {
    notes.push('同元素队友 ' + party.same + ' 人，异元素队友 ' + party.other + ' 人');
  }
}
