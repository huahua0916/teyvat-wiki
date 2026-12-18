import catalog from '../data/catalog.json' with { type: 'json' };

export const WISH_FILE_LIMIT = 12 * 1024 * 1024;
export const WISH_RECORD_LIMIT = 50000;
export const WISH_UID_LIMIT = 20;
export const pools = [
  { id: '301', name: '角色活动', limit: 90 },
  { id: '302', name: '武器活动', limit: 80 },
  { id: '500', name: '集录祈愿', limit: 90 },
  { id: '200', name: '常驻祈愿', limit: 90 },
  { id: '100', name: '新手祈愿', limit: 0 },
] as const;
export type PoolId = typeof pools[number]['id'];
export type Wish = { id: string; time: string; item_id: string; gacha_type: PoolId | '400' };
export type WishArchive = { uid: string; timezone: number; list: Wish[] };
export type WishLibrary = WishArchive[];
export const wishPool = (row: Wish): PoolId => row.gacha_type === '400' ? '301' : row.gacha_type;

const items = catalog.entries.filter(e => (e.kind === 'weapons' || e.kind === 'characters') && e.rarity >= 3 && !e.hidden);
const byId = new Map(items.map(e => [e.id, e]));
const byName = new Map(items.map(e => [e.name, e]));
export const wishItem = (row: Wish) => byId.get(row.item_id)!;
export class WishError extends Error {}

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new WishError('文件结构不正确，请选择原神 UIGF 记录。');
  return value as Record<string, unknown>;
}

function digits(value: unknown) {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) return String(value);
  return typeof value === 'string' && /^\d+$/.test(value) ? value : '';
}

function readRow(input: unknown, uid: string, index: number): Wish {
  const row = object(input);
  const label = 'UID ' + uid + ' 第 ' + (index + 1) + ' 条';
  if (row.uid != null && digits(row.uid) !== uid) throw new WishError(label + '的 UID 不一致。');
  const id = digits(row.id);
  if (!id || id.length > 19) throw new WishError(label + '缺少有效记录 ID。长 ID 请用字符串保存。');
  const type = digits(row.gacha_type ?? row.uigf_gacha_type);
  if (type !== '400' && !pools.some(p => p.id === type)) throw new WishError(label + '的卡池类型暂不支持。');
  const time = row.time;
  if (typeof time !== 'string' || !/^20\d\d-\d\d-\d\d \d\d:\d\d:\d\d$/.test(time))
    throw new WishError(label + '的时间格式错误。');
  const date = new Date(time.replace(' ', 'T') + 'Z');
  if (!Number.isFinite(date.getTime()) || formatTime(date) !== time) throw new WishError(label + '的日期无效。');
  const itemId = digits(row.item_id);
  const item = itemId && itemId !== '0' ? byId.get(itemId) : byName.get(typeof row.name === 'string' ? row.name : '');
  if (!item) throw new WishError(label + '无法匹配图鉴，请检查物品 ID 或简中名称。');
  if (row.rank_type && digits(row.rank_type) !== String(item.rarity))
    throw new WishError(label + '的星级与图鉴不符。');
  if (row.count != null && digits(row.count) !== '1') throw new WishError(label + '应为单次祈愿。');
  return { id, time, item_id: item.id, gacha_type: type as Wish['gacha_type'] };
}

function formatTime(date: Date) {
  return date.toISOString().slice(0, 19).replace('T', ' ');
}

export function readWishes(raw: unknown): WishLibrary {
  const data = object(raw);
  const info = object(data.info ?? {});
  // In v2/v3 each file has one UID. In v4 each game has its own array of accounts.
  const archives = Array.isArray(data.hk4e) ? data.hk4e
    : Array.isArray(data.list) && info.uid != null
      ? [{ uid: info.uid, timezone: info.region_time_zone ?? info.timezone, list: data.list }]
      : [];
  if (!archives.length) throw new WishError('没有找到原神祈愿记录，请使用 UIGF JSON 文件。');
  if (archives.length > WISH_UID_LIMIT) throw new WishError('一次最多导入 20 个 UID。');
  let count = 0;
  const result: WishLibrary = [];
  for (const value of archives) {
    const account = object(value);
    const uid = digits(account.uid);
    if (!/^[1-9]\d{8,9}$/.test(uid)) throw new WishError('请检查记录中的原神 UID，应为 9 或 10 位数字。');
    // Older files without a timezone use the regional server's time.
    const offset = account.timezone ?? (uid.startsWith('6') ? -5 : uid.startsWith('7') ? 1 : 8);
    const timezone = typeof offset === 'string' && /^[+-]?\d{1,2}$/.test(offset) ? Number(offset) : offset;
    if (typeof timezone !== 'number' || !Number.isInteger(timezone) || timezone < -12 || timezone > 14)
      throw new WishError('记录中的时区无效。');
    if (!Array.isArray(account.list)) throw new WishError('缺少该 UID 的祈愿列表。');
    if (!account.list.length) continue;
    count += account.list.length;
    if (count > WISH_RECORD_LIMIT) throw new WishError('单次导入最多支持 5 万抽。');
    result.push({ uid, timezone, list: account.list.map((row, i) => readRow(row, uid, i)) });
  }
  if (!result.length) throw new WishError('文件中没有原神祈愿记录。');
  return result;
}

