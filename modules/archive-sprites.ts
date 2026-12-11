import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { addTemplate, defineNuxtModule } from "nuxt/kit";
import sharp from "sharp";
import type { ArchiveSprite, Detail, ResourceEntry } from "../app/types";
import { characterCore, type CharacterCore } from "../app/utils/character-archive";

const spriteFolders = { characters: "talent-sprites", artifacts: "artifact-sprites" } as const;
type SpriteKind = keyof typeof spriteFolders;

function iconPaths(detail: Detail, kind: SpriteKind): string[] {
  if (kind === "artifacts") {
    const pieces = detail.sections.find(section => section.title === "套装部件")?.blocks ?? [];
    const paths = pieces.flatMap(piece => piece.image?.startsWith("/images/") ? [piece.image] : []);
    return paths.length === 5 ? paths : [];
  }
  const paths = new Set<string>();
  for (const version of [detail, ...(detail.variants ?? [])]) {
    for (const section of version.sections) {
      if (section.title !== "天赋与技能" && section.title !== "命之座") continue;
      for (const block of section.blocks) {
        if (block.image?.startsWith("/images/")) paths.add(block.image);
      }
    }
  }
  return [...paths];
}

async function packIcons(paths: string[], publicDir: string, kind: SpriteKind | "materials") {
  const icons = await Promise.all(paths.map(async path => {
    const input = join(publicDir, path);
    if (kind !== "characters") {
      const side = 160;
      const tile = await sharp(input).resize(side, side, { fit: "contain", background: "#00000000" }).png().toBuffer();
      return { path, input: tile, width: side, height: side, side };
    }
    const { width, height } = await sharp(input).metadata();
    return { path, input, width, height, side: Math.max(width, height) };
  }));
  const columns = Math.ceil(Math.sqrt(icons.length));
  const stride = Math.max(...icons.map(icon => icon.side)) + 2;
  const width = columns * stride;
  const height = Math.ceil(icons.length / columns) * stride;
  const views: ArchiveSprite["views"] = {};
  const tiles = icons.map((icon, index) => {
    const padX = (icon.side - icon.width) / 2;
    const padY = (icon.side - icon.height) / 2;
    const left = (index % columns) * stride + 1 + Math.floor(padX);
    const top = Math.floor(index / columns) * stride + 1 + Math.floor(padY);
    // A square viewport reproduces object-fit: contain without resampling the source.
    views[icon.path] = `${left - padX} ${top - padY} ${icon.side} ${icon.side}`;
    return { input: icon.input, left, top };
  });
  const buffer = await sharp({ create: { width, height, channels: 4, background: "#00000000" } })
    .composite(tiles).webp(kind === "characters" ? { lossless: true } : { quality: 83 }).toBuffer();
  return { buffer, width, height, views };
}

async function writeSprite(kind: SpriteKind | "materials", id: string, paths: string[], publicDir: string, images: string) {
  const { buffer, ...layout } = await packIcons(paths, publicDir, kind);
  const hash = createHash("sha256").update(buffer).digest("hex").slice(0, 12);
  const file = `${id}.${hash}.webp`;
  await writeFile(join(images, file), buffer);
  return { file, ...layout } satisfies ArchiveSprite;
}

async function generateMaterialSprites(source: string, publicDir: string, images: string) {
  const { materialFamilies }: { materialFamilies: ResourceEntry[] } = JSON.parse(await readFile(source, "utf8"));
  const sheets: ArchiveSprite[] = [];
  await mkdir(images, { recursive: true });
  for (const family of materialFamilies) {
    const members = family.members ?? [];
    if (family.category !== "养成材料" || (members.length !== 3 && members.length !== 4)) continue;
    if (!members.every(member => !member.imageUnavailable && member.image.startsWith("/images/"))) continue;
    sheets.push(await writeSprite("materials", family.id, members.map(member => member.image), publicDir, images));
  }
  return sheets;
}

async function generateSprites(kind: SpriteKind, source: string, publicDir: string, images: string, metadata: string, cores?: Record<string, CharacterCore>) {
  await Promise.all([images, metadata].map(dir => mkdir(dir, { recursive: true })));
  const files: Record<string, string> = {};
  for (const name of await readdir(source)) {
    if (!name.endsWith(".json")) continue;
    const detail: Detail = JSON.parse(await readFile(join(source, name), "utf8"));
    const paths = iconPaths(detail, kind);
    if (paths.length) {
      const sprite = await writeSprite(kind, detail.id, paths, publicDir, images);
      files[detail.id] = sprite.file;
      await writeFile(join(metadata, name), JSON.stringify(sprite));
      if (cores) detail.talentSprite = sprite;
    }
    if (cores) cores[detail.id] = characterCore(detail);
  }
  return files;
}

export default defineNuxtModule({
  setup(_, nuxt) {
    const root = nuxt.options.rootDir;
    const publicDir = resolve(root, nuxt.options.dir.public);
    const packs = join(nuxt.options.buildDir, "character-data");
    const materialImages = join(nuxt.options.buildDir, "material-sprites", "images");
    addTemplate({
      filename: "material-sprites.json",
      write: true,
      getContents: async () => JSON.stringify(await generateMaterialSprites(
        join(root, "app/data/resource-catalog.json"), publicDir, materialImages,
      )),
    });
    nuxt.hook("nitro:config", config => {
      (config.publicAssets ??= []).push({ dir: materialImages, baseURL: "/material-sprites", maxAge: 31536000 });
      config.publicAssets.push({ dir: packs, baseURL: "/character-data", maxAge: 31536000 });
    });
    for (const kind of ["characters", "artifacts"] as const) {
      const folder = spriteFolders[kind];
      const source = join(root, "app/data/details", kind);
      const generated = join(nuxt.options.buildDir, folder);
      const images = join(generated, "images");
      const metadata = join(generated, "metadata");
      // Nuxt prepares the production build directory before running its templates.
      addTemplate({
        filename: `${folder}.json`,
        write: true,
        getContents: async () => {
          if (kind !== "characters") return JSON.stringify(await generateSprites(kind, source, publicDir, images, metadata));
          const cores: Record<string, CharacterCore> = {};
          const files = await generateSprites(kind, source, publicDir, images, metadata, cores);
          const json = JSON.stringify(cores);
          const hash = createHash("sha256").update(json).digest("hex").slice(0, 16);
          const corePack = `core.${hash}.json`;
          await mkdir(packs, { recursive: true });
          await Promise.all([
            writeFile(join(packs, corePack), json),
            writeFile(join(packs, corePack + ".gz"), gzipSync(json, { level: 6 })),
          ]);
          return JSON.stringify({ files, corePack });
        },
      });
      nuxt.hook("nitro:config", config => {
        (config.publicAssets ??= []).push({ dir: images, baseURL: "/" + folder, maxAge: 31536000 });
        (config.serverAssets ??= []).push({ dir: metadata, baseName: folder });
      });
    }
  },
});
