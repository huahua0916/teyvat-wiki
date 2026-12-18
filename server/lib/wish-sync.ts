import { randomBytes } from 'node:crypto';
import type { SyncResult, WishRole } from '../../app/domain/wish-sync.ts';
import { WishError } from '../../app/domain/wishes.ts';
import { readWishJson } from './wish-json.ts';
import { type ProviderConfig, ProviderError, wishProvider } from './wish-provider.ts';

type Stage = { device: string; next: number; wait: number } | { token: string; roles: WishRole[] };
type Session = { browser: string; expires: number; stage: Stage; busy: boolean; timer?: NodeJS.Timeout };
const id = () => randomBytes(24).toString('base64url');
const idPattern = /^[\w-]{32}$/;

function reply(data: SyncResult | { message: string }, status = 200, cookie?: string) {
  const headers = new Headers({ 'Cache-Control': 'private, no-store', Vary: 'Cookie' });
  if (cookie) headers.set('Set-Cookie', cookie);
  return Response.json(data, { status, headers });
}
const expired = () => reply({ message: '本次授权已结束，请重新获取二维码。' }, 410);

export function createWishSync(config?: ProviderConfig, send = fetch, now = Date.now) {
  const provider = config && wishProvider(config, send);
  const sessions = new Map<string, Session>();
  const starts = new Map<string, number[]>();
  let starting = 0;

  function discard(flow: string) {
    clearTimeout(sessions.get(flow)?.timer);
    sessions.delete(flow);
  }
  function expire(flow: string, session: Session, seconds: number) {
    clearTimeout(session.timer);
    session.expires = now() + seconds * 1000;
    session.timer = setTimeout(() => discard(flow), seconds * 1000);
    session.timer.unref();
  }

  return async function handle(request: Request, ip: string) {
    if (!config || !provider) return reply({ state: 'disabled' });
    if (request.method === 'GET') return reply({ state: 'ready', host: new URL(config.verification).host });
    if (request.method !== 'POST') return reply({ message: '请求方式不支持。' }, 405);
    if (request.headers.get('origin') !== config.site) return reply({ message: '请从本站发起导入。' }, 403);
    if (request.headers.get('content-type')?.split(';')[0]?.trim() !== 'application/json')
      return reply({ message: '仅支持 JSON。' }, 415);
    const input = await readWishJson(request, 512).catch(() => null);
    const invalid = () => reply({ message: '导入请求无效。' }, 400);
    if (!input || typeof input.action !== 'string') return invalid();
    const { action, flow, uid } = input;
    const secure = config.site.startsWith('https:');
    const name = secure ? '__Host-wish-browser' : 'wish-browser';
    const browser = request.headers.get('cookie')?.split(';').map(s => s.trim())
      .find(s => s.startsWith(name + '='))?.slice(name.length + 1);
    try {
      if (action === 'start') {
        if (Object.keys(input).length !== 1) return invalid();
        const cutoff = now() - 60000;
        for (const [key, times] of starts) if (times.at(-1)! <= cutoff) starts.delete(key);
        const recent = (starts.get(ip) ?? []).filter(t => t > cutoff);
        if (recent.length >= 6 || starts.size >= 2048 || starting >= 16 || sessions.size >= 256)
          return reply({ message: '请求过于频繁，请稍后重试。' }, 429);
        starts.set(ip, [...recent, now()]);
        starting++;
        try {
          const { device, url, code, lifetime, wait } = await provider.begin();
          const key = id();
          const owner = browser && idPattern.test(browser) ? browser : id();
          const session: Session = { browser: owner, busy: false, expires: 0, stage: { device, wait, next: now() + wait * 1000 } };
          sessions.set(key, session);
          expire(key, session, lifetime);
          return reply({ state: 'scan', flow: key, url, code, lifetime, wait }, 200,
            name + '=' + owner + '; Max-Age=660; Path=/; HttpOnly; SameSite=Strict' + (secure ? '; Secure' : ''));
        } finally { starting--; }
      }
      if (!['poll', 'read', 'cancel'].includes(action) || typeof flow !== 'string' || !idPattern.test(flow)
          || Object.keys(input).length !== (action === 'read' ? 3 : 2)) return invalid();
      const session = sessions.get(flow);
      if (!session || session.browser !== browser) return expired();
      const live = () => sessions.get(flow) === session && now() < session.expires;
      if (!live() || action === 'cancel') {
        discard(flow);
        return action === 'cancel' ? reply({ state: 'cancelled' }) : expired();
      }
      if (session.busy) return reply({ message: '正在处理，请勿重复操作。' }, 409);
      const stage = session.stage;
      session.busy = true;
      try {
        if (action === 'read') {
          if (!('roles' in stage) || !stage.roles.some(r => r.uid === uid)) return invalid();
          const archive = await provider.read(stage.token, uid);
          if (!live()) return expired();
          discard(flow);
          return reply({ state: 'preview', archive });
        }
        if ('roles' in stage) return reply({ state: 'select', roles: stage.roles,
          lifetime: Math.ceil((session.expires - now()) / 1000) });
        if (now() < stage.next) return reply({ state: 'pending', wait: Math.ceil((stage.next - now()) / 1000) });
        const grant = await provider.poll(stage.device);
        if (!live()) return expired();
        if (grant.pending) {
          if (grant.slow) stage.wait += 5;
          stage.next = now() + stage.wait * 1000;
          return reply({ state: 'pending', wait: stage.wait });
        }
        expire(flow, session, grant.lifetime);
        const roles = await provider.roles(grant.token);
        if (!live()) return expired();
        session.stage = { token: grant.token, roles };
        return reply({ state: 'select', roles, lifetime: Math.ceil((session.expires - now()) / 1000) });
      } catch (error) {
        discard(flow);
        throw error;
      } finally { session.busy = false; }
    } catch (error) {
      if (error instanceof ProviderError || error instanceof WishError) return reply({ message: error.message }, 422);
      return reply({ message: '无法完成本次读取，请稍后重试或导入备份。' }, 502);
    }
  };
}