export function parseWishFile(source: string) {
  if (new TextEncoder().encode(source).length > WISH_FILE_LIMIT) throw new WishError('文件超过 12 MB，请分批导入。');
  let raw: unknown;
  try { raw = JSON.parse(source.trim()); }
  catch { throw new WishError('请使用有效的 JSON 备份，不要填写祈愿链接或登录凭据。'); }
  return readWishes(raw);
}

// A ten-pull can have ten identical timestamps. Never round a 19-digit record ID.
const chronological = (a: Wish, b: Wish) =>
  a.time.localeCompare(b.time) || a.id.length - b.id.length || a.id.localeCompare(b.id);

export function mergeWishes(saved: WishLibrary, incoming: WishLibrary) {
  const accounts = new Map(saved.map(a => [a.uid, a]));
  const changes = new Map<string, { added: number; duplicates: number }>();
  for (const batch of incoming) {
    const uid = batch.uid;
    const prev = accounts.get(uid);
    const timezone = prev?.timezone ?? batch.timezone;
    const delta = (timezone - batch.timezone) * 3600000;
    const records = new Map(prev?.list.map(r => [r.id, r]));
    const counts = changes.get(uid) ?? { added: 0, duplicates: 0 };
    for (const original of batch.list) {
      const row = delta ? { ...original, time: formatTime(new Date(Date.parse(original.time.replace(' ', 'T') + 'Z') + delta)) } : original;
      const old = records.get(row.id);
      if (old) {
        if (old.time !== row.time || old.item_id !== row.item_id || wishPool(old) !== wishPool(row))
          throw new WishError('UID ' + uid + ' 存在相同记录 ID 但内容不一致的祈愿，请核对备份。');
        counts.duplicates++;
      } else {
        records.set(row.id, row);
        counts.added++;
      }
    }
    accounts.set(uid, { uid, timezone, list: Array.from(records.values()).sort(chronological) });
    changes.set(uid, counts);
  }
  const library = Array.from(accounts.values());
  if (accounts.size > WISH_UID_LIMIT || library.reduce((n, a) => n + a.list.length, 0) > WISH_RECORD_LIMIT)
    throw new WishError('每个存档空间最多保存 20 个 UID，共 5 万抽。请先备份并清理旧记录。');
  return { library, changes };
}

export function exportWishes(library: WishLibrary) {
  return {
    info: { export_app: '月海亭', export_timestamp: Math.floor(Date.now() / 1000), export_app_version: '1.0', version: 'v4.2' },
    hk4e: library.map(a => ({
      uid: a.uid, timezone: a.timezone, lang: 'zh-cn',
      list: a.list.map(row => {
        const item = wishItem(row);
        return { ...row, uigf_gacha_type: wishPool(row), name: item.name, rank_type: String(item.rarity),
          item_type: item.kind === 'weapons' ? '武器' : '角色', count: '1' };
      }),
    })),
  };
}

export function analyzeWishes(archive: WishArchive) {
  return pools.map(pool => {
    const rows = archive.list.filter(row => wishPool(row) === pool.id);
    const gold: { row: Wish; interval: number | null }[] = [];
    let four = 0, since = 0, total = 0, intervals = 0, gap = false;
    for (const row of rows) {
      since++;
      const rank = wishItem(row).rarity;
      if (rank === 4) four++;
      if (pool.limit && (since > pool.limit || (since === pool.limit && rank !== 5))) gap = true;
      if (rank !== 5) continue;
      // The first five-star has no known predecessor in this archive.
      const interval = gold.length && (!pool.limit || since <= pool.limit) ? since : null;
      gold.push({ row, interval });
      if (interval !== null) { total += interval; intervals++; }
      since = 0;
    }
    return { ...pool, rows, gold, four, since, gap, average: intervals ? total / intervals : null };
  }).filter(p => p.rows.length);
}

export interface WishShelf { library: WishLibrary; revision: string }
export type WishChange = { add: WishLibrary } | { remove: string };

export function changeWishes(current: WishShelf, revision: string, change: WishChange): WishShelf {
  if (current.revision !== revision) throw new WishError('记录已在其他页面更新，请重新载入后再试。');
  let library: WishLibrary;
  if ('add' in change) {
    library = mergeWishes(current.library, change.add).library;
  } else {
    library = current.library.filter(a => a.uid !== change.remove);
    if (library.length === current.library.length) throw new WishError('没有找到要删除的记录。');
  }
  return { library, revision: crypto.randomUUID() };
}
