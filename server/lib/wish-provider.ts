import { readWishes, WISH_FILE_LIMIT, WISH_UID_LIMIT } from '../../app/domain/wishes.ts';
import type { WishRole } from '../../app/domain/wish-sync.ts';
import { readWishJson } from './wish-json.ts';

// Contract for a trusted, read-only OAuth device provider. These are adapter
// paths, not miHoYo endpoints. There is intentionally no default provider.
const scope = 'wishes.read';
export class ProviderError extends Error {}
export type ProviderConfig = { site: string; issuer: string; verification: string; client: string };
const local = (url: URL) => ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);

export function providerConfig(env: NodeJS.ProcessEnv): ProviderConfig | undefined {
  const client = env.WISH_SYNC_CLIENT_ID?.trim();
  if (!client || !env.WISH_SYNC_ISSUER || !env.BETTER_AUTH_URL) return;
  try {
    const site = new URL(env.BETTER_AUTH_URL);
    const issuer = new URL(env.WISH_SYNC_ISSUER);
    const verification = new URL(env.WISH_SYNC_VERIFY_ORIGIN || issuer.origin);
    for (const url of [site, issuer, verification]) {
      if (url.pathname !== '/' || url.username || url.password || url.search || url.hash) return;
      if (url.protocol !== 'https:' && !(local(site) && local(url) && url.protocol === 'http:')) return;
    }
    return { site: site.origin, issuer: issuer.origin, verification: verification.origin, client };
  } catch { return; }
}

const invalid = () => new ProviderError('授权服务返回的数据不完整，请稍后重试。');
const validString = (value: unknown, max: number): value is string =>
  typeof value === 'string' && !!value.trim() && value.length <= max && !/[\p{Cc}\p{Cf}]/u.test(value);

function lifetime(seconds: unknown) {
  if (typeof seconds !== 'number' || !Number.isInteger(seconds) || seconds <= 0) throw invalid();
  return Math.min(seconds, 300);
}

export function wishProvider(config: ProviderConfig, send = fetch) {
  async function request(path: string, options: RequestInit, limit = 16384) {
    const response = await send(config.issuer + path, {
      ...options, redirect: 'error', credentials: 'omit', cache: 'no-store',
      signal: AbortSignal.timeout(limit === WISH_FILE_LIMIT ? 25000 : 9000),
    });
    if (response.status === 429) throw new ProviderError('请求过于频繁，请稍后重试。');
    if (response.status === 401 || response.status === 403)
      throw new ProviderError('读取授权无效，请重新扫码。');
    if (!response.ok && !(path === '/oauth/token' && response.status === 400)) throw invalid();
    if (response.headers.get('content-type')?.split(';')[0]?.trim() !== 'application/json') throw invalid();
    const body = await readWishJson(response, limit);
    if (!body || typeof body !== 'object' || (!response.ok && !body.error)) throw invalid();
    return body;
  }
  function exchange(path: string, fields: Record<string, string>) {
    return request(path, { method: 'POST', body: new URLSearchParams({ client_id: config.client, ...fields }) });
  }

  async function begin() {
    const data = await exchange('/oauth/device_authorization', { scope });
    if (!validString(data.device_code, 2048) || !validString(data.user_code, 32)
        || !validString(data.verification_uri_complete, 1024)) throw invalid();
    const url = new URL(data.verification_uri_complete);
    if (url.origin !== config.verification || url.username || url.password || url.href.includes(data.device_code))
      throw invalid();
    const wait = data.interval ?? 5;
    if (!Number.isInteger(wait) || wait < 1 || wait > 300) throw invalid();
    return { device: String(data.device_code), url: url.href, code: String(data.user_code), wait: Number(wait),
      lifetime: lifetime(data.expires_in) };
  }

  async function poll(device: string) {
    const grant = await exchange('/oauth/token', {
      grant_type: 'urn:ietf:params:oauth:grant-type:device_code', device_code: device,
    });
    if (grant.error === 'authorization_pending') return { pending: true, slow: false } as const;
    if (grant.error === 'slow_down') return { pending: true, slow: true } as const;
    if (grant.error === 'access_denied') throw new ProviderError('已拒绝本次授权，存档未改变。');
    if (grant.error === 'expired_token') throw new ProviderError('二维码已过期，请重新获取。');
    if (grant.error || !validString(grant.access_token, 4096) || grant.token_type?.toLowerCase() !== 'bearer'
        || grant.scope !== scope || grant.refresh_token) throw invalid();
    return { pending: false, token: grant.access_token, lifetime: lifetime(grant.expires_in) } as const;
  }

  async function roles(token: string): Promise<WishRole[]> {
    const data = await request('/v1/roles', { headers: { Authorization: 'Bearer ' + token } });
    if (!Array.isArray(data.roles) || data.roles.length > WISH_UID_LIMIT) throw invalid();
    if (!data.roles.length) throw new ProviderError('此账号没有可导入的原神国服角色。');
    const seen = new Set<string>();
    return data.roles.map((role: WishRole) => {
      if (!role || !validString(role.uid, 10) || !/^[1-9]\d{8,9}$/.test(role.uid) || seen.has(role.uid)
          || !validString(role.nickname, 48) || !validString(role.server, 32)) throw invalid();
      seen.add(role.uid);
      return { uid: role.uid, nickname: role.nickname, server: role.server };
    });
  }

  async function read(token: string, uid: string) {
    const data = await request('/v1/roles/' + uid + '/wishes',
      { headers: { Authorization: 'Bearer ' + token } }, WISH_FILE_LIMIT);
    if (!Array.isArray(data.hk4e) || data.hk4e.length !== 1 || String(data.hk4e[0]?.uid) !== uid)
      throw invalid();
    return readWishes({ hk4e: data.hk4e })[0]!;
  }

  return { begin, poll, roles, read };
}
