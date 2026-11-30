import { cleanDescription as clean } from "./description-terms.mjs";

export function attributes(attr) {
  if (!attr) return [];
  return attr.labels.map((raw) => {
    const divider = raw.indexOf("|");
    const label = divider < 0 ? raw : raw.slice(0, divider);
    const template = divider < 0 ? "" : raw.slice(divider + 1);
    const levels = Math.max(
      1,
      ...Object.values(attr.parameters).map((a) => a.length),
    );
    return {
      label: clean(label),
      values: Array.from({ length: levels }, (_, i) =>
        clean(
          template.replace(/\{(param\d+):([A-Z0-9]+)\}/g, (_, p, format) => {
            const v = attr.parameters[p]?.[i];
            if (!Number.isFinite(v))
              throw new Error(`Missing talent parameter ${p} at ${i + 1}`);
            const percent = format.endsWith("P"),
              decimals = Number(format.match(/F(\d)/)?.[1] ?? 0);
            return `${(v * (percent ? 100 : 1)).toFixed(decimals)}${percent ? "%" : ""}`;
          }),
        ),
      ),
    };
  });
}
