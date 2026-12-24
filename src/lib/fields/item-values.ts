import type { FieldDef } from "./field-def";
import type { ItemPatch } from "@/db/queries/items";

// The first field (order 0) is always the item's title — promoted to the
// fixed `items.title` column rather than stored in `values`, regardless of
// what it's labeled ("Title" for most templates, "Name" for a few).
export function isTitleField(index: number): boolean {
  return index === 0;
}

// A couple of other common fields are also promoted to fixed columns (for
// the partial "lent out" index and the public-share stripping rule), rather
// than living in the generic `values` jsonb — matches ARCHITECTURE.md's
// items table design and its APEX migration mapping.
const FIXED_FIELD_TO_COLUMN: Record<string, "verified" | "borrower" | "notes"> = {
  verified: "verified",
  borrower: "borrower",
  comments: "notes",
};

// verified/borrower get their own dedicated controls and notes its own
// textarea (see ItemDetail) — this tells the generic details grid to skip
// them rather than show the same value twice.
export function isFixedColumnField(fieldId: string): boolean {
  return fixedColumnFor(fieldId) !== undefined;
}

/**
 * The column a field is promoted to, if it is. Own keys only: field ids are
 * slugs of whatever someone called the field, and a plain object also answers
 * to `constructor`, which is a perfectly good name for a field about F1 cars.
 */
export function fixedColumnFor(fieldId: string): "verified" | "borrower" | "notes" | undefined {
  return Object.hasOwn(FIXED_FIELD_TO_COLUMN, fieldId) ? FIXED_FIELD_TO_COLUMN[fieldId] : undefined;
}

export type ItemLike = {
  title: string;
  verified: boolean;
  borrower: string | null;
  notes: string | null;
  values: Record<string, unknown>;
};

export function getFieldValue(item: ItemLike, field: FieldDef, index: number): unknown {
  if (isTitleField(index)) return item.title;
  const column = fixedColumnFor(field.id);
  if (column) return item[column];
  return Object.hasOwn(item.values, field.id) ? item.values[field.id] : undefined;
}

export function buildPatchForField(field: FieldDef, index: number, value: unknown): ItemPatch {
  if (isTitleField(index)) return { title: String(value ?? "") };
  const column = fixedColumnFor(field.id);
  if (column === "verified") return { verified: Boolean(value) };
  if (column === "borrower") return { borrower: value ? String(value) : null };
  if (column === "notes") return { notes: value ? String(value) : null };
  // A cleared value deletes the key (null in a values patch) rather than
  // storing "" or [] — a blank select would otherwise show up as its own
  // unlabelled bar in the stats breakdown and count as a distinct value.
  const cleared = value === undefined || value === "" || (Array.isArray(value) && value.length === 0);
  return { values: { [field.id]: cleared ? null : value } };
}

/** Two edits to one item as a single patch, the later one winning where they overlap. */
export function mergeItemPatches(earlier: ItemPatch, later: ItemPatch): ItemPatch {
  const merged = { ...earlier, ...later };
  if (earlier.values && later.values) merged.values = { ...earlier.values, ...later.values };
  return merged;
}

/** Whether a patch would leave the item with no title, which the API refuses. */
export function blanksTitle(patch: ItemPatch): boolean {
  return patch.title !== undefined && patch.title.trim() === "";
}

/** Comma-separated text to a tag list — split the way a CSV import splits it — or null when nothing is left. */
export function parseTags(text: string): string[] | null {
  const tags = text
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean);
  return tags.length > 0 ? tags : null;
}
