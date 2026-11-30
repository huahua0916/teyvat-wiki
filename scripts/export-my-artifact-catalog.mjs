import { readFileSync, writeFileSync } from 'node:fs';
import exceptions from './data/artifact-rarity-exceptions.json' with { type: 'json' };
const { sets } = JSON.parse(readFileSync('app/calculator/data.json', 'utf8'));
const slots = ['生之花', '死之羽', '时之沙', '空之杯', '理之冠'];
const catalog = sets.map(set => {
  const detail = JSON.parse(readFileSync(`app/data/details/artifacts/${set.catalogId}.json`, 'utf8'));
  const rarityText = detail.info.find(item => item.label === '稀有度')?.value;
  const rarities = (rarityText?.match(/\d+/g) || [String(set.rarity)]).map(Number);
  const blocks = detail.sections.find(section => section.title === '套装部件')?.blocks || [];
  const pieces = slots.map(slot => {
    const prefix = slot + ' · ';
    const block = blocks.find(item => item.title.startsWith(prefix));
    return block ? { name: block.title.slice(prefix.length), image: block.image || detail.image } : null;
  });
  const rarityExceptions = exceptions.filter(item => item.id === String(set.catalogId)).map(item => {
    const slot = slots.indexOf(item.slot);
    if (pieces[slot]?.name !== item.piece) throw new Error(`无法匹配特殊星级部件：${set.name} · ${item.piece}`);
    return { slot, rarity: item.rarity };
  });
  return {
    id: set.id, catalogId: set.catalogId, name: set.name, releaseVersion: detail.releaseVersion || '',
    rarities, slots: set.slots, pieces,
    ...(rarityExceptions.length ? { rarityExceptions } : {}),
  };
});
writeFileSync('app/domain/artifact-catalog.json', JSON.stringify(catalog, null, 2) + '\n');
