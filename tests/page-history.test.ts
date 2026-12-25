import { test } from "node:test";
import assert from "node:assert/strict";
import { recordPageVisit } from "../app/utils/page-history.ts";
import { damageLink, damageRoute } from "../app/utils/damage-route.ts";
import { legacyCalculatorLink, legacyLoadoutLink, loadoutQuery, loadoutSetsLink, showcaseLoadoutLink } from "../app/utils/character-tools.ts";

test("calculator routes retain UID, source and selection order and reject ambiguous comparisons", () => {
  const uid = "123456789";
  const keys = ["local-2", "showcase-2", "showcase-1"];
  for (const view of ["single", "select", "compare"] as const) {
    const link = damageLink(uid, view, keys);
    assert.equal(link.path, "/calculator/ganyu");
    assert.deepEqual(damageRoute(link.query), { uid, view, keys: view === "single" ? keys.slice(0, 1) : keys });
  }
  assert.deepEqual(damageRoute({uid, view:"select"}), {uid, view:"select", keys:[]});
  for (const sets of ["local-1", "showcase-1,showcase-1", "local-1,local-0", "1,2", ["local-1", "local-2"]]) {
    assert.equal(damageRoute({ uid, view:"compare", sets }), undefined);
  }
  assert.equal(damageRoute({set:"showcase-1"}), undefined);
  assert.equal(damageRoute({uid, view:"rank", set:"local-1"}), undefined);
});

test("retired calculator libraries open loadouts without taking over damage views", () => {
  assert.deepEqual(legacyCalculatorLink({ view: "home" }), { path: "/loadouts", query: {} });
  assert.deepEqual(legacyCalculatorLink({ view: "library-new", character: "10000089" }),
    { path: "/loadouts", query: { character: "10000089" } });
  assert.deepEqual(legacyCalculatorLink({ plan: "saved", owner: "guest", character: "10000037" }),
    { path: "/loadouts", query: { character: "10000037", plan: "saved", owner: "guest" } });
  for (const view of ["compare", "rank", "trial"]) assert.equal(legacyCalculatorLink({ view }), undefined);
});

test("showcase links stay on My Characters while old plan links resolve to the loadout editor", () => {
  assert.equal(legacyLoadoutLink({}), undefined);
  assert.equal(legacyLoadoutLink({ uid: "123456789", character: "10000037" }), undefined);
  assert.deepEqual(legacyLoadoutLink({ view: "plans" }), {path: "/loadouts", query: {}});
  assert.deepEqual(legacyLoadoutLink({ view: "plans", uid: "123456789", character: "10000037" }),
    {path: "/loadouts", query: {character: "10000037", uid: "123456789"}});
  assert.deepEqual(legacyLoadoutLink({ view: "plans", mode: "artifacts" }), {path: "/loadouts", query: {}});
  assert.deepEqual(legacyLoadoutLink({ character: "10000089" }), {path: "/loadouts", query: {character: "10000089"}});
  assert.deepEqual(legacyLoadoutLink({ view: "plans", avatar: "10000089", mode: "edit", set: "42", from: "directory" }),
    {path: "/loadouts", query: {character: "10000089", set: "42"}});
  assert.deepEqual(legacyLoadoutLink({ view: "plans", avatar: "10000089", plan: "a", owner: "guest" }),
    {path: "/loadouts", query: { character: "10000089", plan: "a", owner: "guest" }});
});

test("a loadout has one source and never inherits calculator or unrelated navigation state", () => {
  const link = showcaseLoadoutLink("10000007", "123456789", "冰");
  assert.deepEqual(link, {path: "/loadouts", query: {character: "10000007-冰", uid: "123456789"}});
  const old = legacyLoadoutLink({ view: "plans", mode: "inspect", avatar: "10000007-冰", uid: "123456789", set: "-3" });
  assert.deepEqual(old?.query, {...link.query, action: "preview"});
  assert.deepEqual(loadoutQuery({character:"10000089", uid:"123456789", set:"3", action:"copy", plan:"abc", owner:"guest", view:"rank", from:"directory"}),
    {character:"10000089", set:"3", action:"copy"});
  assert.deepEqual(loadoutQuery({view:"compare", session:"stale", set:"-1", action:"preview"}), {});
  assert.deepEqual(loadoutQuery({set:["1","2"], uid:"abc", character:null}), {});
});

test("loadout directory filters stay on the list and editor links keep their own source", () => {
  const scoped = { roster: '123456789', element: '冰' };
  assert.deepEqual(loadoutQuery(scoped), scoped);
  assert.deepEqual(loadoutQuery({ ...scoped, page: '2' }), { ...scoped, page: '2' });
  assert.deepEqual(loadoutQuery({ roster: scoped.roster, page: '2' }), { roster: scoped.roster });
  assert.deepEqual(loadoutQuery({ ...scoped, character: '10000037' }), { character: '10000037' });
  assert.deepEqual(loadoutQuery({ roster: 'invalid' }), {});
  assert.deepEqual(loadoutQuery({ roster: '123456789', q: '弓', page: '2' }), { roster: '123456789', q: '弓', page: '2' });
  const filters = { q: '甘', element: '冰', rarity: '5', weapon: '弓', sort: 'name' };
  assert.deepEqual(loadoutQuery(filters), {});
  assert.deepEqual(loadoutQuery({ ...filters, roster: scoped.roster }), { ...filters, roster: scoped.roster });
  assert.deepEqual(loadoutQuery({ ...filters, character: '10000037' }), { character: '10000037' });
  assert.deepEqual(loadoutQuery({ set: '2' }), { character: '10000037', set: '2' });
});

test("a roster member opens its set list before choosing a source for the editor", () => {
  const roster = '123456789', character = '10000007-冰';
  const list = { roster, sets: character };
  assert.deepEqual(loadoutSetsLink(roster, character), { path: '/loadouts', query: list });
  assert.deepEqual(loadoutQuery({ ...list, element: '冰', set: '1', uid: '987654321' }), list);
  assert.deepEqual(loadoutQuery({ sets: character }), {});
  assert.deepEqual(loadoutQuery({ ...list, roster: 'invalid' }), {});
  assert.deepEqual(loadoutQuery({ character, roster, set: '7' }), { character, roster, set: '7' });
  assert.deepEqual(loadoutQuery({ character, roster, action: 'new' }), { character, roster, action: 'new' });
  assert.deepEqual(loadoutQuery({ character, roster, uid: '987654321' }), { character, uid: '987654321' });
});

test("character and set changes replace one loadout history entry, Back goes to the actual source", () => {
  let visits = recordPageVisit([], { path: "/my-characters", position: 0 });
  visits = recordPageVisit(visits, {path: "/my-characters", position: 1});
  visits = recordPageVisit(visits, {path: "/loadouts", position: 2});
  visits = recordPageVisit(visits, {path: "/loadouts", position: 2});
  assert.deepEqual(visits, [{path: "/my-characters", position: 1}, {path: "/loadouts", position: 2}]);
});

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

test('showcase edition links are scoped to the selected UID and independent of local set IDs', () => {
  const query = { character: '10000037', uid: '123456789', edition: '2' };
  assert.deepEqual(loadoutQuery(query),query);
  assert.deepEqual(loadoutQuery({...query,edition:'-1'}),{character:query.character,uid:query.uid});
  assert.deepEqual(loadoutQuery({...query,set:'5',roster:query.uid}),{character:query.character,set:'5',roster:query.uid});
});
