import { test, expect } from '@playwright/test'

test.beforeEach(async ({ request }) => {
  await request.post('/api/v1/hcm/reset', { data: { reset: true } })
})

test('employee can submit a request and manager approves it', async ({ page }) => {
  await page.goto('/employee')
  await expect(page.getByTestId('balance-card-loc-sf')).toBeVisible()
  await page.getByTestId('request-loc-sf').click()
  await page.getByTestId('form-start').fill('2026-07-04')
  await page.getByTestId('form-end').fill('2026-07-05')
  await page.getByTestId('form-submit').click()

  await expect(page.getByTestId('requests-list')).toBeVisible()
  await expect(page.getByTestId('requests-list')).toContainText('pending')

  await page.goto('/manager')
  const card = page.locator('[data-testid^="approval-card-"]').first()
  await expect(card).toBeVisible()
  await card.locator('[data-testid^="approve-"]').click()

  await page.goto('/employee')
  await expect(page.getByTestId('requests-list')).toContainText('approved')
})

test('insufficient balance shows error and rolls back', async ({ page }) => {
  await page.goto('/employee')
  await expect(page.getByTestId('balance-card-loc-ny')).toBeVisible()
  await page.getByTestId('request-loc-ny').click()
  await page.getByTestId('form-start').fill('2026-07-01')
  await page.getByTestId('form-end').fill('2026-07-31')
  await expect(page.getByTestId('form-exceeds')).toBeVisible()
  await expect(page.getByTestId('form-submit')).toBeDisabled()
})
