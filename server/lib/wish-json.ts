// Bound streamed bodies too, including responses with no Content-Length.
export class BodyLimitError extends Error {}

export async function readWishJson(source: Request | Response, limit: number) {
  const reader = source.body?.getReader();
  if (!reader) throw new SyntaxError();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let size = 0, text = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) throw new BodyLimitError();
      text += decoder.decode(value, { stream: true });
    }
    return JSON.parse(text + decoder.decode());
  } catch (error) {
    if (error instanceof TypeError) throw new SyntaxError();
    throw error;
  } finally {
    await reader.cancel().catch(() => {});
  }
}
