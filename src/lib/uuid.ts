const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Whether a value from outside is an id this app could have minted. The query
 * functions that look a row up by a client-supplied id ask this first, for two
 * reasons:
 *
 * - A Server Action's argument is typed `string` but is whatever the POST says,
 *   and `db.query` filters read an object as operators rather than as a value.
 *   An id has to be proven a string before it goes into one.
 * - Postgres raises an error for text that isn't a uuid. A mistyped URL should
 *   be "not found", not a 500.
 */
export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}
