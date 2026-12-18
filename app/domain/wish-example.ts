import type { Wish, WishArchive } from './wishes';

// Fictional, deliberately has no valid UID and never passes through the storage layer.
export function exampleWishes(): WishArchive {
  const list: Wish[] = [];
  const weapons = ['11301', '15304', '13303', '14302', '15302'];
  const purple = ['10000023', '15401', '10000025', '11403', '10000031'];
  function add(pool: Wish['gacha_type'], count: number, gold: Record<number, string>) {
    for (let i = 1; i <= count; i++) {
      const item = gold[i] ?? (i % 9 === 0 ? purple[(i / 9) % purple.length]! : weapons[i % weapons.length]!);
      list.push({
        id: String(list.length + 1), item_id: item, gacha_type: pool,
        time: new Date(Date.UTC(2026, 0, 1, 18 + Math.floor(list.length / 10) * 24)).toISOString().slice(0, 19).replace('T', ' '),
      });
    }
  }
  add('301', 308, { 35: '10000016', 111: '10000063', 148: '10000042', 226: '10000037', 262: '10000149' });
  add('302', 134, { 54: '15502', 118: '15508' });
  add('200', 105, { 73: '10000035' });
  return { uid: '', timezone: 8, list };
}
