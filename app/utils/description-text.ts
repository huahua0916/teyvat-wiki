import type { DescriptionTerm } from "../types";
import { damageElementLabels, damageReactions } from "./damage-elements.ts";
export interface DescriptionPart {
  text: string;
  tone?: DescriptionTerm["tone"];
}
// Source emphasis also contains generic headings; those are not proper names.
const genericTerms = new Set([
  ...damageReactions,
  "冻结",
  "结晶",
  "原激化",
  "星烁反应",
  "普通攻击",
  "重击",
  "下落攻击",
  "元素战技",
  "元素爆发",
  "点按",
  "长按",
  "瞄准",
  "瞄准射击",
  "冲刺",
  "跳跃",
  "元素转化",
  "攻击力",
  "生命值上限",
  "生命值",
  "防御力",
  "元素精通",
  "元素充能效率",
  "暴击率",
  "暴击伤害",
  "治疗加成",
  "治疗量",
  "护盾强效",
  "冷却时间",
  ...Object.values(damageElementLabels).flatMap((label) => [
    `${label}元素伤害`,
    `${label}元素范围伤害`,
    `${label}元素抗性`,
    `${label}元素伤害加成`,
  ]),
  "物理伤害",
  "物理范围伤害",
  "物理抗性",
  "物理伤害加成",
]);
function isProperName(text: string): boolean {
  const name = text.replace(/[「」『』“”]/g, "").trim();
  return !!name && !genericTerms.has(name);
}
/** Longest match wins so special reactions and named effects remain intact. */
export function descriptionParts(
  value: string,
  supplied: readonly DescriptionTerm[] = [],
): DescriptionPart[] {
  const terms = new Map<string, DescriptionTerm>();
  // Quoted dialogue and flavor text can look like named effects, but sentences
  // should stay plain, including any source terms that occur inside them.
  const dialogueRanges: { start: number; end: number }[] = [];
  for (const match of value.matchAll(/「([^「」\n]{2,})」/g)) {
    const end = match.index + match[0].length;
    const standalone = (match.index === 0 || value[match.index - 1] === "\n") &&
      (end === value.length || value[end] === "\n");
    if (standalone && /[，。！？…；]/.test(match[1]!)) {
      dialogueRanges.push({ start: match.index, end: match.index + match[0].length });
      continue;
    }
    if (match[1]!.length <= 60 && isProperName(match[1]!))
      terms.set(match[0], { text: match[0], tone: "keyword" });
  }
  for (const term of supplied) {
    if (term.tone === "keyword" && isProperName(term.text))
      terms.set(term.text, term);
  }
  const candidates = [...terms.values()].sort(
    (a, b) => b.text.length - a.text.length,
  );
  const parts: DescriptionPart[] = [];
  let start = 0;
  let plain = "";
  while (start < value.length) {
    const dialogue = dialogueRanges.find((range) => range.start === start);
    if (dialogue) {
      plain += value.slice(dialogue.start, dialogue.end);
      start = dialogue.end;
      continue;
    }
    const term = candidates.find((term) =>
      value.startsWith(term.text, start) &&
      !dialogueRanges.some((range) => start < range.start && start + term.text.length > range.start),
    );
    if (term) {
      if (plain) {
        parts.push({ text: plain });
        plain = "";
      }
      parts.push({ text: term.text, tone: term.tone });
      start += term.text.length;
    } else {
      plain += value[start];
      start++;
    }
  }
  if (plain) parts.push({ text: plain });
  return parts;
}
