import { isIP } from "node:net";
import { handleAccountRequest } from "../../lib/auth-request";
import { getAccountAuth } from "../../utils/account-auth";

export default defineEventHandler(async (event) => {
  setHeader(event, "Cache-Control", "private, no-store");
  setHeader(event, "Vary", "Cookie");
  let instance;
  try {
    instance = await getAccountAuth();
  } catch {
    throw createError({
      statusCode: 503,
      statusMessage: "Account service unavailable",
    });
  }
  // Only configure this when the reverse proxy overwrites this header and the
  // origin is inaccessible directly. By default forwarded headers are ignored.
  const trustedHeader = process.env.AUTH_TRUSTED_IP_HEADER;
  const proxyIP = trustedHeader ? getHeader(event, trustedHeader) : undefined;
  const clientIP =
    proxyIP && isIP(proxyIP)
      ? proxyIP
      : getRequestIP(event, { xForwardedFor: false });
  return handleAccountRequest(
    instance.auth,
    toWebRequest(event),
    clientIP || "127.0.0.1",
  );
});
