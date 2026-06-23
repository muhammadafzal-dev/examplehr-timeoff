import type { NextRequest } from 'next/server'
import { CreateRequestInputSchema } from '@/domain/types'
import type { EmployeeId, LocationId } from '@/domain/types'
import { createRequest, listRequests } from '@/server/hcm-store'
import { handleStoreError, makeError, withChaos } from '@/server/route-helpers'

export const dynamic = 'force-dynamic'

export async function GET(): Promise<Response> {
  try {
    const outcome = await withChaos(() => listRequests())
    if ('silentFailure' in outcome) {
      return new Response(null, { status: 204 })
    }
    return Response.json({
      content: outcome.result,
      serverTime: new Date().toISOString(),
    })
  } catch (err) {
    return handleStoreError(err)
  }
}

export async function POST(request: NextRequest): Promise<Response> {
  try {
    const raw: unknown = await request.json()
    const parsed = CreateRequestInputSchema.safeParse(raw)
    if (!parsed.success) {
      const details: Record<string, string> = {}
      for (const issue of parsed.error.issues) {
        details[issue.path.join('.')] = issue.message
      }
      return makeError('VALIDATION_ERROR', 'Invalid request', 400, details)
    }
    const outcome = await withChaos(() =>
      createRequest({
        employeeId: parsed.data.employeeId as EmployeeId,
        locationId: parsed.data.locationId as LocationId,
        startDate: parsed.data.startDate,
        endDate: parsed.data.endDate,
        days: parsed.data.days,
        reason: parsed.data.reason ?? '',
        expectedVersion: parsed.data.expectedVersion,
      }),
    )
    if ('silentFailure' in outcome) {
      return new Response(null, { status: 204 })
    }
    return Response.json(
      { request: outcome.result, silentlyWrong: outcome.silentlyWrong },
      {
        status: 201,
        headers: { Location: `/api/v1/hcm/requests/${outcome.result.id}` },
      },
    )
  } catch (err) {
    return handleStoreError(err)
  }
}
