import { existsSync } from "node:fs";

export const artifactParts = ["flower", "plume", "sands", "goblet", "circlet"];

// These two TCG inventory icons are catalogued by item ID on Genshin Impact Wiki.
const cardItemIcons = {
  UI_GcgIcon_CardCurrency:
    "https://static.wikia.nocookie.net/gensin-impact/images/b/bd/Item_Lucky_Coin.png/revision/latest",
  UI_GcgIcon_Invitation:
    "https://static.wikia.nocookie.net/gensin-impact/images/b/bd/Item_Match_Invitation_Letter.png/revision/latest",
};

// One material/skill may occur on hundreds of pages. The source filename is
// also shared by an artifact's cover and its corresponding equipment piece.
export function imageSpec(images = {}, slot = "icon") {
  const filename = images[`filename_${slot}`];
  const standardAvatar =
    slot === "icon" && filename?.startsWith("UI_AvatarIcon_");
  // Enka serves older silver designs for the five Midlander billets.
  const midlanderBillet = /^UI_ItemIcon_10111[1-5]$/.test(filename);
  const urls = [
    ...new Set(
      [
        filename && !midlanderBillet && `https://enka.network/ui/${filename}.png`,
        // Yatta keeps artifact pieces in its reliquary subdirectory.
        filename &&
          `https://gi.yatta.moe/assets/UI/${filename.startsWith("UI_RelicIcon") ? "reliquary/" : filename.startsWith("UI_MonsterIcon") ? "monster/" : ""}${filename}.png`,
        images[`hoyowiki_${slot}`],
        images[slot],
        images[`mihoyo_${slot}`],
        slot === "icon" && images["hoyolab-avatar"],
        filename?.startsWith("UI_ItemIcon_") &&
          `https://static.nanoka.cc/assets/gi/${filename}.webp`,
        cardItemIcons[filename],
      ].filter(
        (url) =>
          typeof url === "string" &&
          url.startsWith("https://") &&
          (!standardAvatar ||
            new URL(url).pathname.endsWith(`/${filename}.png`)),
      ),
    ),
  ];
  return {
    key: filename ? `asset:${filename}` : urls[0],
    filename,
    urls,
    standardAvatar,
    requireMatchingSource: standardAvatar || midlanderBillet,
  };
}

export function entryImageSlot(entry, kind) {
  return kind === "artifacts"
    ? artifactParts.find((part) => entry[part]) || "flower"
    : "icon";
}

export function cachedImage(spec, cache) {
  for (const key of [spec.key, ...spec.urls]) {
    const image = cache[key];
    // Older caches contain cropped portraits and obsolete Midlander artwork.
    if (spec.requireMatchingSource && !spec.urls.includes(image?.source)) continue;
    if (
      image?.path?.startsWith("/images/") &&
      !image.path.includes("..") &&
      existsSync(`public${image.path}`)
    )
      return image;
  }
}

export function resolveImage(images, slot, cache) {
  const spec = imageSpec(images, slot);
  return cachedImage(spec, cache)?.path || spec.urls[0] || "";
}

export function imageExtension(bytes) {
  if (bytes.length < 100 || bytes.length > 5_000_000) return;
  if (
    bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  )
    return "png";
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return "jpg";
  if (
    bytes.toString("ascii", 0, 4) === "RIFF" &&
    bytes.toString("ascii", 8, 12) === "WEBP"
  )
    return "webp";
}
