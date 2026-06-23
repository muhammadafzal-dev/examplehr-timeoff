import type { NextRequest } from 'next/server'
import { z } from 'zod'
import { handleStoreError, makeError, withChaos } from '@/server/route-helpers'
import { readBalance } from '@/server/hcm-store'
import type { EmployeeId, LocationId } from '@/domain/types'

export const dynamic = 'force-dynamic'

const QuerySchema = z.object({
  employeeId: z.string().min(1),
  locationId: z.string().min(1),
})

export async function GET(request: NextRequest): Promise<Response> {
  try {
    const parsed = QuerySchema.safeParse({
      employeeId: request.nextUrl.searchParams.get('employeeId') ?? '',
      locationId: request.nextUrl.searchParams.get('locationId') ?? '',
    })
    if (!parsed.success) {
      return makeError('VALIDATION_ERROR', 'employeeId and locationId required', 400)
    }
    const outcome = await withChaos(() =>
      readBalance(
        parsed.data.employeeId as EmployeeId,
        parsed.data.locationId as LocationId,
      ),
    )
    if ('silentFailure' in outcome) {
      return new Response(null, { status: 204 })
    }
    if (!outcome.result) {
      return makeError(
        'NOT_FOUND',
        `No balance for employeeId=${parsed.data.employeeId} locationId=${parsed.data.locationId}`,
        404,
      )
    }
    return Response.json({
      balance: outcome.result,
      serverTime: new Date().toISOString(),
      silentlyWrong: outcome.silentlyWrong,
    })
  } catch (err) {
    return handleStoreError(err)
  }
}
