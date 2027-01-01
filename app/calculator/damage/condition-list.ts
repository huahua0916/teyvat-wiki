export interface Subcondition {
  parent: string
  label?: string
  hint?: string
}
export type ConditionLinks = Readonly<Record<string, Subcondition>>

// The report has already applied the character, gear and constellation rules.
// Group only visible controls. In a comparison a field can come from another
// build, so a missing parent must never make an otherwise valid field disappear.
export function conditionList<T extends { key: string }>(fields: readonly T[], links: ConditionLinks) {
  const visible = new Set(fields.map(field => field.key))
  const children = new Map<string, T[]>()
  for (const { parent } of Object.values(links)) children.set(parent, [])
  const roots: T[] = []
  for (const field of fields) {
    const parent = links[field.key]?.parent
    if (parent && visible.has(parent)) children.get(parent)!.push(field)
    else roots.push(field)
  }
  function descendants(key: string): T[] {
    return (children.get(key) ?? []).flatMap(child => [child, ...descendants(child.key)])
  }
  return roots.map(main => ({
    main, grouped: children.has(main.key), rows: [main, ...descendants(main.key)],
  }))
}
