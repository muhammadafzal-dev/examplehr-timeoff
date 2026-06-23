import { z } from 'zod'
import {
  BalanceSchema,
  BalancesEnvelopeSchema,
  HcmErrorSchema,
  TimeOffRequestSchema,
  type Balance,
  type BalancesEnvelope,
  type CreateRequestInput,
  type DecideRequestInput,
  type EmployeeId,
  type HcmError,
  type LocationId,
  type RequestId,
  type TimeOffRequest,
} from '@/domain/types'

export class HcmApiError extends Error {
  readonly code: string
  readonly status: number
  readonly body: HcmError | null
  constructor(code: string, status: number, message: string, body: HcmError | null) {
    super(message)
    this.name = 'HcmApiError'
    this.code = code
    this.status = status
    this.body = body
  }
}

export class HcmSilentFailureError extends Error {
  constructor() {
    super('HCM returned an empty success — treat as unknown')
    this.name = 'HcmSilentFailureError'
  }
}

const DEFAULT_TIMEOUT_MS = 8000

function resolveDefaultBaseUrl(): string {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin
  }
  return 'http://localhost:3000'
}

export type HcmClientConfig = {
  baseUrl?: string
  timeoutMs?: number
  fetchImpl?: typeof fetch
}

const RequestEnvelopeSchema = z.object({
  request: TimeOffRequestSchema,
  silentlyWrong: z.boolean().optional(),
})

const DecisionEnvelopeSchema = z.object({
  request: TimeOffRequestSchema,
  balance: BalanceSchema,
  silentlyWrong: z.boolean().optional(),
})

const CellEnvelopeSchema = z.object({
  balance: BalanceSchema,
  serverTime: z.string(),
  silentlyWrong: z.boolean().optional(),
})

const RequestsEnvelopeSchema = z.object({
  content: z.array(TimeOffRequestSchema),
  serverTime: z.string(),
})

async function call<T>(
  schema: z.ZodType<T>,
  config: Required<Pick<HcmClientConfig, 'baseUrl' | 'timeoutMs'>> & {
    fetchImpl: typeof fetch
  },
  path: string,
  init?: RequestInit,
): Promise<T> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), config.timeoutMs)
  let response: Response
  try {
    response = await config.fetchImpl(`${config.baseUrl}${path}`, {
      ...init,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
    })
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new HcmApiError(
        'TIMEOUT',
        0,
        `Timeout calling HCM ${path}`,
        null,
      )
    }
    throw new HcmApiError(
      'NETWORK_ERROR',
      0,
      err instanceof Error ? err.message : 'Network error',
      null,
    )
  } finally {
    clearTimeout(timeout)
  }

  if (response.status === 204) {
    throw new HcmSilentFailureError()
  }

  let raw: unknown = null
  const text = await response.text()
  if (text.length > 0) {
    try {
      raw = JSON.parse(text)
    } catch {
      throw new HcmApiError(
        'INVALID_RESPONSE',
        response.status,
        'HCM returned non-JSON body',
        null,
      )
    }
  }

  if (!response.ok) {
    const parsed = HcmErrorSchema.safeParse(raw)
    const body = parsed.success ? parsed.data : null
    throw new HcmApiError(
      body?.code ?? 'HTTP_ERROR',
      response.status,
      body?.message ?? `HCM HTTP ${response.status}`,
      body,
    )
  }

  const validated = schema.safeParse(raw)
  if (!validated.success) {
    throw new HcmApiError(
      'INVALID_RESPONSE',
      response.status,
      'HCM response failed validation',
      null,
    )
  }
  return validated.data
}

export function createHcmClient(config: HcmClientConfig = {}) {
  const merged = {
    baseUrl: config.baseUrl ?? resolveDefaultBaseUrl(),
    timeoutMs: config.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    fetchImpl:
      config.fetchImpl ??
      ((input: RequestInfo | URL, init?: RequestInit) =>
        globalThis.fetch(input, init)),
  }

  return {
    async fetchAllBalances(): Promise<BalancesEnvelope> {
      return call(BalancesEnvelopeSchema, merged, '/api/v1/hcm/balances')
    },
    async fetchBalanceCell(
      employeeId: EmployeeId,
      locationId: LocationId,
    ): Promise<{ balance: Balance; serverTime: string; silentlyWrong: boolean }> {
      const data = await call(
        CellEnvelopeSchema,
        merged,
        `/api/v1/hcm/balances/cell?employeeId=${encodeURIComponent(employeeId)}&locationId=${encodeURIComponent(locationId)}`,
      )
      return {
        balance: data.balance,
        serverTime: data.serverTime,
        silentlyWrong: data.silentlyWrong ?? false,
      }
    },
    async fetchAllRequests(): Promise<{ content: TimeOffRequest[]; serverTime: string }> {
      return call(RequestsEnvelopeSchema, merged, '/api/v1/hcm/requests')
    },
    async submitRequest(
      input: CreateRequestInput,
    ): Promise<{ request: TimeOffRequest; silentlyWrong: boolean }> {
      const data = await call(
        RequestEnvelopeSchema,
        merged,
        '/api/v1/hcm/requests',
        { method: 'POST', body: JSON.stringify(input) },
      )
      return { request: data.request, silentlyWrong: data.silentlyWrong ?? false }
    },
    async decideRequest(
      id: RequestId,
      input: DecideRequestInput,
    ): Promise<{
      request: TimeOffRequest
      balance: Balance
      silentlyWrong: boolean
    }> {
      const data = await call(
        DecisionEnvelopeSchema,
        merged,
        `/api/v1/hcm/requests/${encodeURIComponent(id)}/decision`,
        { method: 'POST', body: JSON.stringify(input) },
      )
      return {
        request: data.request,
        balance: data.balance,
        silentlyWrong: data.silentlyWrong ?? false,
      }
    },
  }
}

export type HcmClient = ReturnType<typeof createHcmClient>
