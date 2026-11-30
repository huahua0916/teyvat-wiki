import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { descriptionParts } from "../app/utils/description-text.ts";
import { scalingNumbers } from "../app/utils/scaling-numbers.ts";
test("ordinary combat descriptions remain plain", () => {
  const value =
    "普通攻击、元素战技、元素爆发、星超导、月感电、超绽放和冰元素范围伤害，攻击力提高18%。";
  assert.deepEqual(descriptionParts(value), [{ text: value }]);
});
test("named states preserve source terms and text without injecting HTML", () => {
  const value = "蛇之狡谋与蛇之狡谋\n<script>alert(1)</script> 攻击力提升18%。";
  const parts = descriptionParts(value, [
    { text: "蛇之狡谋", tone: "keyword" },
  ]);
  assert.equal(parts.filter((p) => p.text === "蛇之狡谋").length, 2);
  assert.equal(parts.map((p) => p.text).join(""), value);
  assert(parts.some((p) => p.text.includes("<script>") && !p.tone));
});
test("imported Skirk burst includes the source terms shown in the reference", () => {
  const detail = JSON.parse(
    readFileSync(
      new URL("../app/data/details/characters/10000114.json", import.meta.url),
      "utf8",
    ),
  );
  const burst = detail.sections[0].blocks.find(
    (b: any) => b.title === "极恶技·灭",
  );
  const parts = descriptionParts(burst.description, burst.descriptionTerms);
  for (const name of ["蛇之狡谋", "七相一闪", "理外之理", "极恶技·尽"])
    assert(
      parts.some((p) => p.text === name && p.tone === "keyword"),
      name,
    );
  assert(
    !parts.some(
      (p) => p.tone && /冰元素范围伤害|普通攻击|元素爆发/.test(p.text),
    ),
  );
  assert(!/\*\*|\{LINK|<color/.test(burst.description));
});
test("refinement values and fixed durations retain their original semantics", () => {
  const variants = ["攻击力提升12%，持续8秒。", "攻击力提升24%，持续8秒。"];
  const parts = scalingNumbers(variants[1]!, variants);
  assert.deepEqual(
    parts.filter((p) => p.scales).map((p) => p.text),
    ["24%"],
  );
  assert(parts.some((p) => p.text === "8" && !p.scales));
  assert.equal(
    parts
      .map((p) =>
        p.numeric
          ? p.text
          : descriptionParts(p.text)
              .map((x) => x.text)
              .join(""),
      )
      .join(""),
    variants[1],
  );
});

test("source markup and quotes cannot recolor generic terms", () => {
  const names = [
    "普通攻击",
    "元素战技",
    "元素爆发",
    "重击",
    "下落攻击",
    "点按",
    "长按",
    "攻击力",
    "冰元素范围伤害",
  ];
  const value = names.map((name) => `「${name}」与${name}`).join("，");
  assert.deepEqual(
    descriptionParts(
      value,
      names.map((text) => ({ text, tone: "keyword" })),
    ),
    [{ text: value }],
  );
  assert.deepEqual(
    descriptionParts("冰元素伤害与攻击力", [
      { text: "冰元素伤害", tone: "cryo" },
      { text: "攻击力", tone: "stat" },
    ]),
    [{ text: "冰元素伤害与攻击力" }],
  );
});
test("named weapon and artifact effects remain highlighted as a whole", () => {
  const value =
    "获得「千年的大乐章·抗争之歌」与「饰金之梦」，普通攻击造成伤害。";
  const parts = descriptionParts(value);
  assert.deepEqual(
    parts.filter((p) => p.tone).map((p) => p.text),
    ["「千年的大乐章·抗争之歌」", "「饰金之梦」"],
  );
  assert.equal(parts.map((p) => p.text).join(""), value);
});

test("quoted character dialogue stays plain while named effects remain highlighted", () => {
  const detail = JSON.parse(
    readFileSync(new URL("../app/data/details/characters/10000035.json", import.meta.url), "utf8"),
  );
  for (const title of ["仙法·寒病鬼差", "仙法·救苦度厄"]) {
    const block = detail.sections[0].blocks.find((item: any) => item.title === title);
    const parts = descriptionParts(block.description, block.descriptionTerms);
    assert(parts.some((part) => part.tone === "keyword"));
    assert(!parts.some((part) => part.tone && /这家伙主要|真名，救苦/.test(part.text)));
    assert.equal(parts.map((part) => part.text).join(""), block.description);
  }
  const value = "寒病鬼差生效。\n\n「寒病鬼差，听我说。」";
  const parts = descriptionParts(value, [{ text: "寒病鬼差", tone: "keyword" }]);
  assert.equal(parts.filter((part) => part.tone).length, 1);
  assert(parts.some((part) => part.text.includes("「寒病鬼差，听我说。」") && !part.tone));
  assert(descriptionParts("施放元素战技「出击，冲天转转！」时造成伤害。")
    .some((part) => part.text === "「出击，冲天转转！」" && part.tone === "keyword"));
});
