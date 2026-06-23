import { z } from 'zod'

export type EmployeeId = string & { readonly __brand: 'EmployeeId' }
export type LocationId = string & { readonly __brand: 'LocationId' }
export type RequestId = string & { readonly __brand: 'RequestId' }

export function employeeId(value: string): EmployeeId {
  return value as EmployeeId
}
export function locationId(value: string): LocationId {
  return value as LocationId
}
export function requestId(value: string): RequestId {
  return value as RequestId
}

export const BalanceSchema = z.object({
  employeeId: z.string().transform((v) => v as EmployeeId),
  locationId: z.string().transform((v) => v as LocationId),
  locationName: z.string(),
  policyName: z.string(),
  availableDays: z.number(),
  pendingDays: z.number(),
  asOf: z.string(),
  version: z.number().int().nonnegative(),
})
export type Balance = z.infer<typeof BalanceSchema>

export const BalancesEnvelopeSchema = z.object({
  content: z.array(BalanceSchema),
  serverTime: z.string(),
})
export type BalancesEnvelope = z.infer<typeof BalancesEnvelopeSchema>

export const RequestStatusSchema = z.enum([
  'pending',
  'approved',
  'denied',
  'cancelled',
])
export type RequestStatus = z.infer<typeof RequestStatusSchema>

export const TimeOffRequestSchema = z.object({
  id: z.string().transform((v) => v as RequestId),
  employeeId: z.string().transform((v) => v as EmployeeId),
  locationId: z.string().transform((v) => v as LocationId),
  startDate: z.string(),
  endDate: z.string(),
  days: z.number().positive(),
  reason: z.string().max(280).optional().default(''),
  status: RequestStatusSchema,
  createdAt: z.string(),
  decidedAt: z.string().nullable().optional().default(null),
  decidedBy: z.string().nullable().optional().default(null),
  balanceVersionAtRequest: z.number().int().nonnegative(),
})
export type TimeOffRequest = z.infer<typeof TimeOffRequestSchema>

export const CreateRequestInputSchema = z.object({
  employeeId: z.string().min(1),
  locationId: z.string().min(1),
  startDate: z.string().min(1),
  endDate: z.string().min(1),
  days: z.number().positive().max(365),
  reason: z.string().max(280).optional().default(''),
  expectedVersion: z.number().int().nonnegative(),
})
export type CreateRequestInput = z.infer<typeof CreateRequestInputSchema>

export const DecideRequestInputSchema = z.object({
  managerId: z.string().min(1),
  decision: z.enum(['approved', 'denied']),
  expectedVersion: z.number().int().nonnegative(),
})
export type DecideRequestInput = z.infer<typeof DecideRequestInputSchema>

export type HcmErrorCode =
  | 'INSUFFICIENT_BALANCE'
  | 'INVALID_DIMENSION'
  | 'VERSION_CONFLICT'
  | 'NOT_FOUND'
  | 'INTERNAL_ERROR'
  | 'VALIDATION_ERROR'

export const HcmErrorSchema = z.object({
  code: z.string(),
  message: z.string(),
  requestId: z.string(),
  timestamp: z.string(),
  details: z.record(z.string(), z.string()).optional(),
})
export type HcmError = z.infer<typeof HcmErrorSchema>
