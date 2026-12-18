import { isIP } from 'node:net';
import { providerConfig } from '../lib/wish-provider';
import { createWishSync } from '../lib/wish-sync';

const handle = createWishSync(providerConfig(process.env));

export default defineEventHandler(event => {
  setHeader(event, 'Cache-Control', 'private, no-store');
  const trustedHeader = process.env.AUTH_TRUSTED_IP_HEADER;
  const proxyIP = trustedHeader ? getHeader(event, trustedHeader) : undefined;
  const ip = proxyIP && isIP(proxyIP) ? proxyIP : getRequestIP(event, { xForwardedFor: false });
  return handle(toWebRequest(event), ip || 'unknown');
});
