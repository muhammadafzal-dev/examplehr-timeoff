import type { NextRequest } from 'next/server'
import { z } from 'zod'
import { resetStore, setBehavior } from '@/server/hcm-store'
import { handleStoreError, makeError } from '@/server/route-helpers'

export const dynamic = 'force-dynamic'

const BehaviorSchema = z.object({
  silentFailureRate: z.number().min(0).max(1).optional(),
  conflictRate: z.number().min(0).max(1).optional(),
  latencyMs: z.number().min(0).max(10000).optional(),
  silentlyWrongRate: z.number().min(0).max(1).optional(),
  rejectOnApproveRate: z.number().min(0).max(1).optional(),
})

const BodySchema = z.object({
  reset: z.boolean().optional().default(true),
  behavior: BehaviorSchema.optional(),
})

export async function POST(request: NextRequest): Promise<Response> {
  try {
    let body: unknown = {}
    try {
      body = await request.json()
    } catch {
      body = {}
    }
    const parsed = BodySchema.safeParse(body)
    if (!parsed.success) {
      return makeError('VALIDATION_ERROR', 'Invalid reset payload', 400)
    }
    if (parsed.data.reset) {
      resetStore({ behavior: parsed.data.behavior ?? {} })
    } else if (parsed.data.behavior) {
      setBehavior(parsed.data.behavior)
    }
    return Response.json({ ok: true }, { status: 200 })
  } catch (err) {
    return handleStoreError(err)
  }
}
