/** Game-ready images, produced from the source art by tools/build_assets.py. */
const FILES = {
  boulder: 'boulder.png',
  boss: 'boss.png',
  tree_large: 'tree_large.png',
  tree_medium: 'tree_medium.png',
  tree_small: 'tree_small.png',
  shrub: 'shrub.png',
  tree_stump: 'tree_stump.png',
  tree_top: 'tree_top.png',
  cottage_intact: 'cottage_intact.png',
  cottage_damaged: 'cottage_damaged.png',
  cottage_rubble: 'cottage_rubble.png',
  tall_house_intact: 'tall_house_intact.png',
  tall_house_damaged: 'tall_house_damaged.png',
  tall_house_rubble: 'tall_house_rubble.png',
  barn_intact: 'barn_intact.png',
  barn_damaged: 'barn_damaged.png',
  barn_rubble: 'barn_rubble.png',
  tower_intact: 'tower_intact.png',
  tower_damaged: 'tower_damaged.png',
  tower_rubble: 'tower_rubble.png',
  dust: 'dust.png',
  grass: 'grass.png',
  rock: 'rock.png',
  backdrop: 'backdrop.jpg',
} as const;

export type AssetName = keyof typeof FILES;
export type Assets = Record<AssetName, HTMLImageElement>;

export async function loadAssets(): Promise<Assets> {
  const entries = await Promise.all(
    (Object.entries(FILES) as [AssetName, string][]).map(
      ([name, file]) =>
        new Promise<[AssetName, HTMLImageElement]>((resolve, reject) => {
          const img = new Image();
          img.onload = () => resolve([name, img]);
          img.onerror = () => reject(new Error(`Could not load ${file}`));
          img.src = `${import.meta.env.BASE_URL}art/${file}`;
        }),
    ),
  );
  return Object.fromEntries(entries) as Assets;
}
