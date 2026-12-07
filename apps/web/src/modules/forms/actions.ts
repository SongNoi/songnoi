"use server"

import { getLocale, getTranslations } from "next-intl/server"
import { z } from "zod"
import { useCases } from "@/composition"
import { defineAction } from "@/shared/action/define-action"

// Admin-only form changes (R17). They return data and never redirect(); the client navigates.
// There is no action that edits or removes a single version (R15).

export const createForm = defineAction({
  auth: "admin",
  input: z.object({ title: z.string() }),
  handler: async ({ title }, ctx) =>
    useCases.forms.create({ ownerId: ctx.session.user.id, title, language: await getLocale() }),
})

export const renameForm = defineAction({
  auth: "admin",
  input: z.object({ formId: z.string().min(1), title: z.string() }),
  handler: ({ formId, title }, ctx) =>
    useCases.forms.rename({ ownerId: ctx.session.user.id, formId, title }),
})

export const deleteForm = defineAction({
  auth: "admin",
  input: z.object({ formId: z.string().min(1), typedName: z.string().optional() }),
  handler: async ({ formId, typedName }, ctx) => {
    const placeholder = (await getTranslations("admin.forms"))("placeholderTitle")
    return useCases.forms.delete({ ownerId: ctx.session.user.id, formId, typedName, placeholder })
  },
})

export const publishForm = defineAction({
  auth: "admin",
  input: z.object({ formId: z.string().min(1) }),
  handler: ({ formId }, ctx) => useCases.forms.publish({ ownerId: ctx.session.user.id, formId }),
})
