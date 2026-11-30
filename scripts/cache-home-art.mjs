import db from "./lib/source-db.mjs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
db.setOptions({
  resultLanguage: "ChineseSimplified",
  queryLanguages: ["English"],
});
const focus = {
  10000047: 61.27,
  10000089: 51.09,
  10000052: 52.49,
  10000073: 62.26,
  10000030: 43.01,
  10000087: 64.58,
  10000046: 62.76,
  10000037: 62.65,
};
const names = [
  "Furina",
  "Kaedehara Kazuha",
  "Raiden Shogun",
  "Nahida",
  "Zhongli",
  "Neuvillette",
  "Hu Tao",
  "Ganyu",
];
const catalog = JSON.parse(
  await readFile("app/data/catalog.json", "utf8"),
).entries;
await mkdir("public/images/home", { recursive: true });
const slides = [];
for (const name of names) {
  const character = db.characters(name);
  const entry = catalog.find(
    (e) => e.kind === "characters" && String(e.id) === String(character.id),
  );
  const source = character.images.cover1;
  if (!entry || !source || !new URL(source).hostname.endsWith("hoyoverse.com"))
    throw new Error(`No official artwork for ${name}`);
  const image = `/images/home/${character.id}.png`;
  const existing = await readFile(`public${image}`).catch(() => null);
  if (!existing) {
    const response = await fetch(source, {
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) throw new Error(`${name}: ${response.status}`);
    const bytes = Buffer.from(await response.arrayBuffer());
    if (
      !bytes
        .subarray(0, 8)
        .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    )
      throw new Error(`Invalid PNG: ${name}`);
    await writeFile(`public${image}`, bytes);
    console.log(`${entry.name}: ${Math.round(bytes.length / 1024)} KB`);
  }
  slides.push({
    id: String(character.id),
    name: entry.name,
    element: entry.element,
    focus: focus[character.id],
    title: character.title,
    image,
    source,
  });
}
await writeFile(
  "app/data/home-characters.json",
  JSON.stringify(slides, null, 2) + "\n",
);
