-- 003 owner and forms (ADR 0014). Statements 1 and 3–6 are hand-written SQL that Prisma cannot
-- model; `prisma migrate diff` neither sees nor drops them. db-drift.test.ts checks they exist.

-- 1. R4: refuse the upgrade before any DDL when more than one admin exists.
DO $$
DECLARE
  admins bigint;
BEGIN
  SELECT count(*) INTO admins FROM "admin_user";
  IF admins > 1 THEN
    RAISE EXCEPTION 'SongNoi upgrade stopped: % admin accounts exist, but this version allows exactly one owner. Nothing was changed.', admins
      USING HINT = 'Delete every admin_user row except the owner, run `prisma migrate resolve --rolled-back 20261207100000_owner_and_forms`, then restart SongNoi.';
  END IF;
END
$$;

-- 2. Prisma DDL (generated with `prisma migrate diff --script`).
-- AlterTable
ALTER TABLE "admin_user" ADD COLUMN     "isOwner" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "workspace" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "workspace_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "form" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "draftSchema" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "form_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "form_version" (
    "id" TEXT NOT NULL,
    "formId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "schema" JSONB NOT NULL,
    "publishedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "form_version_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "workspace_ownerId_key" ON "workspace"("ownerId");

-- CreateIndex
CREATE UNIQUE INDEX "form_slug_key" ON "form"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "form_version_formId_version_key" ON "form_version"("formId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "admin_user_isOwner_key" ON "admin_user"("isOwner");

-- AddForeignKey
ALTER TABLE "workspace" ADD CONSTRAINT "workspace_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "admin_user"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "form" ADD CONSTRAINT "form_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspace"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "form_version" ADD CONSTRAINT "form_version_formId_fkey" FOREIGN KEY ("formId") REFERENCES "form"("id") ON DELETE CASCADE ON UPDATE RESTRICT;


-- 3. One owner: every admin row must be the owner; the unique index allows only one such row.
ALTER TABLE "admin_user" ADD CONSTRAINT "admin_user_is_owner_check" CHECK ("isOwner");

-- 4. R4 backfill: the existing admin, if any, gets its workspace.
INSERT INTO "workspace" ("id", "ownerId") SELECT gen_random_uuid()::text, "id" FROM "admin_user";

-- 5. The database creates the owner's workspace in the same statement as the admin row.
CREATE FUNCTION songnoi_create_owner_workspace() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO "workspace" ("id", "ownerId") VALUES (gen_random_uuid()::text, NEW."id");
  RETURN NULL;
END
$$;

CREATE TRIGGER "admin_user_create_owner_workspace"
AFTER INSERT ON "admin_user"
FOR EACH ROW EXECUTE FUNCTION songnoi_create_owner_workspace();

-- 6. Published versions are append-only: UPDATE always fails; DELETE only via the form's cascade.
CREATE FUNCTION songnoi_guard_form_version() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION 'form_version % is published and cannot be changed', OLD."id"
      USING ERRCODE = 'restrict_violation';
  END IF;
  IF EXISTS (SELECT 1 FROM "form" WHERE "id" = OLD."formId") THEN
    RAISE EXCEPTION 'form_version % can only be deleted together with its form', OLD."id"
      USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN OLD;
END
$$;

CREATE TRIGGER "form_version_guard"
BEFORE UPDATE OR DELETE ON "form_version"
FOR EACH ROW EXECUTE FUNCTION songnoi_guard_form_version();
