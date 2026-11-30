import type { AccountAuth } from "./auth.ts";

const routes: Record<string, string> = {
  "/api/auth/sign-up/email": "POST",
  "/api/auth/sign-in/email": "POST",
  "/api/auth/sign-out": "POST",
  "/api/auth/get-session": "GET",
};
function failure(status: number, code: string) {
  return Response.json(
    { code },
    {
      status,
      headers: { "Cache-Control": "private, no-store", Vary: "Cookie" },
    },
  );
}

// Keep the public auth surface limited to the account actions the UI implements.
export async function handleAccountRequest(
  auth: AccountAuth,
  request: Request,
  clientIP: string,
) {
  const method = routes[new URL(request.url).pathname];
  if (!method) return failure(404, "NOT_FOUND");
  if (request.method !== method) return failure(405, "METHOD_NOT_ALLOWED");
  const headers = new Headers(request.headers);
  // Never trust a caller-supplied IP header. The adapter supplies the socket IP.
  headers.set("x-teyvat-client-ip", clientIP);
  let body: Uint8Array<ArrayBuffer> | undefined;
  if (method === "POST") {
    if (headers.get("origin") !== auth.options.baseURL)
      return failure(403, "INVALID_ORIGIN");
    if (
      headers.get("content-type")?.split(";")[0]?.trim() !== "application/json"
    )
      return failure(415, "INVALID_CONTENT_TYPE");
    if (Number(headers.get("content-length")) > 8192)
      return failure(413, "BODY_TOO_LARGE");
    const reader = request.body?.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    if (reader) {
      while (true) {
        const part = await reader.read();
        if (part.done) break;
        size += part.value.byteLength;
        if (size > 8192) {
          await reader.cancel();
          return failure(413, "BODY_TOO_LARGE");
        }
        chunks.push(part.value);
      }
    }
    body = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      body.set(chunk, offset);
      offset += chunk.byteLength;
    }
  }
  let response = await auth.handler(
    new Request(request.url, { method, headers, body }),
  );
  if (response.ok) {
    const data = await response.json();
    // Session tokens remain in HttpOnly cookies, never in frontend JSON/state.
    const user = data?.user;
    const result = user
      ? { user: { id: user.id, name: user.name, email: user.email } }
      : method === "GET"
        ? null
        : { success: true };
    response = Response.json(result, {
      status: response.status,
      headers: response.headers,
    });
  }
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("Vary", "Cookie");
  return response;
}
