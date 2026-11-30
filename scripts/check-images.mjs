import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import db from "./lib/source-db.mjs";
import { imageExtension, imageSpec } from "./lib/images.mjs";

const catalog = JSON.parse(await readFile("app/data/catalog.json", "utf8"));
const cache = JSON.parse(
  await readFile("public/data/image-cache.json", "utf8"),
);
const characters = new Map(
  db
    .characters("names", { matchCategories: true, verboseCategories: true })
    .map((entry) => [String(entry.id), entry]),
);
const paths = new Set();
let references = 0;
function check(value, location) {
  if (!value || typeof value !== "object") return;
  for (const [key, child] of Object.entries(value)) {
    const at = `${location}.${key}`;
    if (key === "image") {
      assert(
        typeof child === "string" &&
          child.startsWith("/images/") &&
          !child.includes(".."),
        `Missing or external image: ${at}: ${child}`,
      );
      paths.add(child);
      references++;
    } else check(child, at);
  }
}
check(catalog.entries, "catalog");
check(
  JSON.parse(await readFile("app/data/progression.json", "utf8")).materials,
  "progression.materials",
);
for (const entry of catalog.entries) {
  const key = `${entry.kind}/${entry.id}`;
  if (entry.kind === "characters") {
    const spec = imageSpec(characters.get(entry.id).images);
    const cached = cache[spec.key];
    assert(
      cached?.path === entry.image && spec.urls.includes(cached.source),
      `${key}: must use the standard game avatar, not alternate wiki artwork`,
    );
  }
  const detail = JSON.parse(
    await readFile(`app/data/details/${key}.json`, "utf8"),
  );
  assert.equal(
    detail.image,
    entry.image,
    `${key}: catalog/detail image mismatch`,
  );
  for (const section of [
    ...detail.sections,
    ...(detail.variants || []).flatMap((variant) => variant.sections),
  ]) {
    if (["命之座", "套装部件"].includes(section.title)) {
      for (const block of section.blocks)
        assert(block.image, `${key}: missing ${block.title} icon`);
    }
  }
  for (const group of [
    ...detail.materials,
    ...(detail.variants || []).flatMap((variant) => variant.materials),
  ]) {
    for (const item of group.items)
      assert(item.image, `${key}: missing material ${item.name}`);
  }
  check(detail, key);
}
// Homepage artwork is cached separately from catalog portraits.
check(JSON.parse(await readFile("app/data/home-characters.json", "utf8")), "home-carousel");
const roots = process.argv.includes("--built")
  ? ["public", ".output/public"]
  : ["public"];
let bytes = 0;
for (const path of paths) {
  const original = await readFile(`public${path}`);
  for (const root of roots) {
    const file =
      root === "public" ? original : await readFile(`${root}${path}`);
    assert(imageExtension(file), `${root}${path}: invalid image content`);
    assert(
      file.equals(original),
      `${root}${path}: stale image in generated site`,
    );
    if (root !== "public" && path.endsWith(".png")) {
      const stem = root + path.replace("/images/", "/images-webp/").slice(0, -4);
      const variants = path.startsWith("/images/home/") ? [".webp", ".small.webp"] : [".webp"];
      for (const suffix of variants) {
        const optimized = await readFile(stem + suffix);
        assert.equal(optimized.toString("ascii", 8, 12), "WEBP", stem + suffix);
      }
    }
  }
  bytes += original.length;
}
console.log(
  `PASS: ${catalog.entries.length} entries, ${references} image references, ${paths.size} valid local images (${(bytes / 1024 / 1024).toFixed(1)} MiB). No empty paths, remote dependencies or missing files. Checked: ${roots.join(", ")}.`,
);
