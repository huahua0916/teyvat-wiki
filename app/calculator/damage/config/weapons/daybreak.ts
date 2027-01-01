// An ordinary hit restores one matching tier. Hexerei restores two tiers
// in all three categories instead, including attacks made off field.
export function daybreakLevel(base: number, category: number, hit = 0, hex = 0) {
  const restored = hit && hex ? 2 : hit === category ? 1 : 0
  return Math.min(6, base + restored)
}
