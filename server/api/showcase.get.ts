import { normalizeShowcase, type ShowcaseResponse } from '../../app/domain/normalize-showcase';

type Showcase = ReturnType<typeof normalizeShowcase>;
const cache = new Map<string,{until:number; record:Showcase}>();
const pending = new Map<string,Promise<Showcase>>();
let retryAt = 0;
const fail = (statusCode:number, message:string) => createError({statusCode,data:{message}});
async function requestShowcase(uid:string) {
  let response:Response;
  try {
    response = await fetch('https://enka.network/api/uid/'+uid, {
      headers:{Accept:'application/json','User-Agent':'TeyvatWiki/1.0 (character showcase)'},
      signal:AbortSignal.timeout(10000),
    });
  } catch { throw fail(502,'暂时无法连接展柜，请稍后重试。'); }
  if (!response.ok) {
    if (response.status===404 || response.status===400) throw fail(404,'没有查到这个 UID，请核对数字。');
    if (response.status===429) {
      retryAt=Date.now()+Math.min(3600,Math.max(1,Number(response.headers.get('retry-after'))||60))*1000;
      throw fail(429,'展柜查询频率过高，请稍后再试。');
    }
    throw fail(502,'展柜服务暂时不可用，请稍后重试。');
  }
  try {
    const raw = await response.json() as ShowcaseResponse;
    const record = normalizeShowcase(raw,uid);
    for (const [key,value] of cache) if (value.until<=Date.now()) cache.delete(key);
    if (cache.size>=128) cache.delete(cache.keys().next().value!);
    cache.set(uid,{until:Date.now()+Math.min(3600,Math.max(1,Number(raw.ttl)||60))*1000,record});
    return record;
  } catch {throw fail(502,'暂时无法读取这份展柜的配装数据。');}
}
function getShowcase(uid:string) {
  const cached=cache.get(uid);
  if (cached && cached.until>Date.now()) return cached.record;
  const existing=pending.get(uid);
  if(existing)return existing;
  if(retryAt>Date.now() || pending.size>=8)throw fail(429,'展柜查询繁忙，请稍后重试。');
  const request=requestShowcase(uid).finally(()=>pending.delete(uid));
  pending.set(uid,request);
  return request;
}
export default defineEventHandler(async event => {
  setResponseHeader(event,'Cache-Control','private, no-store');
  const {uid, profile}=getQuery(event);
  if (typeof uid!=='string' || !/^\d{9,10}$/.test(uid)) throw fail(400,'请输入 9 或 10 位数字 UID。');
  const record = await getShowcase(uid);
  return profile === '1' ? {uid, nickname:record.nickname} : record;
});
