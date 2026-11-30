import { test } from "node:test";
import assert from "node:assert/strict";
import {
  cleanDescription,
  descriptionTerms,
} from "../scripts/lib/description-terms.mjs";
test("source links and colors become plain text plus semantic terms", () => {
  const raw =
    "{LINK#N1}<color=#FFD780FF>蛇之狡谋</color>{/LINK}\\n造成<color=#99FFFFFF>冰元素范围伤害</color>。";
  assert.equal(cleanDescription(raw), "蛇之狡谋\n造成冰元素范围伤害。");
  assert.deepEqual(descriptionTerms(raw), [
    { text: "蛇之狡谋", tone: "keyword" },
    { text: "冰元素范围伤害", tone: "cryo" },
  ]);
});
test("numeric refinement colors never become cryo keywords", () => {
  assert.deepEqual(
    descriptionTerms(
      "<color=#99FFFFFF>{0}</color>，<color=#99FFFFFF>12%</color>",
    ),
    [],
  );
});
test("unknown colors stay in the fixed palette, and markdown fallback is stripped", () => {
  assert.deepEqual(descriptionTerms("<color=red>七相一闪</color>"), [
    { text: "七相一闪", tone: "keyword" },
  ]);
  assert.equal(cleanDescription("**七相一闪**"), "七相一闪");
  assert.deepEqual(descriptionTerms("**七相一闪**"), [
    { text: "七相一闪", tone: "keyword" },
  ]);
});
