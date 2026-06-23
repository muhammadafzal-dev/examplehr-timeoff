import { randomUUID } from 'node:crypto'
import {
  getBehavior,
  HcmStoreError,
  rngRoll,
} from '@/server/hcm-store'

export type HcmErrorBody = {
  code: string
  message: string
  requestId: string
  timestamp: string
  details?: Record<string, string>
}

export function makeError(
  code: string,
  message: string,
  statusCode: number,
  details?: Record<string, string>,
): Response {
  const body: HcmErrorBody = {
    code,
    message,
    requestId: randomUUID(),
    timestamp: new Date().toISOString(),
    ...(details ? { details } : {}),
  }
  return Response.json(body, { status: statusCode })
}

export function handleStoreError(err: unknown): Response {
  if (err instanceof HcmStoreError) {
    return makeError(err.code, err.message, err.statusCode)
  }
  if (err instanceof SyntaxError) {
    return makeError('VALIDATION_ERROR', 'Invalid JSON body', 400)
  }
  const message = err instanceof Error ? err.message : 'Unexpected error'
  return makeError('INTERNAL_ERROR', message, 500)
}

export async function withChaos<T>(
  body: () => Promise<T> | T,
): Promise<{ result: T; silentlyWrong: boolean } | { silentFailure: true }> {
  const behavior = getBehavior()
  if (behavior.latencyMs > 0) {
    await new Promise((resolve) => {
      setTimeout(resolve, behavior.latencyMs)
    })
  }
  if (behavior.silentFailureRate > 0 && rngRoll() < behavior.silentFailureRate) {
    return { silentFailure: true }
  }
  const result = await body()
  const silentlyWrong =
    behavior.silentlyWrongRate > 0 && rngRoll() < behavior.silentlyWrongRate
  return { result, silentlyWrong }
}
