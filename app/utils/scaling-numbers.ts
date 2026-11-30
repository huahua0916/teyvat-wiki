export interface NumberPart {
  text: string;
  numeric: boolean;
}
export interface ScalingPart extends NumberPart {
  scales: boolean;
  previous?: string;
  direction?: "up" | "down" | "new";
}
const numberPattern = /[+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?(?:%|‰)?/g;
function tokens(text: string, kind: "talent" | "refinement"): NumberPart[] {
  const result: NumberPart[] = [];
  let offset = 0;
  for (const match of text.matchAll(numberPattern)) {
    const between = text.slice(offset, match.index);
    // A talent term can end in a stat name, as in 600.5%攻击力+1201.0%元素精通.
    const addition = kind === "talent" && match[0].startsWith("+") &&
      offset > 0 && /^[\p{L}\s]*$/u.test(between);
    result.push(
      ...Array.from(addition ? between + "+" : between, (text) => ({
        text,
        numeric: false,
      })),
    );
    result.push({ text: addition ? match[0].slice(1) : match[0], numeric: true });
    offset = match.index! + match[0].length;
  }
  result.push(
    ...Array.from(text.slice(offset), (text) => ({ text, numeric: false })),
  );
  return result;
}
const amount = (value: string) => Number.parseFloat(value.replaceAll(",", ""));
const sameNumber = (a: string, b: string) =>
  amount(a) === amount(b) &&
  a.replace(/[+\-\d.,]/g, "") === b.replace(/[+\-\d.,]/g, "");
// Align the surrounding text as well as numeric placeholders. Added refinement clauses
// must not shift every later number (e.g. fixed duration or energy restoration).
function align(current: NumberPart[], reference: NumberPart[]) {
  const width = reference.length + 1;
  const table = new Uint16Array((current.length + 1) * width);
  const matches = (a: NumberPart, b: NumberPart) =>
    (a.numeric && b.numeric) || (!a.numeric && !b.numeric && a.text === b.text);
  for (let i = current.length - 1; i >= 0; i--) {
    for (let j = reference.length - 1; j >= 0; j--) {
      table[i * width + j] = matches(current[i]!, reference[j]!)
        ? table[(i + 1) * width + j + 1]! + 1
        : Math.max(table[(i + 1) * width + j]!, table[i * width + j + 1]!);
    }
  }
  const result = new Map<number, string>();
  let i = 0,
    j = 0;
  while (i < current.length && j < reference.length) {
    if (matches(current[i]!, reference[j]!)) {
      if (current[i]!.numeric) result.set(i, reference[j]!.text);
      i++;
      j++;
    } else if (table[(i + 1) * width + j]! >= table[i * width + j + 1]!) i++;
    else j++;
  }
  return result;
}
export function scalingNumbers(
  value: string,
  variants: readonly string[],
  previous?: string,
  kind: "talent" | "refinement" = "refinement",
): ScalingPart[] {
  const current = tokens(value, kind);
  const references = [...new Set(variants)]
    .filter((text) => text !== value)
    .map((text) => align(current, tokens(text, kind)));
  const before =
    previous === undefined || previous === value
      ? undefined
      : align(current, tokens(previous, kind));
  const parts: ScalingPart[] = [];
  current.forEach((token, index) => {
    const scales =
      token.numeric &&
      references.some(
        (reference) =>
          !reference.has(index) ||
          !sameNumber(token.text, reference.get(index)!),
      );
    const old = before?.get(index);
    const changed =
      scales && before && (old === undefined || !sameNumber(token.text, old));
    const part: ScalingPart = { ...token, scales };
    if (changed) {
      part.previous = old;
      part.direction =
        old === undefined
          ? "new"
          : amount(token.text) > amount(old)
            ? "up"
            : amount(token.text) < amount(old)
              ? "down"
              : undefined;
    }
    const last = parts.at(-1);
    if (!token.numeric && last && !last.numeric) last.text += token.text;
    else parts.push(part);
  });
  return parts;
}
