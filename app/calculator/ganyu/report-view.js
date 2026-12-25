import { damageGroups, formatDamage } from './damage-report.ts';

const marks={
  build:'m12 2 9 5-9 5-9-5 9-5ZM3 12l9 5 9-5M3 17l9 5 9-5',
  sword:'m21 3-1 6-10.5 10.5L5 15 15 4l6-1ZM3.5 13.5l7 7M7 17l-4 4M12 12l8-8',
  target:'M12 3.3A8.7 8.7 0 1 1 12 20.7 8.7 8.7 0 1 1 12 3.3M12 1v4M1 12h4M19 12h4M12 19v4M12 9a3 3 0 1 1 0 6 3 3 0 1 1 0-6Z',
  buff:'m10 3 2.4 6.6L19 12l-6.6 2.4L10 21l-2.4-6.6L1 12l6.6-2.4L10 3ZM19 2v6m-3-3h6m-2 12v5m-2.5-2.5h5',
  flower:'M12 9c-6-7 6-10 3.5-1.1C23 2.8 26 15 16 13c8 5-2 13-4 3-2 10-12 2-4-3C-2 15 1 2.8 8.5 7.9 6-1 18 2 12 9ZM12 10a2 2 0 1 1 0 4 2 2 0 1 1 0-4Z',
  bars:'M3 21h18M5 17v-6h3v6M11 17V4h3v13M17 17V8h3v9',
  down:'M5.5 9 12 15.5 18.5 9'
}
export const reportIcon = k => '<svg class="du-mark du-'+k+'" aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="'+marks[k]+'"/></svg>'

export function damageTable(result, arrowHits, expanded) {
  const groups = damageGroups(result, arrowHits);
  const kinds = new Set();
  const fold = '<tbody class="yh-fold"><tr><td colspan="4"><button type="button" data-act="toggle-other" ' +
    'aria-controls="yh-normal yh-aimed yh-plunge" aria-expanded="' + !!expanded + '" class="yh-fold-btn">' +
    '<span>普通攻击、瞄准射击、下落攻击</span><span class="yh-fold-action">' +
    (expanded ? '收起' : '展开') + reportIcon('down') + '</span></button></td></tr></tbody>';
  const markup = groups.map(({ key, title, rows, secondary }) => {
    const lines = rows.flatMap(hit => {
      kinds.add(hit.kind);
      const attr = hit.total ? 'data-charged-total' : 'data-damage-row="' + hit.id + '"';
      const name = hit.id === 'arrow' ? '霜华矢' + (hit.missed ? '' : '<span class="yh-verb">命中</span>') : hit.label;
      const tag = hit.tag ? '<small>' + hit.tag + '</small>' : '';
      const numbers = ['expected', 'crit'].map(metric =>
        '<td><span class="rd-value">' + (hit.missed ? '—' : formatDamage(hit[metric])) + '</span></td>').join('');
      const cells = [[attr + ' data-kind="' + hit.kind + '"', '<th scope="row">' + name + tag + '</th>' + numbers]];
      if (hit.reaction && !hit.missed) {
        const n = formatDamage(hit.reaction);
        cells.push(['data-reaction-for="' + hit.id + '" data-kind="冰伤"',
          '<th scope="row">' + hit.reactionLabel + '伤害</th><td>' + n + '</td><td>' + n + '</td>']);
      }
      return cells;
    });
    const category = '<th class="yh-type" scope="rowgroup" rowspan="' + lines.length + '">' + title + '</th>';
    const extra = secondary ? ' data-secondary' + (expanded ? '' : ' hidden') : '';
    return (key === 'normal' ? fold : '') + '<tbody id="yh-' + key + '"' + extra + '>' +
      lines.map(([attr, cells], i) => '<tr ' + attr + '>' + (i ? '' : category) + cells + '</tr>').join('') + '</tbody>';
  }).join('');
  const legend = [...kinds].map(kind => '<span data-kind="' + kind + '">' + kind + '</span>').join('');
  return '<section class="pf-settings rd-results" aria-label="伤害明细">' +
    '<div class="yh-head"><h3 id="yh-caption">伤害明细</h3><div class="yh-key">' + legend + '</div></div>' +
    '<div data-output aria-live="polite"><table class="yh-hits" aria-labelledby="yh-caption">' +
    '<colgroup><col style="width:22%"><col style="width:28%"><col style="width:25%"><col style="width:25%"></colgroup>' +
    '<thead><tr><th scope="col">攻击方式</th><th scope="col">伤害项</th><th scope="col">期望伤害</th><th scope="col">暴击伤害</th></tr></thead>' +
    markup + '</table></div></section>';
}
