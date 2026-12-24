import { and, asc, eq, ilike, isNotNull, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { items } from "@/db/schema";
import type { FieldDef } from "@/lib/fields/field-def";
import { releaseUploads } from "./uploads";
import { isUuid } from "@/lib/uuid";
import type { ExternalRef } from "@/types";

/** `verified` is a column rather than a value, so its field's private mark has to be looked up. */
export function verifiedIsPrivate(fields: FieldDef[]): boolean {
  return fields.some((f) => f.id === "verified" && f.private);
}

/**
 * The single place the public-share stripping rule is enforced — used by
 * both the `/s/:token` page and the items API route when role === 'public',
 * so a leak in one path can't happen without the other catching it too.
 *
 * An allow-list: only values of fields that currently exist and aren't
 * private go out. A key no field describes (a removed field, or a stray key
 * from an import) is dropped, not passed through.
 *
 * The fixed columns that say who has an item, when it was lent, or where its
 * data came from are blanked too, and `verified` when its field is private.
 */
export function stripItemsForPublic<
  T extends {
    verified: boolean;
    borrower: unknown;
    lentOn: unknown;
    notes: unknown;
    externalRef: unknown;
    importBatchId: unknown;
    values: Record<string, unknown>;
  },
>(rows: T[], fields: FieldDef[]): T[] {
  const publicFieldIds = new Set(fields.filter((f) => !f.private).map((f) => f.id));
  const hideVerified = verifiedIsPrivate(fields);
  return rows.map((row) => ({
    ...row,
    verified: hideVerified ? false : row.verified,
    borrower: null,
    lentOn: null,
    notes: null,
    externalRef: null,
    importBatchId: null,
    values: Object.fromEntries(Object.entries(row.values).filter(([key]) => publicFieldIds.has(key))),
  }));
}

export type ItemPatch = Partial<{
  title: string;
  verified: boolean;
  borrower: string | null;
  lentOn: string | null;
  notes: string | null;
  values: Record<string, unknown | null>; // null value => delete that key
}>;

/**
 * Fields only the server writes, which is why they're separate from the
 * wire-facing ItemPatch the items PATCH route accepts: `externalRef` is
 * provenance a metadata lookup records, and `coverUrl` is minted by the photo
 * route or a lookup — a client-chosen one could name someone else's upload.
 */
export type InternalItemPatch = ItemPatch &
  Partial<{ coverUrl: string | null; externalRef: ExternalRef | null }>;

/**
 * Makes a search string match literally under (I)LIKE: `%` and `_` are
 * wildcards there, so a search for `_` would otherwise match every title.
 * Postgres's default escape character is the backslash.
 */
export function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

type ListItemsParams = {
  collectionId: string;
  q?: string;
  verifiedOnly?: boolean;
  lentOnly?: boolean;
  page?: number;
  pageSize?: number;
};

export async function listItems(params: ListItemsParams) {
  const pageSize = params.pageSize ?? 60;
  const page = params.page ?? 1;

  const conditions = [eq(items.collectionId, params.collectionId)];
  if (params.q) conditions.push(ilike(items.title, `%${escapeLike(params.q)}%`));
  if (params.verifiedOnly) conditions.push(eq(items.verified, true));
  if (params.lentOnly) conditions.push(isNotNull(items.borrower));

  const where = and(...conditions);
  // `id` breaks ties. Without it, rows with the same title can swap places between
  // two page queries, so OFFSET paging returns one twice and never returns another.
  const orderBy = [asc(items.sortTitle), asc(items.id)];

  const [rows, [{ count }]] = await Promise.all([
    db
      .select()
      .from(items)
      .where(where)
      .orderBy(...orderBy)
      .limit(pageSize)
      .offset((page - 1) * pageSize),
    db.select({ count: sql<number>`count(*)::int` }).from(items).where(where),
  ]);

  return { rows, total: count, page, pageSize };
}

/**
 * The whole row an item can be created with — the create dialog collects the
 * fixed columns and the generic `values` up front, so a new item lands complete
 * rather than as a bare title waiting to be opened and filled in.
 */
type NewItem = {
  collectionId: string;
  title: string;
  values?: Record<string, unknown>;
  coverUrl?: string | null;
  verified?: boolean;
  borrower?: string | null;
  notes?: string | null;
  externalRef?: ExternalRef | null;
};

export async function createItem(params: NewItem) {
  const [row] = await db
    .insert(items)
    .values({
      collectionId: params.collectionId,
      title: params.title,
      values: params.values ?? {},
      coverUrl: params.coverUrl ?? null,
      verified: params.verified ?? false,
      borrower: params.borrower ?? null,
      notes: params.notes ?? null,
      externalRef: params.externalRef ?? null,
    })
    .returning();
  return row;
}

export type PatchResult =
  | {
      ok: true;
      item: typeof items.$inferSelect;
      /**
       * The cover the row had before this write, read under the row lock — what
       * a caller that replaced the cover should release. A copy read before the
       * call can be stale if another write landed in between.
       */
      previousCoverUrl: string | null;
    }
  | { ok: false; reason: "not_found" }
  | { ok: false; reason: "conflict"; current: typeof items.$inferSelect };

/**
 * The item is looked up *within* `collectionId`, never by id alone: callers
 * authorize against a collection, so an item from any other collection must
 * read as not found rather than be written through it. Required, not optional,
 * so a new caller can't skip it.
 */
export async function patchItem(
  collectionId: string,
  itemId: string,
  patch: InternalItemPatch,
  ifMatchUpdatedAt?: string,
): Promise<PatchResult> {
  if (!isUuid(itemId)) return { ok: false, reason: "not_found" };
  const inCollection = and(eq(items.id, itemId), eq(items.collectionId, collectionId));

  return db.transaction(async (tx) => {
    const [current] = await tx
      .select()
      .from(items)
      .where(inCollection)
      .for("update");

    if (!current) return { ok: false, reason: "not_found" };

    if (ifMatchUpdatedAt && current.updatedAt.toISOString() !== ifMatchUpdatedAt) {
      return { ok: false, reason: "conflict", current };
    }

    const fixed: Record<string, unknown> = {};
    if (patch.title !== undefined) fixed.title = patch.title;
    if (patch.coverUrl !== undefined) fixed.coverUrl = patch.coverUrl;
    if (patch.verified !== undefined) fixed.verified = patch.verified;
    if (patch.borrower !== undefined) fixed.borrower = patch.borrower;
    if (patch.lentOn !== undefined) fixed.lentOn = patch.lentOn;
    if (patch.notes !== undefined) fixed.notes = patch.notes;
    if (patch.externalRef !== undefined) fixed.externalRef = patch.externalRef;

    let valuesExpr = items.values;
    if (patch.values) {
      const mergeObj = Object.fromEntries(
        Object.entries(patch.values).filter(([, v]) => v !== null),
      );
      const deleteKeys = Object.entries(patch.values)
        .filter(([, v]) => v === null)
        .map(([k]) => k);

      valuesExpr = sql`(${items.values} || ${JSON.stringify(mergeObj)}::jsonb) - ${sql.param(deleteKeys)}::text[]` as unknown as typeof items.values;
    }

    const [updated] = await tx
      .update(items)
      // The database's clock, matching the column's `defaultNow()` on insert —
      // see the note on `touchedNow` in collections.ts for why not `new Date()`.
      .set({ ...fixed, values: valuesExpr, updatedAt: sql`now()` })
      .where(inCollection)
      .returning();

    return { ok: true, item: updated, previousCoverUrl: current.coverUrl };
  });
}

/**
 * Takes the item's cover file with it. Cleanup lives here rather than in the
 * route so it can't be forgotten by the next caller — a deleted item's photo is
 * unreachable from the app the moment its row is gone, and `uploads/` is a
 * mounted volume nobody sweeps. `deleteUploads` ignores provider URLs, so only
 * files this app wrote are touched.
 *
 * Scoped to `collectionId` for the same reason as `patchItem`: an item outside
 * it is left alone, exactly as if it didn't exist.
 */
export async function deleteItem(collectionId: string, itemId: string) {
  if (!isUuid(itemId)) return;
  const removed = await db
    .delete(items)
    .where(and(eq(items.id, itemId), eq(items.collectionId, collectionId)))
    .returning({ coverUrl: items.coverUrl });

  await releaseUploads(removed.map((row) => row.coverUrl));
}

/**
 * Every item in a collection, in list order, with no page cap. For exports,
 * which have to be complete: a page of 10,000 silently dropped the rest of a
 * large collection, and the delete-account dialog tells people to export first.
 */
export async function listAllItems(collectionId: string) {
  return db
    .select()
    .from(items)
    .where(eq(items.collectionId, collectionId))
    .orderBy(asc(items.sortTitle), asc(items.id));
}

export async function getItem(itemId: string) {
  if (!isUuid(itemId)) return undefined;
  return db.query.items.findFirst({ where: { id: itemId } });
}

export type ItemNeighbors = { position: number; total: number; prevId: string | null; nextId: string | null };

/** Previous/next walk the collection's full title order, not the caller's current filter/search. */
export async function getItemNeighbors(collectionId: string, itemId: string): Promise<ItemNeighbors | null> {
  const result = await db.execute<{
    rn: number;
    total: number;
    prev_id: string | null;
    next_id: string | null;
  }>(sql`
    with ordered as (
      select id,
             row_number() over (order by sort_title, id) as rn,
             count(*) over () as total,
             lag(id) over (order by sort_title, id) as prev_id,
             lead(id) over (order by sort_title, id) as next_id
      from ${items}
      where collection_id = ${collectionId}
    )
    select rn, total, prev_id, next_id from ordered where id = ${itemId}
  `);

  const row = result.rows[0];
  if (!row) return null;

  return {
    position: Number(row.rn),
    total: Number(row.total),
    prevId: row.prev_id,
    nextId: row.next_id,
  };
}
