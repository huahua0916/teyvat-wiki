import db from "genshin-db";
import supplement from "../data/source-supplement-7.2.json" with { type: "json" };
import release from "../data/source-supplement-7.3.json" with { type: "json" };

// The npm release omits some material and enemy records from 7.2.
// Import the original records from the pinned upstream commit, without
// replacing records supplied by future package releases.
db.addData(supplement, false);
db.setOptions({ resultLanguage: "ChineseSimplified", queryLanguages: ["ChineseSimplified", "English"] });

// Keep the local 7.3 snapshot ID-based. The npm package indexes by filename,
// which need not match our keys when it eventually includes these entries.
export const releaseSource = release.source;
for (const [folder, rows] of Object.entries(release.data)) {
  const existing = db[folder]("names", {
    matchCategories: true, verboseCategories: true,
  });
  const ids = new Set(existing.map(row => row.id));
  const data = {}, image = {}, stats = {}, names = {}, namemap = {}, aliases = {};
  for (const row of Object.values(rows)) {
    if (ids.has(row.id)) continue;
    const key = `release73_${row.id}`;
    data[key] = row;
    names[row.name] = key;
    namemap[key] = row.name;
    aliases[row.id] = key;
    image[key] = release.image[folder]?.[row.id];
    stats[key] = release.stats[folder]?.[row.id];
  }
  db.addData({
    data: { ChineseSimplified: { [folder]: data } },
    index: { ChineseSimplified: { [folder]: { names, namemap, aliases } } },
    stats: { [folder]: stats }, image: { [folder]: image },
  }, false);
}

// genshin-db 5.2.15 includes these characters but omits their portrait metadata.
// Verified game assets: https://enka.network/ui/UI_AvatarIcon_Mitya.png
// and https://enka.network/ui/UI_AvatarIcon_Valeriy.png (2026-11-16).
// Keep upstream metadata when a later release supplies it.
db.addData({
  image: {
    characters: {
      mitya: { filename_icon: "UI_AvatarIcon_Mitya" },
      valeriy: { filename_icon: "UI_AvatarIcon_Valeriy" },
    },
  },
}, false);

export default db;
