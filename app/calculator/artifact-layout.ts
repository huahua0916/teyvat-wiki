import { sets } from "./gear.ts";
import type { Build } from "./engine.ts";
export type ArtifactMode = "four" | "two" | "custom";
export function validArtifactLayout(ids: readonly string[]) {
  return (
    ids.length === 5 &&
    ids.every((id, i) => sets.some((s) => s.id === id && s.slots.includes(i)))
  );
}
export function presetArtifactLayout(
  original: readonly string[],
  mode: "four" | "two",
  chosen: readonly string[],
  spare: number,
) {
  if (
    !validArtifactLayout(original) ||
    !Number.isInteger(spare) ||
    spare < 0 ||
    spare > 4
  )
    throw new Error("圣遗物部位无效。");
  const needed = mode === "four" ? 1 : 2;
  if (
    chosen.length !== needed ||
    new Set(chosen).size !== needed ||
    chosen.some(
      (id) =>
        !sets.some(
          (s) =>
            s.id === id &&
            s.id !== "none" &&
            s.slots.length === 5 &&
            (mode === "four" ? !!s.four : !!s.two),
        ),
    )
  )
    throw new Error("请选择有效且不同的套装。");
  let index = 0;
  return original.map((id, i) =>
    i === spare ? id : chosen[mode === "four" ? 0 : Math.floor(index++ / 2)]!,
  );
}
export function applyArtifactLayout(
  build: Build,
  ids: readonly string[],
): Build {
  if (!validArtifactLayout(ids)) throw new Error("套装与圣遗物部位不匹配。");
  return {
    ...build,
    artifacts: build.artifacts.map((artifact, i) => ({
      ...artifact,
      set: ids[i]!,
      main: { ...artifact.main },
      subs: artifact.subs.map((affix) => ({ ...affix })),
    })),
  };
}
