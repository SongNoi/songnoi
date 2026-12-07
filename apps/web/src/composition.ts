import "server-only"
import { signOutAdmin } from "@/modules/auth/admin/guard"
import { createForm, deleteForm, publishForm, renameForm } from "@/modules/forms/application/forms"
import { prismaFormRepository } from "@/modules/forms/infrastructure/prisma-form-repository"
import { getDb } from "@/shared/infrastructure/db"

/**
 * Composition root (ADR 0005): the one place that wires application use cases to their
 * infrastructure adapters. Plain functions only — no DI container.
 */

// Built per call, so `next build` never needs a database.
const formDeps = () => ({ forms: prismaFormRepository(getDb()) })

export const useCases = {
  owner: { signOut: () => signOutAdmin() },
  forms: {
    create: (input: Parameters<typeof createForm>[0]) => createForm(input, formDeps()),
    rename: (input: Parameters<typeof renameForm>[0]) => renameForm(input, formDeps()),
    delete: (input: Parameters<typeof deleteForm>[0]) => deleteForm(input, formDeps()),
    publish: (input: Parameters<typeof publishForm>[0]) => publishForm(input, formDeps()),
  },
} as const
