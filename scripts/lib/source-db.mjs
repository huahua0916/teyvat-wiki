import db from "genshin-db";
import supplement from "../data/source-supplement-7.2.json" with { type: "json" };

// The npm release omits ten material records and two source enemies from 7.2.
// Import the original records from the pinned upstream commit, without
// replacing records supplied by future package releases.
db.addData(supplement, false);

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
