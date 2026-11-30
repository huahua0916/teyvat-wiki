import snapshot from "~/data/gathering-recipes.json";

export interface GatheringRecipe {
  key: string;
  method: string;
  inputs: { id: string; count: number }[];
  outputs: { id: string; count: number }[];
  random?: boolean;
  primaryOutput?: boolean;
  action?: string;
  seconds?: number;
  mora?: number;
  rank?: number;
  worldLevels?: number[];
}

export const gatheringRecipes: GatheringRecipe[] = snapshot.recipes;
export const consumableCraftingRecipes: GatheringRecipe[] = [...snapshot.recipes, ...snapshot.consumableRecipes];
export const unlistedRecipeNames: Record<string, string> = snapshot.names;
const shopPrices: Record<string, number[]> = snapshot.shopPrices;
export function materialShopPrice(id: string): string {
  const prices = shopPrices[id];
  if (!prices) return "";
  const [min, max] = prices;
  return min === max ? String(min) : `${min}–${max}`;
}
