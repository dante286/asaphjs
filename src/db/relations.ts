import { defineRelations } from "drizzle-orm";
import * as schema from "./schema";

/**
 * What `db.query` and Better Auth's adapter know the tables by. No relations are
 * declared because nothing reads one: every query that crosses tables is a
 * written-out join. Declare them here, in the second argument, when something
 * needs `with:`.
 */
export const relations = defineRelations(schema);
