"use server"

import { z } from "zod"
import { useCases } from "@/composition"
import { defineAction } from "@/shared/action/define-action"

/** Ends the admin session (R5). No domain rule to hold, so no domain/application files. */
export const signOut = defineAction({
  auth: "admin",
  input: z.undefined(),
  handler: () => useCases.owner.signOut(),
})
