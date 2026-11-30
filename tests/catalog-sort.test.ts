import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { Entry } from "../app/types.ts";
import {
  compareCatalogEntries,
  compareReleaseVersions,
} from "../app/utils/catalog-sort.ts";
test("versions sort numerically newest first, including two-digit minor versions", () => {
  assert.deepEqual(["6.9", "7.1", "6.10", "6.2"].sort(compareReleaseVersions), [
    "7.1",
    "6.10",
    "6.9",
    "6.2",
  ]);
  assert.equal(compareReleaseVersions("1.0", "1.0.0"), 0);
});
test("missing or malformed versions are placed last", () => {
  assert(compareReleaseVersions("", "1.0") > 0);
  assert(compareReleaseVersions("1.0", "unknown") < 0);
  assert.equal(compareReleaseVersions(undefined, ""), 0);
});
test("published artifact labels distinguish damage, resistance, attachment duration and healing direction", () => {
  const catalog = JSON.parse(readFileSync("app/data/catalog.json", "utf8")).entries as Entry[];
  const expected: Record<string, string> = {
    "15009": "火附着时间缩短", "15010": "水附着时间缩短", "15011": "雷附着时间缩短", "15013": "冰附着时间缩短",
    "14002": "雷元素抗性", "14003": "火元素抗性", "15005": "雷伤", "15006": "火伤",
    "10013": "受治疗加成", "14004": "治疗加成",
  };
  for (const [id, label] of Object.entries(expected)) {
    const entry = catalog.find(item => item.kind === "artifacts" && item.id === id);
    assert.equal(entry?.secondary, label, id);
    const detail = JSON.parse(readFileSync(`app/data/details/artifacts/${id}.json`, "utf8"));
    assert.equal(detail.secondary, label, id);
  }
});
test("all current weapons have versions; newer swords can precede older bows", () => {
  const { entries } = JSON.parse(
    readFileSync(new URL("../app/data/catalog.json", import.meta.url), "utf8"),
  );
  const weapons = entries.filter((e: any) => e.kind === "weapons");
  assert(weapons.every((e: any) => /^\d+(?:\.\d+)*$/.test(e.releaseVersion)));
  const ordered = [...weapons].sort(
    (a: any, b: any) =>
      compareReleaseVersions(a.releaseVersion, b.releaseVersion) ||
      Number(b.id) - Number(a.id),
  );
  const newestSword = ordered.find((e: any) => e.weaponType === "单手剑");
  const olderBow = ordered.find(
    (e: any) =>
      e.weaponType === "弓" &&
      compareReleaseVersions(newestSword.releaseVersion, e.releaseVersion) < 0,
  );
  assert(olderBow);
  assert(ordered.indexOf(newestSword) < ordered.indexOf(olderBow));
});

const entry = (overrides: Partial<Entry>): Entry => ({
  id: "1",
  kind: "weapons",
  name: "测试",
  rarity: 5,
  releaseVersion: "1.0",
  element: "",
  weaponType: "",
  secondary: "",
  description: "",
  image: "",
  tags: [],
  ...overrides,
});

test("character and weapon defaults use rarity, version, then ID descending", () => {
  for (const kind of ["characters", "weapons"] as const) {
    const records = [
      entry({ kind, id: "90", rarity: 5, releaseVersion: "7.1" }),
      entry({ kind, id: "80", rarity: 4, releaseVersion: "7.2" }),
      entry({ kind, id: "10", rarity: 5, releaseVersion: "7.2" }),
      entry({ kind, id: "20", rarity: 5, releaseVersion: "7.2" }),
      entry({ kind, id: "99", rarity: 5, releaseVersion: undefined }),
    ];
    assert.deepEqual(
      records.sort((a, b) => compareCatalogEntries(a, b, "rarity")).map(e => e.id),
      ["20", "10", "90", "99", "80"],
    );
  }
});

test("rarity precedes version; same-rarity weapons use version then ID", () => {
  const records = [
    entry({ id: "15437", rarity: 4, releaseVersion: "7.1" }),
    entry({ id: "15501", releaseVersion: "1.0" }),
    entry({ id: "11522", releaseVersion: "7.1" }),
    entry({ id: "14524", releaseVersion: "7.1" }),
    entry({ id: "15599", releaseVersion: undefined }),
  ];
  assert.deepEqual(
    records
      .sort((a, b) => compareCatalogEntries(a, b, "rarity"))
      .map((e) => e.id),
    ["14524", "11522", "15501", "15599", "15437"],
  );
});

