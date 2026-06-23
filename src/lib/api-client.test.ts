import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { http, HttpResponse } from 'msw'
import { server } from '@/test/msw-server'
import {
  createHcmClient,
  HcmApiError,
  HcmSilentFailureError,
} from './api-client'
import { employeeId, locationId } from '@/domain/types'

const client = createHcmClient({ baseUrl: 'http://localhost' })

beforeAll(() => {
  // server already started in setup.ts
})

beforeEach(() => {
  server.resetHandlers()
})

afterEach(() => {
  server.resetHandlers()
})

describe('createHcmClient', () => {
  it('should validate balances envelope', async () => {
    const env = await client.fetchAllBalances()
    expect(env.content.length).toBeGreaterThan(0)
    expect(env.serverTime).toMatch(/T/)
  })

  it('should fetch a single cell', async () => {
    const cell = await client.fetchBalanceCell(
      employeeId('emp-001'),
      locationId('loc-sf'),
    )
    expect(cell.balance.locationName).toBe('San Francisco')
  })

  it('should throw HcmSilentFailureError on 204', async () => {
    server.use(
      http.get('*/api/v1/hcm/balances', () => new HttpResponse(null, { status: 204 })),
    )
    await expect(client.fetchAllBalances()).rejects.toBeInstanceOf(
      HcmSilentFailureError,
    )
  })

  it('should throw HcmApiError with parsed body on 409', async () => {
    server.use(
      http.post('*/api/v1/hcm/requests', () =>
        HttpResponse.json(
          {
            code: 'INSUFFICIENT_BALANCE',
            message: 'too low',
            requestId: 'r',
            timestamp: new Date().toISOString(),
          },
          { status: 409 },
        ),
      ),
    )
    await expect(
      client.submitRequest({
        employeeId: 'emp-001',
        locationId: 'loc-sf',
        startDate: '2026-07-01',
        endDate: '2026-07-02',
        days: 99,
        reason: '',
        expectedVersion: 1,
      }),
    ).rejects.toMatchObject({
      code: 'INSUFFICIENT_BALANCE',
      status: 409,
    })
  })

  it('should reject on invalid response shape', async () => {
    server.use(
      http.get('*/api/v1/hcm/balances', () =>
        HttpResponse.json({ wrong: 'shape' }),
      ),
    )
    await expect(client.fetchAllBalances()).rejects.toMatchObject({
      code: 'INVALID_RESPONSE',
    })
  })
})

describe('HcmApiError', () => {
  it('should carry status and code', () => {
    const err = new HcmApiError('X', 500, 'oops', null)
    expect(err).toBeInstanceOf(Error)
    expect(err.code).toBe('X')
    expect(err.status).toBe(500)
  })
})
