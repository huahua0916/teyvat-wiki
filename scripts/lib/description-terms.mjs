// Keep only semantic labels; never copy source HTML or arbitrary CSS into the UI.
const colors = {
  "#FFD780FF": "keyword",
  "#FF9999FF": "pyro",
  "#80C0FFFF": "hydro",
  "#FFACFFFF": "electro",
  "#99FFFFFF": "cryo",
  "#80FFD7FF": "anemo",
  "#FFE699FF": "geo",
  "#99FF88FF": "dendro",
};
export function cleanDescription(value) {
  return String(value ?? "")
    .replace(/^#(?=[\s\S]*\{TIMEZONE\})/, "")
    .replace(/。?\{TIMEZONE\}/g, "（服务器时间）。")
    .replace(/<[^>]*>/g, "")
    .replace(/\{\/?LINK[^}]*\}/g, "")
    .replace(/\*\*(.*?)\*\*/gs, "$1")
    .replace(/\\n/g, "\n");
}
export function descriptionTerms(value) {
  const raw = String(value ?? "");
  const terms = new Map();
  for (const match of raw.matchAll(/<color=([^>]+)>(.*?)<\/color>/gs)) {
    const text = cleanDescription(match[2]).trim();
    // Refinement templates use the same color for numeric placeholders as cryo.
    if (!text || !/[\u3400-\u9fff]/u.test(text) || text.includes("\n"))
      continue;
    terms.set(text, {
      text,
      tone: colors[match[1].toUpperCase()] || "keyword",
    });
  }
  for (const match of raw.matchAll(/\*\*([^*]+)\*\*/g)) {
    const text = cleanDescription(match[1]).trim();
    if (text && !terms.has(text)) terms.set(text, { text, tone: "keyword" });
  }
  return [...terms.values()];
}
