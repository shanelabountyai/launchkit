-- launchkit Phase 2 review (D-056): an event and a named person must belong to their launch's org, held by the database.
-- A foreign-key check skips RLS, so with "launchId" -> "Launch"("id") alone a row with orgId A could point at org B's
-- launch; the append-only trigger would then refuse the cascade and block deleting org B. Same shape as the template
-- version key on "Launch" (orgId, templateKey, templateVersion). A second migration, because 20261215051000 may
-- already be applied somewhere (never edit an applied one). Written by hand in Prisma's shape (D-045, D-052).
--
-- Safe on an empty database and on one holding rows written by the store, which always takes the launch's org. It
-- fails, and changes nothing, if a mismatched row already exists. Locks: SHARE on "Launch" while the unique index is
-- built, SHARE ROW EXCLUSIVE on "LaunchEvent", "LaunchPerson" and "Launch" while each key is added and checked; writes
-- to those tables wait for that time. Nothing is dropped except the two single-column keys being replaced.

-- DropForeignKey
ALTER TABLE "LaunchEvent" DROP CONSTRAINT "LaunchEvent_launchId_fkey";

-- DropForeignKey
ALTER TABLE "LaunchPerson" DROP CONSTRAINT "LaunchPerson_launchId_fkey";

-- CreateIndex
CREATE UNIQUE INDEX "Launch_id_orgId_key" ON "Launch"("id", "orgId");

-- AddForeignKey
ALTER TABLE "LaunchEvent" ADD CONSTRAINT "LaunchEvent_launchId_orgId_fkey" FOREIGN KEY ("launchId", "orgId") REFERENCES "Launch"("id", "orgId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LaunchPerson" ADD CONSTRAINT "LaunchPerson_launchId_orgId_fkey" FOREIGN KEY ("launchId", "orgId") REFERENCES "Launch"("id", "orgId") ON DELETE CASCADE ON UPDATE CASCADE;
