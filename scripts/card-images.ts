import { join } from "node:path";
import sharp from "sharp";
import catalog from "../app/data/catalog.json";
import resources from "../app/data/resource-catalog.json";
import type { ResourceEntry } from "../app/types";

const resourcesOnCards = [
  ...resources.entries.filter(entry => entry.kind === "enemies"),
  ...resources.materialFamilies,
] as ResourceEntry[];

export const cardImagePaths = new Set([
  ...catalog.entries.map(entry => entry.image),
  ...resourcesOnCards.map(entry => entry.weeklyBoss?.image || entry.referenceImage?.src || entry.image),
].filter(path => path.startsWith("/images/") && /\.(?:png|webp)$/i.test(path)));

// Most cards use 256px originals. Only ship deviations to the browser so
// it advertises actual pixel widths and never asks for an upscaled thumbnail.
export async function cardWidthExceptions(publicDir: string) {
  const widths: Record<string, number> = {};
  for (const path of cardImagePaths) {
    const { width } = await sharp(join(publicDir, path)).metadata();
    if (width !== 256) widths[path] = width;
  }
  return widths;
}
