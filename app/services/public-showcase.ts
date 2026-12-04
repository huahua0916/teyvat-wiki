import type { CharacterShowcaseResult } from '../domain/character-showcase';

export class StaticShowcaseError extends Error {
  constructor() { super('当前站点没有实时查询服务，可在「我的角色」中导入公开展柜数据。'); }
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
