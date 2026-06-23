import type { NextRequest } from 'next/server'
import { DecideRequestInputSchema } from '@/domain/types'
import type { RequestId } from '@/domain/types'
import { decideRequest } from '@/server/hcm-store'
import { handleStoreError, makeError, withChaos } from '@/server/route-helpers'

export const dynamic = 'force-dynamic'

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  try {
    const { id } = await context.params
    const raw: unknown = await request.json()
    const parsed = DecideRequestInputSchema.safeParse(raw)
    if (!parsed.success) {
      const details: Record<string, string> = {}
      for (const issue of parsed.error.issues) {
        details[issue.path.join('.')] = issue.message
      }
      return makeError('VALIDATION_ERROR', 'Invalid request', 400, details)
    }
    const outcome = await withChaos(() =>
      decideRequest({
        requestId: id as RequestId,
        managerId: parsed.data.managerId,
        decision: parsed.data.decision,
        expectedVersion: parsed.data.expectedVersion,
      }),
    )
    if ('silentFailure' in outcome) {
      return new Response(null, { status: 204 })
    }
    return Response.json(
      {
        request: outcome.result.request,
        balance: outcome.result.balance,
        silentlyWrong: outcome.silentlyWrong,
      },
      { status: 200 },
    )
  } catch (err) {
    return handleStoreError(err)
  }
}
