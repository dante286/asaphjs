import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth/session";
import { getCollectionForUser, getCollectionOwnerName } from "@/db/queries/collections";
import { hasAcceptedMembers, resolveRole } from "@/db/queries/members";
import { getCollectionStats, getBreakdown, pickBreakdownField } from "@/db/queries/stats";
import { listItems } from "@/db/queries/items";
import { getViewPreferences } from "@/db/queries/view-preferences";
import { CollectionHeader } from "@/components/collection/CollectionHeader";
import { StatTiles } from "@/components/collection/StatTiles";
import { BreakdownPanel } from "@/components/collection/BreakdownPanel";
import { ItemsExplorer } from "@/components/collection/ItemsExplorer";
import { resolveLookupConfig } from "@/lib/metadata/lookup-config";
import { trackedFeatures } from "@/lib/collection-features";

export default async function CollectionDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const session = await requireSession();
  const collection = await getCollectionForUser(session.user.id, slug);
  if (!collection) notFound();

  const role = await resolveRole(collection.id, session.user.id);
  if (!role) notFound();

  const [stats, initialItems, initialViewPrefs, hasMembers, sharedBy] = await Promise.all([
    getCollectionStats(collection.id, collection.fields),
    listItems({ collectionId: collection.id }),
    getViewPreferences(session.user.id, collection.id),
    hasAcceptedMembers(collection.id),
    role === "owner" ? null : getCollectionOwnerName(collection.id),
  ]);

  const tracked = trackedFeatures(collection.features);
  const breakdownField = pickBreakdownField(collection.fields);
  const breakdown = breakdownField ? await getBreakdown(collection.id, breakdownField) : [];

  const initialItemsSerialized = {
    ...initialItems,
    rows: initialItems.rows.map((r) => ({
      ...r,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
      lentOn: r.lentOn ? String(r.lentOn) : null,
    })),
  };

  return (
    <div style={{ maxWidth: 1400, margin: "0 auto", padding: "clamp(18px,3vw,36px) clamp(14px,3vw,32px) 80px" }}>
      <CollectionHeader collection={collection} role={role} hasMembers={hasMembers} sharedBy={sharedBy} />
      <StatTiles stats={stats} tracked={tracked} />
      {breakdownField && (
        <BreakdownPanel title={`Items per ${breakdownField.label.toLowerCase()}`} rows={breakdown} />
      )}
      <ItemsExplorer
        collectionId={collection.id}
        collectionSlug={collection.slug}
        fields={collection.fields}
        canEdit={role === "owner" || role === "editor"}
        defaultView={(collection.defaultView as "covers" | "table") ?? "covers"}
        tracked={tracked}
        initialData={initialItemsSerialized}
        initialViewPrefs={initialViewPrefs}
        // Resolved server-side: whether a provider is usable depends on env vars
        // the client can't see.
        lookup={resolveLookupConfig(collection)}
      />
    </div>
  );
}
