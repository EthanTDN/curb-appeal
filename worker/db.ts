// The little of Cloudflare D1's API that the Worker uses, and the database schema.
// Typed by hand so the Worker code needs no Cloudflare type package; the tests run against a
// real local D1 (see worker/testDb.ts), which catches any mismatch.

export interface D1Result<T = Record<string, unknown>> {
  results: T[]
  meta: { changes: number }
}

export interface D1Statement {
  bind(...values: unknown[]): D1Statement
  first<T = Record<string, unknown>>(): Promise<T | null>
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>
  run(): Promise<D1Result>
}

export interface D1 {
  prepare(sql: string): D1Statement
  batch(statements: D1Statement[]): Promise<D1Result[]>
}

/**
 * The whole schema. Every statement is safe to run again, so the Worker creates what's
 * missing the first time it handles a request and nobody has to run migrations by hand.
 * To change the schema later, add statements that are also safe to repeat (CREATE ... IF NOT
 * EXISTS). For anything that isn't, such as ALTER TABLE, keep a version number in `meta`.
 */
export const SCHEMA: readonly string[] = [
  // One row per player, building and day. Raw rows are deleted after RAW_SWIPE_DAYS.
  `CREATE TABLE IF NOT EXISTS swipes (
     player_hash TEXT NOT NULL,
     day         TEXT NOT NULL,
     building_id TEXT NOT NULL,
     direction   TEXT NOT NULL CHECK (direction IN ('approve', 'deny')),
     matched     INTEGER NOT NULL DEFAULT 0,
     PRIMARY KEY (player_hash, day, building_id)
   ) WITHOUT ROWID`,
  // Counts per building and day, kept for good. Leaderboards and team stats read only this.
  `CREATE TABLE IF NOT EXISTS daily_totals (
     day         TEXT NOT NULL,
     building_id TEXT NOT NULL,
     approvals   INTEGER NOT NULL DEFAULT 0,
     denials     INTEGER NOT NULL DEFAULT 0,
     matches     INTEGER NOT NULL DEFAULT 0,
     PRIMARY KEY (day, building_id)
   ) WITHOUT ROWID`,
  // Keeps daily_totals in step with swipes, in the same transaction as the insert. A swipe
  // that is ignored as a duplicate or for being over the daily limit never fires it.
  `CREATE TRIGGER IF NOT EXISTS swipes_count AFTER INSERT ON swipes BEGIN
     INSERT INTO daily_totals (day, building_id, approvals, denials, matches)
     VALUES (NEW.day, NEW.building_id, NEW.direction = 'approve', NEW.direction = 'deny', NEW.matched)
     ON CONFLICT (day, building_id) DO UPDATE SET
       approvals = approvals + excluded.approvals,
       denials = denials + excluded.denials,
       matches = matches + excluded.matches;
   END`,
  // A denial replaced by an approval of the same building the same day (worker/swipes.ts):
  // its count moves from one column to the other.
  `CREATE TRIGGER IF NOT EXISTS swipes_recount AFTER UPDATE OF direction ON swipes
   WHEN OLD.direction = 'deny' AND NEW.direction = 'approve' BEGIN
     UPDATE daily_totals
     SET approvals = approvals + 1, denials = MAX(denials - 1, 0), matches = matches + NEW.matched
     WHERE day = NEW.day AND building_id = NEW.building_id;
   END`,
  `CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL) WITHOUT ROWID`,
  // Computed responses, so a busy leaderboard costs one row read instead of a recount.
  `CREATE TABLE IF NOT EXISTS cache (key TEXT PRIMARY KEY, body TEXT NOT NULL, expires INTEGER NOT NULL) WITHOUT ROWID`,
  // A signed-in player's saved game (worker/progress.ts). `state` is NULL after a reset; the
  // row stays so that `epoch` can tell the player's other devices about it.
  `CREATE TABLE IF NOT EXISTS progress (
     player_hash TEXT PRIMARY KEY,
     state       TEXT,
     epoch       INTEGER NOT NULL DEFAULT 0,
     updated     INTEGER NOT NULL
   )`,
  // A signed-in player's dating profile (worker/progress.ts): what they picked from lists, or
  // a note that they deleted it. Never a name. Its own table, so resetting progress leaves it
  // alone. `updated_at` is an ISO time; the newer edit wins.
  `CREATE TABLE IF NOT EXISTS profiles (
     player_hash TEXT PRIMARY KEY,
     record      TEXT NOT NULL,
     updated_at  TEXT NOT NULL
   ) WITHOUT ROWID`,
]

/** Creates missing tables once per database object (so once per running Worker). */
export function schemaKeeper() {
  const ready = new WeakSet<object>()
  return async function ensureSchema(db: D1): Promise<void> {
    if (ready.has(db)) return
    await db.batch(SCHEMA.map((sql) => db.prepare(sql)))
    ready.add(db)
  }
}
