export type ControlHint = string | ((constellation: number) => string)

// Keep the base text available to the config inspector. A trial resolves the
// rank-specific text on its own copy, never on the shared control definition.
export function describeHint(hint: ControlHint) {
  return typeof hint === 'string' ? { hint } : { hint: hint(0), hintAt: hint }
}
