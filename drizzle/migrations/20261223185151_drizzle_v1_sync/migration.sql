DROP INDEX "templates_system_key_idx";--> statement-breakpoint
CREATE UNIQUE INDEX "templates_system_key_idx" ON "templates" ("key") WHERE "owner_id" is null;--> statement-breakpoint
DROP INDEX "items_borrowed_idx";--> statement-breakpoint
CREATE INDEX "items_borrowed_idx" ON "items" ("collection_id") WHERE "borrower" is not null;--> statement-breakpoint
ALTER TABLE "collections" DROP CONSTRAINT "collections_default_view_check", ADD CONSTRAINT "collections_default_view_check" CHECK ("default_view" in ('covers','table'));--> statement-breakpoint
ALTER TABLE "collection_members" DROP CONSTRAINT "collection_members_role_check", ADD CONSTRAINT "collection_members_role_check" CHECK ("role" in ('viewer','editor'));--> statement-breakpoint
ALTER TABLE "import_batches" DROP CONSTRAINT "import_batches_status_check", ADD CONSTRAINT "import_batches_status_check" CHECK ("status" in ('staged','committed','rolled_back'));