test("characters use rarity then version; explicit ID and version sorts keep their primary order", () => {
  const high = entry({
    kind: "characters",
    id: "10",
    rarity: 5,
    releaseVersion: "1.0",
  });
  const low = entry({
    kind: "characters",
    id: "20",
    rarity: 4,
    releaseVersion: "7.1",
  });
  assert(compareCatalogEntries(high, low, "rarity") < 0);
  assert(compareCatalogEntries(high, { ...low, rarity: 5 }, "rarity") > 0);
  assert(compareCatalogEntries(
    { ...high, id: "99" }, { ...low, rarity: 5 }, "rarity",
  ) > 0, "a higher ID must not override a newer version at the same rarity");
  assert(compareCatalogEntries(high, low, "id") > 0);
  assert(compareCatalogEntries(high, low, "release") > 0);
  assert(
    compareCatalogEntries(
      { ...high, kind: "artifacts" },
      { ...low, kind: "artifacts" },
      "id",
    ) > 0,
  );
});

test("name sorting ignores punctuation and preserves display names across catalogs", () => {
  const names = [
    "「渔获」",
    "「一心传」名刀",
    "「究极霸王超级魔剑」",
    "阿莫斯之弓",
    "暗铁剑",
  ];
  for (const kind of ["characters", "weapons", "artifacts"] as const) {
    const records = names.map((name, i) =>
      entry({ kind, name, id: String(i + 1) }),
    );
    assert.deepEqual(
      records
        .sort((a, b) => compareCatalogEntries(a, b, "name"))
        .map((e) => e.name),
      [
        "阿莫斯之弓",
        "暗铁剑",
        "「究极霸王超级魔剑」",
        "「一心传」名刀",
        "「渔获」",
      ],
    );
    assert.equal(
      compareCatalogEntries(
        entry({ kind, name: "“阿莫斯之弓”" }),
        entry({ kind, name: "阿莫斯之弓" }),
        "name",
      ),
      0,
    );
  }
});

test("artifacts use maximum rarity before release version and ID", () => {
  const records = [
    entry({ kind: "artifacts", id: "15009", rarity: 4, releaseVersion: "1.0" }),
    entry({ kind: "artifacts", id: "15001", releaseVersion: "1.0" }),
    entry({ kind: "artifacts", id: "14999", releaseVersion: "2.0" }),
    entry({ kind: "artifacts", id: "15000", releaseVersion: "2.0" }),
    entry({ kind: "artifacts", id: "16000", releaseVersion: undefined }),
  ];
  assert.deepEqual(
    records
      .sort((a, b) => compareCatalogEntries(a, b, "rarity"))
      .map((e) => e.id),
    ["15000", "14999", "15001", "16000", "15009"],
  );
});

test("current artifact catalog puts every five-star set before prayer circlets", () => {
  const { entries } = JSON.parse(
    readFileSync(new URL("../app/data/catalog.json", import.meta.url), "utf8"),
  ) as { entries: Entry[] };
  const artifacts = entries.filter((e) => e.kind === "artifacts");
  assert(artifacts.length > 0);
  assert(
    artifacts.every((e) => /^\d+(?:\.\d+)*$/.test(e.releaseVersion || "")),
  );
  const ordered = artifacts.sort((a, b) =>
    compareCatalogEntries(a, b, "rarity"),
  );
  const lastFiveStar = ordered.findLastIndex((e) => e.rarity === 5);
  const firstLowerStar = ordered.findIndex((e) => e.rarity < 5);
  assert(firstLowerStar > lastFiveStar);
  for (const name of ["祭冰之人", "祭雷之人", "祭水之人", "祭火之人"]) {
    assert(ordered.findIndex((e) => e.name === name) > lastFiveStar);
  }
  for (let i = 1; i < ordered.length; i++) {
    const previous = ordered[i - 1]!;
    const current = ordered[i]!;
    if (previous.rarity === current.rarity)
      assert(
        compareReleaseVersions(
          previous.releaseVersion,
          current.releaseVersion,
        ) <= 0,
      );
  }
});
