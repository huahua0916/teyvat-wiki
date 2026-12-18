import { showcaseNickname, type CharacterShowcaseResult } from '../domain/character-showcase.ts';

export class StaticShowcaseError extends Error {
  constructor() { super('当前站点没有实时查询服务，可在「我的角色」中导入公开展柜数据。'); }
}

// Older saves may only have a UID. Keep lookups sequential and respect the shared API rate limit.
export async function readMissingNicknames(apiUrl: string, uids: string[], signal: AbortSignal) {
  const names = new Map<string, string>();
  for (const uid of uids) {
    if (signal.aborted) break;
    if (!/^\d{9,10}$/.test(uid)) continue;
    try {
      const response = await fetch(apiUrl+'?uid='+uid+'&profile=1', {cache:'no-store', signal});
      if (response.status === 429 || !response.headers.get('content-type')?.includes('application/json')) break;
      if (!response.ok) continue;
      const data = await response.json();
      const nickname = showcaseNickname(data?.nickname);
      if (data?.uid === uid && nickname) names.set(uid, nickname);
    } catch {
      // A failed lookup should never prevent opening an existing showcase.
      if (signal.aborted) break;
    }
  }
  return names;
}

export async function readPublicShowcase(apiUrl:string, uid:string, signal?: AbortSignal): Promise<CharacterShowcaseResult> {
  if (!/^\d{9,10}$/.test(uid)) throw new Error('请输入 9 或 10 位数字 UID。');
  const response = await fetch(apiUrl+'?uid='+encodeURIComponent(uid), {cache:'no-store', signal});
  const data = await response.json().catch(() => null);
  if (!data && (response.status === 404 || (response.ok && response.headers.get('content-type')?.includes('text/html')))) throw new StaticShowcaseError();
  if (!response.ok) throw new Error(data?.data?.message || '展柜查询失败，请稍后重试。');
  if (data?.uid !== uid || !Array.isArray(data.members)) throw new Error('展柜数据不完整，请重新查询。');
  return data;
}

export async function readPastedShowcase(uid: string, pasted: string) {
  if (pasted.length > 4_000_000) throw new Error('展柜数据过大，请检查粘贴的内容。');
  let raw;
  try { raw = JSON.parse(pasted); }
  catch { throw new Error('请粘贴完整的展柜 JSON 数据。'); }
  if (String(raw?.uid) !== uid) throw new Error('展柜数据与输入的 UID 不一致。');
  const { normalizeShowcase } = await import('~/domain/normalize-showcase');
  return normalizeShowcase(raw, uid);
}
