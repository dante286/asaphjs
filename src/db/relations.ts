import { defineRelations } from "drizzle-orm";
import * as schema from "./schema";

/**
 * What `db.query` and Better Auth's adapter know the tables by. No relations are
 * declared because nothing reads one: every query that crosses tables is a
 * written-out join. Declare them here, in the second argument, when something
 * needs `with:`.
 *
 * A `db.query` filter reads an object as operators (`{ like: … }`, `{ ne: … }`),
 * so a value from a client has to be known to be a string before it goes in one.
 * Its type isn't enough: a Server Action's arguments are whatever the POST says.
 * Check it first (`isUuid`, a zod schema), or compare with `eq()` in a select.
 */
export const relations = defineRelations(schema);
