export const mapBase =
  "https://act.mihoyo.com/ys/app/interactive-map/index.html?lang=zh-cn#/map/2";
export const cleanResourceText = (value) =>
  String(value ?? "")
    .replace(/<[^>]*>/g, "")
    .replace(/\\n/g, "\n")
    .trim();
export const resourceSources = (sources = []) => [
  ...new Set(
    sources.map(cleanResourceText).filter((s) => s && !/占位|\{\d+\}/.test(s)),
  ),
];
export function flattenLabels(tree) {
  return tree.flatMap((node) => [node, ...flattenLabels(node.children || [])]);
}
// These recommendation titles misspell the material named by the shared route's points.
const routeTitleCorrections = new Map([
  ["1717496872349106931102-0ca46782-f75a-46f3-8afb-3ede5c1947e4", [100022, "落落梅采集路线", "落落莓采集路线"]],
  ["1683614679349106937907-4261bea2-5f7f-4177-b4ad-5147b9a86cf8", [101214, "帕蒂莎兰采集路线", "帕蒂沙兰采集路线"]],
  ["17430150681606083517418-8f01d7a7-a202-4629-b45a-590df3cde8c5", [101255, "硫鳞石采集路线", "琉鳞石采集路线"]],
]);
export function recommendedMapRoutes(label) {
  return (label.recommend_route_list || []).flatMap((route) => {
    try {
      const url = new URL(route.url);
      if (url.protocol !== "https:" || !["act.mihoyo.com", "webstatic.mihoyo.com"].includes(url.hostname)) return [];
      const shareId = new URLSearchParams(url.hash.split("?")[1]).get("share_id");
      // The official tree also attaches the Philanemo Mushroom path to the common mushroom.
      if (label.item_id === 100011) {
        if (shareId === "17751202573343075312099-1d5dd390-8963-4362-b8a3-ef0740e640e3" ||
            route.name?.trim() === "慕风蘑菇采集路线") return [];
      }
      const correction = routeTitleCorrections.get(shareId);
      const name = correction && correction[0] === label.item_id && correction[1] === route.name?.trim()
        ? correction[2] : route.name;
      return [{ name, url: route.url }];
    } catch {
      return [];
    }
  });
}
export function findMapLabel(entry, kind, labels) {
  const leaves = labels.filter((x) => x.node_type === 2);
  if (kind === "materials")
    return (
      leaves.find((x) => x.item_id === entry.id) ||
      leaves.find((x) => x.name === entry.name)
    );
  return (
    leaves.find((x) => x.name === entry.name) ||
    leaves.find(
      (x) => entry.investigation?.name && x.name === entry.investigation.name,
    )
  );
}
export function dropLinks(rewards, materials, artifacts) {
  const seen = new Set();
  return (rewards || [])
    .map((reward) => {
      const material = materials.get(reward.id);
      const artifact = artifacts.find((x) => x.name === reward.name);
      const linked = material
        ? {
            id: String(material.id),
            kind: "materials",
            name: material.name,
            rarity: material.rarity || 0,
          }
        : artifact
          ? {
              id: artifact.id,
              kind: "artifacts",
              name: artifact.name,
              rarity: artifact.rarity,
            }
          : {
              id: String(reward.id),
              kind: null,
              name: cleanResourceText(reward.name),
              rarity: reward.rarity || 0,
            };
      const key = `${linked.kind}/${linked.id}`;
      if (seen.has(key)) return null;
      seen.add(key);
      // rewardPreview counts are not guaranteed per-kill quantities. Do not expose them as drop counts/rates.
      return linked;
    })
    .filter(Boolean);
}
