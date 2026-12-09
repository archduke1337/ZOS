import { z } from "zod"
import { emailSchema } from "./auth"
import { positiveMoneySchema } from "./fields"
import { refId } from "./id"

/** Staff payload for creating a contract draft from a contract template. */
export const contractDraftSchema = z.object({
  templateId: refId("Template is required"),
  clientId: refId("Client is required"),
  title: z.string().trim().max(200).optional(),
  amount: positiveMoneySchema.optional(),
  variables: z.record(z.string(), z.string().max(2000)).default({}),
})

export type ContractDraftInput = z.infer<typeof contractDraftSchema>

/** Signatory details the portal client submits when accepting a contract. */
export const contractSignerSchema = z.object({
  signerName: z.string().trim().min(1, "Signer name is required").max(200),
  signerDesignation: z.string().trim().max(200).optional(),
  signerCompany: z.string().trim().max(200).optional(),
  signerEmail: emailSchema,
  signerPhone: z.string().trim().max(20).optional(),
  signatureText: z.string().trim().min(1, "Typed signature is required").max(200),
})

export type ContractSignerInput = z.infer<typeof contractSignerSchema>
