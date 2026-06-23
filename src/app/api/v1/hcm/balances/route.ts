import { handleStoreError, withChaos } from '@/server/route-helpers'
import { listBalances } from '@/server/hcm-store'

export const dynamic = 'force-dynamic'

export async function GET(): Promise<Response> {
  try {
    const outcome = await withChaos(() => listBalances())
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
