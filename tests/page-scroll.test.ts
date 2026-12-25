import { test } from "node:test";
import assert from "node:assert/strict";
import { browseUrl, pageScrollTarget } from "../app/utils/page-scroll.ts";

const route = (fullPath: string) => ({
  fullPath,
  path: fullPath.split(/[?#]/)[0]!,
  hash: fullPath.includes("#") ? `#${fullPath.split("#")[1]}` : "",
});
const top = { left: 0, top: 0 };
const kinds = ["characters", "weapons", "artifacts", "materials", "enemies"];

for (const kind of kinds) {
  test(`${kind}: new navigation starts at top; detail-to-list restores its own list`, () => {
    const url = `/${kind}?q=test`;
    const visit = { url, top: 1800 };
    assert.deepEqual(
      pageScrollTarget(route(url), route("/"), null, visit),
      top,
    );
    assert.deepEqual(
      pageScrollTarget(route(url), route("/calculator"), null, visit),
      top,
    );
    const other = kinds.find((value) => value !== kind)!;
    assert.deepEqual(
      pageScrollTarget(route(url), route(`/${other}`), null, visit),
      top,
    );
    assert.deepEqual(
      pageScrollTarget(route(url), route(`/${kind}/123`), null, visit),
      { left: 0, top: 1800 },
    );
    assert.deepEqual(
      pageScrollTarget(route(`/${kind}`), route(`/${kind}/123`), null, visit),
      top,
    );
    assert.deepEqual(
      pageScrollTarget(route(`/${kind}/123`), route(url), null, visit),
      top,
    );
  });
}

test("calculator starts each level at the top and restores the previous scroll on Back", () => {
  const roster = route("/calculator?uid=123456789");
  const sets = route(roster.fullPath + "&sets=10000037");
  const single = route("/calculator/ganyu?uid=123456789&set=showcase-2");
  const select = route("/calculator/ganyu?uid=123456789&view=select&sets=showcase-2");
  const compare = route("/calculator/ganyu?uid=123456789&view=compare&sets=showcase-2,local-1");
  const saved = { left: 0, top: 480 };
  for (const [from, to] of [[roster, sets], [sets, single], [single, select], [select, compare], [compare, single]] as const) {
    assert.deepEqual(pageScrollTarget(to, from, null), top);
    assert.deepEqual(pageScrollTarget(from, to, saved), saved);
  }
});

test("history restores the actual position, even when the URL contains a stale anchor", () => {
  const saved = { left: 0, top: 2456 };
  assert.deepEqual(
    pageScrollTarget(
      route("/characters/123#materials"),
      route("/materials/456"),
      saved,
    ),
    saved,
  );
  assert.deepEqual(
    pageScrollTarget(route("/weapons"), route("/characters"), saved, {
      url: "/weapons",
      top: 700,
    }),
    saved,
  );
});

test("cross-page targets and repeated chapter clicks locate the specified section", () => {
  assert.deepEqual(
    pageScrollTarget(
      route("/enemies/123#drops"),
      route("/materials/456"),
      null,
    ),
    { anchor: "drops" },
  );
  assert.deepEqual(
    pageScrollTarget(
      route("/calculator#damage-results"),
      route("/calculator#damage-results"),
      null,
    ),
    { anchor: "damage-results" },
  );
  assert.deepEqual(
    pageScrollTarget(
      route("/materials?type=test#catalog-results"),
      route("/materials"),
      null,
    ),
    { anchor: "catalog-results" },
  );
});

test("filtering stays in place; invalid hashes cannot break navigation", () => {
  assert.equal(
    pageScrollTarget(route("/weapons?q=test"), route("/weapons"), null),
    false,
  );
  assert.equal(
    pageScrollTarget(
      route("/materials?q=test#catalog-results"),
      route("/materials#catalog-results"),
      null,
    ),
    false,
  );
  assert.equal(
    pageScrollTarget(
      route("/weapons?q=test"),
      route("/weapons#main-content"),
      null,
    ),
    false,
  );
  assert.deepEqual(
    pageScrollTarget(route("/characters/123#%broken"), route("/"), null),
    top,
  );
  assert.equal(browseUrl("/weapons?q=test#main-content"), "/weapons?q=test");
});
