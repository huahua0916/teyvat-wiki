import assert from "node:assert/strict";
import test from "node:test";
import snapshot from "../app/data/gathering-recipes.json" with { type: "json" };

test("gathering materials can have a shop price alongside a recipe or map", () => {
  assert.deepEqual(snapshot.shopPrices["110001"], [150, 180]); // 面粉
  assert.deepEqual(snapshot.shopPrices["101003"], [1500, 1500]); // 水晶块
  assert.equal(snapshot.shopPrices["111027"], undefined); // 任务领取的荧草饵
  assert.ok(snapshot.recipes.some(recipe => recipe.outputs.some(part => part.id === "110001")));
});

test("enhancement ore forging retains its unlock requirements and reward type", () => {
  const ore = snapshot.recipes.filter(recipe => recipe.method === "铁匠铺锻造");
  assert.ok(ore.length > 0 && ore.every(recipe => recipe.rank > 0));
  const resin = ore.find(recipe => recipe.inputs.some(part => part.id === "106"));
  assert.deepEqual(resin?.worldLevels, [3, 4, 5, 6, 7, 8, 9]);
  assert.equal(resin.rank, 30);
  assert.equal(resin.primaryOutput, true);
  assert.deepEqual(resin.outputs, [{ id: "104013", count: 6 }]);
});

test("normal crafting products outside the material catalogue keep their names and ingredients", () => {
  const waypoint = snapshot.recipes.find(recipe => recipe.key === "combine-22005");
  assert.equal(snapshot.names[waypoint.outputs[0].id], "口袋锚点");
  assert.ok(waypoint.inputs.some(part => part.id === "101003"));
  assert.ok(snapshot.recipes.some(recipe => snapshot.names[recipe.outputs[0]?.id] === "「纯洁之水」"));
});

test("consumable recipe lookups include recipes made without gathering materials", () => {
  const recipes = new Map(snapshot.consumableRecipes.map(recipe => [recipe.key, recipe]));
  const dye = recipes.get("combine-30002");
  assert.deepEqual(dye.inputs, [{ id: "100002", count: 1 }]);
  assert.deepEqual(dye.outputs, [{ id: "101402", count: 1 }]);
  const lantern = recipes.get("combine-200004");
  assert.equal(lantern.method, "海灯节活动合成");
  assert.deepEqual(lantern.inputs.map(part => part.id), ["200001", "200002", "200003"]);
  assert.equal(snapshot.names[lantern.outputs[0].id], "霄灯");
  const spear = recipes.get("forge-13013");
  assert.ok(spear.inputs.some(part => part.id === "100619" && part.count === 8));
  assert.deepEqual(spear.outputs, [{ id: "13409", count: 1 }]);
  assert.deepEqual(snapshot.shopPrices["100001"], [200, 240]);
  assert.deepEqual(snapshot.shopPrices["100002"], [170, 170]);
  assert.deepEqual(snapshot.shopPrices["101212"], [240, 280]);
});
