import db from "./lib/source-db.mjs";
import characterSupplement from "./data/character-archive-supplement-7.2.json" with { type: "json" };
import hexereiSupplement from "./data/character-hexerei-talents.json" with { type: "json" };
import { readFile, writeFile, mkdir, rename } from "node:fs/promises";
import {
  artifactParts,
  imageSpec,
  entryImageSlot,
  cachedImage,
  imageExtension,
} from "./lib/images.mjs";

db.setOptions({
  resultLanguage: "ChineseSimplified",
  queryLanguages: ["ChineseSimplified", "English"],
});
const all = (kind) =>
  db[kind]("names", { matchCategories: true, verboseCategories: true });
const cache = await readFile("public/data/image-cache.json", "utf8")
  .then(JSON.parse)
  .catch(() => ({}));
const manifest = new Map();
const materialIds = new Set([
  202, 104001, 104002, 104003, 104011, 104012, 104013,
]);
const withoutSourceIcon = [];
function add(images, slot, name) {
  const spec = imageSpec(images, slot);
  if (!spec.key) throw new Error(`Missing image metadata: ${name} (${slot})`);
  if (!manifest.has(spec.key)) manifest.set(spec.key, { ...spec, name });
}
function materials(costs) {
  for (const list of Object.values(costs || {}))
    for (const item of list) {
      if (Number.isFinite(item.count) && item.count > 0)
        materialIds.add(item.id);
    }
}
for (const kind of ["characters", "weapons", "artifacts"])
  for (const entry of all(kind)) {
    add(entry.images, entryImageSlot(entry, kind), entry.name);
    materials(entry.costs);
    if (kind === "artifacts")
      for (const part of artifactParts) {
        if (entry[part])
          add(entry.images, part, `${entry.name} · ${entry[part].name}`);
      }
  }
for (const kind of ["talents", "constellations"])
  for (const entry of all(kind)) {
    materials(entry.costs);
    for (const [slot, block] of Object.entries(entry)) {
      if (/^(combat|passive|c\d+$)/.test(slot) && block?.name) {
        if (imageSpec(entry.images, slot).key)
          add(entry.images, slot, `${entry.name} · ${block.name}`);
        else
          withoutSourceIcon.push({ name: entry.name, slot, title: block.name });
      }
    }
  }
for (const material of all("materials")) {
  materialIds.delete(material.id);
  if (imageSpec(material.images).key)
    add(material.images, "icon", material.name);
  else
    withoutSourceIcon.push({
      name: material.name,
      slot: "icon",
      title: "来源未提供素材图标",
    });
}
for (const talent of [
  ...Object.values(characterSupplement.travelerPassives),
  ...characterSupplement.manekinTalents,
  ...Object.values(hexereiSupplement.characters),
]) {
  add({ filename_icon: talent.icon }, "icon", talent.title || talent.name);
}
for (const enemy of all("enemies")) add(enemy.images, "icon", enemy.name);
if (materialIds.size) throw new Error(`Unknown materials: ${[...materialIds]}`);

await mkdir("public/images/assets", { recursive: true });
await mkdir("public/data", { recursive: true });
const assets = [...manifest.values()];
const report = {
  total: assets.length,
  cached: 0,
  downloaded: 0,
  missing: [],
  withoutSourceIcon,
};
let next = 0;
const save = () =>
  writeFile("public/data/image-cache.json", JSON.stringify(cache, null, 2));
let checkpoint = Promise.resolve();
function remember(asset, image) {
  for (const key of [asset.key, ...asset.urls]) cache[key] = image;
}
async function download(url) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(12000) });
      if (!res.ok) {
        await res.body?.cancel();
        if (attempt === 0 && (res.status === 429 || res.status >= 500)) {
          await new Promise((resolve) => setTimeout(resolve, 1000));
          continue;
        }
        return;
      }
      if (
        !res.headers.get("content-type")?.startsWith("image/") ||
        Number(res.headers.get("content-length")) > 5_000_000
      ) {
        await res.body?.cancel();
        return;
      }
      const bytes = Buffer.from(await res.arrayBuffer());
      const ext = imageExtension(bytes);
      if (ext) return { bytes, ext };
      return;
    } catch {
      /* Retry a transient timeout once before trying the next source. */
    }
  }
}
async function worker() {
  while (next < assets.length) {
    const asset = assets[next++];
    let image = cachedImage(asset, cache);
    if (image && !imageExtension(await readFile(`public${image.path}`)))
      image = undefined;
    if (!image)
      for (const url of asset.urls) {
        const result = await download(url);
        if (!result) continue;
        const basename =
          asset.filename || asset.key.replace(/[^a-zA-Z0-9_-]/g, "_");
        const path = `/images/assets/${basename}.${result.ext}`;
        await writeFile(`public${path}.tmp`, result.bytes);
        await rename(`public${path}.tmp`, `public${path}`);
        image = { path, source: url };
        report.downloaded++;
        break;
      }
    if (image) {
      remember(asset, image);
      report.cached++;
    } else
      report.missing.push({
        key: asset.key,
        name: asset.name,
        sources: asset.urls,
      });
    const done = report.cached + report.missing.length;
    if (done % 100 === 0) {
      console.log(
        `${done}/${assets.length}: downloaded ${report.downloaded}, missing ${report.missing.length}`,
      );
      checkpoint = checkpoint.then(save);
      await checkpoint;
    }
  }
}
console.log(
  `Checking ${assets.length} unique images (covers, pieces, materials, skills and constellations).`,
);
await Promise.all(Array.from({ length: 10 }, worker));
await checkpoint;
await save();
await writeFile(
  "public/data/image-report.json",
  JSON.stringify(report, null, 2),
);
console.log(JSON.stringify(report, null, 2));
if (report.missing.length) process.exitCode = 1;
console.log("Run npm run data:sync to apply cached paths.");
