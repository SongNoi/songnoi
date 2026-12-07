import { z } from "zod"

/** Owner sign-up body (R1). Shared by the auth hook and the client form, so it stays pure. */
export const ownerSignUpInput = z.object({
  name: z.string().trim().min(1),
  email: z.email(),
  password: z.string().min(8).max(128),
})
