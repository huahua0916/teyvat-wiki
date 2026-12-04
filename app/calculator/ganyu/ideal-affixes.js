// The pool is measured in percentage points of crit rate. One point buys two
// percentage points of crit damage; only explicit equipment crit affixes enter it.
export function artifactCritBudget(artifacts) {
  let budget = 0;
  for (const piece of artifacts)
    for (const affix of [piece.main, ...piece.subs]) {
      if (affix.stat === 'cr') budget += affix.value;
      if (affix.stat === 'cd') budget += affix.value / 2;
    }
  return budget;
}

export function weaponCritBudget(weapon, level, ascension) {
  const stat = weapon.stat;
  if (stat !== 'FIGHT_PROP_CRITICAL' && stat !== 'FIGHT_PROP_CRITICAL_HURT') return 0;
  const state = weapon.states.find((row) => row.level === level && row.ascension === ascension);
  return (state.specialized * 100) / (stat === 'FIGHT_PROP_CRITICAL' ? 1 : 2);
}

export function idealCritOptions(capacity, evaluate) {
  const base = evaluate({ cr: 0, cd: 0 });
  const floor = base.cr * 100,
    ceiling = Math.min(100, floor + capacity);
  const bands = new Map();
  for (let i = Math.round(floor * 10 + 1e-8); i <= Math.round(ceiling * 10 + 1e-8); i++) {
    const wanted = i / 10,
      rate = Math.max(floor, Math.min(ceiling, wanted));
    bands.set(i, { needed: Math.min(capacity, rate - floor), difference: Math.abs(rate - wanted) / 100 });
  }
  return {
    bands,
    at(band) {
      const choice = bands.get(band);
      if (!choice) return null;
      const cr = choice.needed;
      return evaluate({ cr, cd: 2 * (capacity - cr) });
    },
  };
}
