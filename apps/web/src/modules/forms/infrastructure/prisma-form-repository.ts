import "server-only"
import { Prisma } from "@/shared/infrastructure/generated/prisma/client"
import type { Db } from "@/shared/infrastructure/db"
import type { FormRepository } from "../application/forms"

/** The forms port on Prisma; every query is scoped to the owner's workspace (R17). */
export function prismaFormRepository(db: Db): FormRepository {
  const owned = (ownerId: string, formId: string) => ({ id: formId, workspace: { ownerId } })
  // The schema is JSON produced by our own code; the port keeps it `unknown` (R8).
  const json = (value: unknown) => value as Prisma.InputJsonValue

  return {
    async workspaceIdOf(ownerId) {
      return (await db.workspace.findUniqueOrThrow({ where: { ownerId }, select: { id: true } })).id
    },
    async insert({ workspaceId, slug, draftSchema }) {
      try {
        return await db.form.create({
          data: { workspaceId, slug, draftSchema: json(draftSchema) },
          select: { id: true },
        })
      } catch (error) {
        // The generated `id` is a cuid, so the slug is the only unique value that can collide.
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
          return "slug_taken"
        }
        throw error
      }
    },
    find(ownerId, formId) {
      return db.form.findFirst({
        where: owned(ownerId, formId),
        select: {
          id: true,
          draftSchema: true,
          versions: {
            select: { version: true, schema: true, publishedAt: true },
            orderBy: { version: "asc" },
          },
        },
      })
    },
    async saveDraft(ownerId, formId, draftSchema) {
      const { count } = await db.form.updateMany({
        where: owned(ownerId, formId),
        data: { draftSchema: json(draftSchema), updatedAt: new Date() },
      })
      return count === 1
    },
    async remove(ownerId, formId, onlyUnpublished = false) {
      const where = owned(ownerId, formId)
      const { count } = await db.form.deleteMany({
        where: onlyUnpublished ? { ...where, versions: { none: {} } } : where,
      })
      if (count === 1) return true
      return onlyUnpublished && (await db.form.count({ where })) === 1 ? "published" : false
    },
    async addVersion(formId, version, schema, at) {
      try {
        await db.$transaction([
          db.formVersion.create({
            data: { formId, version, schema: json(schema), publishedAt: at },
          }),
          db.form.update({ where: { id: formId }, data: { updatedAt: at } }),
        ])
        return "ok"
      } catch (error) {
        // `(formId, version)` is the only unique value this write supplies (R13).
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
          return "conflict"
        }
        throw error
      }
    },
  }
}
