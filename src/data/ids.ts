// Building ids are permanent. Players' matches are saved by id, so renaming one silently
// drops that building from every portfolio, and reusing one hands players a building they
// never matched. building-ids.json lists every id that has ever shipped; these checks compare
// the current building list against it.

export type IdStatus = 'active' | 'retired'
/** Every id that has ever shipped, and whether its building is still in the game. */
export type IdRegistry = Record<string, IdStatus>

export const REGISTER_COMMAND = 'npm run check-data -- --register'

/** Problems with the current ids against the registry; empty means they agree. */
export function checkIds(currentIds: readonly string[], registry: IdRegistry): string[] {
  const errors: string[] = []
  const current = new Set(currentIds)
  for (const [id, status] of Object.entries(registry)) {
    if (status !== 'active' && status !== 'retired') errors.push(`${id}: building-ids.json must say "active" or "retired"`)
  }
  for (const id of currentIds) {
    if (registry[id] === 'retired') {
      errors.push(`${id}: this id belonged to a building that was removed. Ids are never reused, so give the new building a different id.`)
    } else if (registry[id] === undefined) {
      errors.push(`${id}: new id. Add it to building-ids.json with: ${REGISTER_COMMAND}`)
    }
  }
  for (const [id, status] of Object.entries(registry)) {
    if (status === 'active' && !current.has(id)) {
      errors.push(
        `${id}: in building-ids.json but missing from buildings.json. Ids are permanent, so don't rename a building's id. ` +
          'If the building was removed on purpose, change its entry in building-ids.json to "retired".',
      )
    }
  }
  return errors
}

/** The registry with any new ids added as active. Existing entries are never changed. */
export function registerNewIds(currentIds: readonly string[], registry: IdRegistry): IdRegistry {
  const next = { ...registry }
  for (const id of currentIds) if (next[id] === undefined) next[id] = 'active'
  return next
}
