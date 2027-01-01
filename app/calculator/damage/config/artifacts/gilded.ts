export const teammateOptions = ['0 人', '1 人', '2 人', '3 人']
export const gildedHints = {
  reaction: '仅影响本套装，队友合计最多 3 人',
  same: '不含自身，每人提高 14% 攻击力',
  other: '每人提高 50 点元素精通',
}

// A restored trial may contain invalid or conflicting picks. Keep the same
// element count first, matching A Thousand Floating Dreams.
export function gildedCounts(same = 0, other = 0) {
  const count = (n: number) => Number.isFinite(n) ? Math.max(0, Math.min(3, Math.trunc(n))) : 0
  const first = count(same)
  return { same: first, other: Math.min(count(other), 3 - first) }
}

export function gildedBonuses(active: number, same = 0, other = 0) {
  const counts = gildedCounts(same, other)
  return { ...counts, atkPct: active ? .14 * counts.same : 0, em: active ? 50 * counts.other : 0 }
}

export function gildedFields(active: number, same = 0, other = 0) {
  const bonus = gildedBonuses(active, same, other)
  const count = { max: 3, choices: teammateOptions, unit: '人' }
  return {
    bonus,
    same: { ...count, limit: 3 - bonus.other, singleHint: gildedHints.same,
      hint: gildedHints.same + '，当前 +' + Math.round(bonus.atkPct * 100) + '%' },
    other: { ...count, limit: 3 - bonus.same, singleHint: gildedHints.other,
      hint: gildedHints.other + '，当前 +' + bonus.em },
  }
}
