-- launchkit Phase 2 (PHASE-2-PLAN 2.1, 2.2): five tables, closed-set CHECKs, the append-only trigger, and the RLS
-- policies for the five tables (the output of scripts/rls-policies.ts policySql for them, D-045). Written by hand to
-- match prisma/schema/launchkit.prisma (no schema engine in the cloud session, D-011). The billing tables the template
-- migrations created are left alone (PHASE-2-PLAN decision 4, default (a)).

-- CreateTable
CREATE TABLE "Launch" (
    "id" UUID NOT NULL,
    "orgId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "templateKey" TEXT NOT NULL,
    "templateVersion" INTEGER NOT NULL,
    "rulesVersion" INTEGER NOT NULL,
    "policyVersion" INTEGER NOT NULL,
    "planStart" DATE NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Launch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LaunchEvent" (
    "id" UUID NOT NULL,
    "orgId" UUID NOT NULL,
    "launchId" UUID NOT NULL,
    "seq" INTEGER NOT NULL,
    "on" DATE NOT NULL,
    "at" TIMESTAMPTZ(6) NOT NULL,
    "actorUserId" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "code" TEXT NOT NULL,
    "details" JSONB NOT NULL,

    CONSTRAINT "LaunchEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LaunchTemplateVersion" (
    "id" UUID NOT NULL,
    "orgId" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "document" JSONB NOT NULL,
    "sha256" TEXT NOT NULL,
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LaunchTemplateVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LaunchConfigVersion" (
    "id" UUID NOT NULL,
    "orgId" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "document" JSONB NOT NULL,
    "sha256" TEXT NOT NULL,
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LaunchConfigVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LaunchPerson" (
    "id" UUID NOT NULL,
    "orgId" UUID NOT NULL,
    "launchId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "role" TEXT NOT NULL,

    CONSTRAINT "LaunchPerson_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Launch_orgId_idx" ON "Launch"("orgId");

-- CreateIndex
CREATE INDEX "LaunchEvent_orgId_idx" ON "LaunchEvent"("orgId");

-- CreateIndex
CREATE UNIQUE INDEX "LaunchEvent_launchId_seq_key" ON "LaunchEvent"("launchId", "seq");

-- CreateIndex
CREATE UNIQUE INDEX "LaunchTemplateVersion_orgId_key_version_key" ON "LaunchTemplateVersion"("orgId", "key", "version");

-- CreateIndex
CREATE UNIQUE INDEX "LaunchConfigVersion_orgId_kind_version_key" ON "LaunchConfigVersion"("orgId", "kind", "version");

-- CreateIndex
CREATE INDEX "LaunchPerson_orgId_idx" ON "LaunchPerson"("orgId");

-- CreateIndex
CREATE UNIQUE INDEX "LaunchPerson_launchId_userId_role_key" ON "LaunchPerson"("launchId", "userId", "role");

-- AddForeignKey
ALTER TABLE "Launch" ADD CONSTRAINT "Launch_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Org"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Launch" ADD CONSTRAINT "Launch_orgId_templateKey_templateVersion_fkey" FOREIGN KEY ("orgId", "templateKey", "templateVersion") REFERENCES "LaunchTemplateVersion"("orgId", "key", "version") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LaunchEvent" ADD CONSTRAINT "LaunchEvent_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Org"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LaunchEvent" ADD CONSTRAINT "LaunchEvent_launchId_fkey" FOREIGN KEY ("launchId") REFERENCES "Launch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LaunchTemplateVersion" ADD CONSTRAINT "LaunchTemplateVersion_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Org"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LaunchConfigVersion" ADD CONSTRAINT "LaunchConfigVersion_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Org"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LaunchPerson" ADD CONSTRAINT "LaunchPerson_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Org"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LaunchPerson" ADD CONSTRAINT "LaunchPerson_launchId_fkey" FOREIGN KEY ("launchId") REFERENCES "Launch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Closed sets (CLAUDE.md non-negotiable 5): the engines' types, held by the database too.
ALTER TABLE "Launch" ADD CONSTRAINT "Launch_kind_check" CHECK ("kind" IN ('product', 'campaign', 'rebrand'));
ALTER TABLE "LaunchEvent" ADD CONSTRAINT "LaunchEvent_code_check" CHECK ("code" IN ('INVALID_PAYLOAD', 'OUT_OF_ORDER', 'INVALID_TRANSITION', 'NOT_PERMITTED', 'PRECONDITION_FAILED', 'OK'));
ALTER TABLE "LaunchEvent" ADD CONSTRAINT "LaunchEvent_seq_check" CHECK ("seq" >= 1);
ALTER TABLE "LaunchConfigVersion" ADD CONSTRAINT "LaunchConfigVersion_kind_check" CHECK ("kind" IN ('readiness_rules', 'decision_policy', 'assist', 'edge'));
ALTER TABLE "LaunchConfigVersion" ADD CONSTRAINT "LaunchConfigVersion_version_check" CHECK ("version" >= 1);
ALTER TABLE "LaunchTemplateVersion" ADD CONSTRAINT "LaunchTemplateVersion_version_check" CHECK ("version" >= 1);
ALTER TABLE "LaunchPerson" ADD CONSTRAINT "LaunchPerson_role_check" CHECK ("role" IN ('lead', 'sponsor', 'approver'));

-- The event log and the uploaded documents are append-only (CLAUDE.md non-negotiable 4, PRD 12). UPDATE is always
-- refused. DELETE is let through only once the org row is gone: the cascade of a deleted org
-- (src/core/tenancy/delete.ts). TRUNCATE is left alone (row triggers do not fire on it), as for AuditEvent, so tests
-- can still empty the tables.
CREATE FUNCTION launch_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' AND NOT EXISTS (SELECT 1 FROM "Org" WHERE id = OLD."orgId") THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION '% is append-only', TG_TABLE_NAME;
END;
$$;

CREATE TRIGGER "LaunchEvent_append_only"
  BEFORE UPDATE OR DELETE ON "LaunchEvent"
  FOR EACH ROW EXECUTE FUNCTION launch_append_only();

CREATE TRIGGER "LaunchTemplateVersion_append_only"
  BEFORE UPDATE OR DELETE ON "LaunchTemplateVersion"
  FOR EACH ROW EXECUTE FUNCTION launch_append_only();

CREATE TRIGGER "LaunchConfigVersion_append_only"
  BEFORE UPDATE OR DELETE ON "LaunchConfigVersion"
  FOR EACH ROW EXECUTE FUNCTION launch_append_only();

-- A launch's pinned versions and its named people are facts fixed at create (D-043, D-055): no UPDATE; DELETE only
-- through the deleted org's cascade.
CREATE TRIGGER "Launch_append_only"
  BEFORE UPDATE OR DELETE ON "Launch"
  FOR EACH ROW EXECUTE FUNCTION launch_append_only();

CREATE TRIGGER "LaunchPerson_append_only"
  BEFORE UPDATE OR DELETE ON "LaunchPerson"
  FOR EACH ROW EXECUTE FUNCTION launch_append_only();

-- RLS (npm run rls:policies, addendum §2)
-- Launch
ALTER TABLE "Launch" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Launch" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS org_isolation ON "Launch";
DROP POLICY IF EXISTS org_insert ON "Launch";
DROP POLICY IF EXISTS org_select ON "Launch";
DROP POLICY IF EXISTS org_update ON "Launch";
DROP POLICY IF EXISTS org_delete ON "Launch";
CREATE POLICY org_isolation ON "Launch" FOR ALL USING ("orgId" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("orgId" = nullif(current_setting('app.org_id', true), '')::uuid);

-- LaunchEvent
ALTER TABLE "LaunchEvent" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "LaunchEvent" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS org_isolation ON "LaunchEvent";
DROP POLICY IF EXISTS org_insert ON "LaunchEvent";
DROP POLICY IF EXISTS org_select ON "LaunchEvent";
DROP POLICY IF EXISTS org_update ON "LaunchEvent";
DROP POLICY IF EXISTS org_delete ON "LaunchEvent";
CREATE POLICY org_isolation ON "LaunchEvent" FOR ALL USING ("orgId" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("orgId" = nullif(current_setting('app.org_id', true), '')::uuid);

-- LaunchTemplateVersion
ALTER TABLE "LaunchTemplateVersion" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "LaunchTemplateVersion" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS org_isolation ON "LaunchTemplateVersion";
DROP POLICY IF EXISTS org_insert ON "LaunchTemplateVersion";
DROP POLICY IF EXISTS org_select ON "LaunchTemplateVersion";
DROP POLICY IF EXISTS org_update ON "LaunchTemplateVersion";
DROP POLICY IF EXISTS org_delete ON "LaunchTemplateVersion";
CREATE POLICY org_isolation ON "LaunchTemplateVersion" FOR ALL USING ("orgId" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("orgId" = nullif(current_setting('app.org_id', true), '')::uuid);

-- LaunchConfigVersion
ALTER TABLE "LaunchConfigVersion" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "LaunchConfigVersion" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS org_isolation ON "LaunchConfigVersion";
DROP POLICY IF EXISTS org_insert ON "LaunchConfigVersion";
DROP POLICY IF EXISTS org_select ON "LaunchConfigVersion";
DROP POLICY IF EXISTS org_update ON "LaunchConfigVersion";
DROP POLICY IF EXISTS org_delete ON "LaunchConfigVersion";
CREATE POLICY org_isolation ON "LaunchConfigVersion" FOR ALL USING ("orgId" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("orgId" = nullif(current_setting('app.org_id', true), '')::uuid);

-- LaunchPerson
ALTER TABLE "LaunchPerson" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "LaunchPerson" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS org_isolation ON "LaunchPerson";
DROP POLICY IF EXISTS org_insert ON "LaunchPerson";
DROP POLICY IF EXISTS org_select ON "LaunchPerson";
DROP POLICY IF EXISTS org_update ON "LaunchPerson";
DROP POLICY IF EXISTS org_delete ON "LaunchPerson";
CREATE POLICY org_isolation ON "LaunchPerson" FOR ALL USING ("orgId" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("orgId" = nullif(current_setting('app.org_id', true), '')::uuid);
