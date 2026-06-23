import type { NextRequest } from 'next/server'
import { z } from 'zod'
import { applyAnniversaryBonus } from '@/server/hcm-store'
import type { EmployeeId, LocationId } from '@/domain/types'
import { handleStoreError, makeError } from '@/server/route-helpers'

export const dynamic = 'force-dynamic'

const BodySchema = z.object({
  employeeId: z.string().min(1),
  locationId: z.string().min(1),
  bonusDays: z.number().positive().max(60),
})

export async function POST(request: NextRequest): Promise<Response> {
  try {
    const raw: unknown = await request.json()
    const parsed = BodySchema.safeParse(raw)
    if (!parsed.success) {
      return makeError('VALIDATION_ERROR', 'Invalid bonus payload', 400)
    }
    const balance = applyAnniversaryBonus({
      employeeId: parsed.data.employeeId as EmployeeId,
      locationId: parsed.data.locationId as LocationId,
      bonusDays: parsed.data.bonusDays,
    })
    return Response.json({ balance }, { status: 200 })
  } catch (err) {
    return handleStoreError(err)
  }
}
