import { test } from "node:test";
import assert from "node:assert/strict";
import { recordPageVisit } from "../app/utils/page-history.ts";

test("back skips chapters and retains the previous page history position", () => {
  let visits = recordPageVisit([], { path: "/characters", position: 0 });
  visits = recordPageVisit(visits, {
    path: "/characters/10000037",
    position: 1,
  });
  visits = recordPageVisit(visits, {
    path: "/characters/10000037",
    position: 2,
  });
  visits = recordPageVisit(visits, { path: "/materials/104315", position: 3 });
  visits = recordPageVisit(visits, { path: "/materials/104315", position: 4 });
  assert.deepEqual(
    visits.map((v) => v.position),
    [0, 2, 4],
  );
  visits = recordPageVisit(visits, {
    path: "/characters/10000037",
    position: 2,
  });
  assert.deepEqual(
    visits.map((v) => v.position),
    [0, 2],
  );
});
test("replace and back followed by a new branch never retain forward pages", () => {
  const visits = [
    { path: "/weapons", position: 0 },
    { path: "/weapons/15502", position: 1 },
  ];
  assert.deepEqual(
    recordPageVisit(visits, { path: "/artifacts", position: 1 }),
    [
      { path: "/weapons", position: 0 },
      { path: "/artifacts", position: 1 },
    ],
  );
  assert.deepEqual(recordPageVisit(visits, { path: "/weapons", position: 0 }), [
    { path: "/weapons", position: 0 },
  ]);
});
