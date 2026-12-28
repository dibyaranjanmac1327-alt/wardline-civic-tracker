import { expect, test } from '@playwright/test'

test('landing, report, staff login gate, and rules render cleanly', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toContainText(
    'Ten reports of one pothole',
  )
  await page.goto('/report')
  await expect(
    page.getByRole('heading', { name: 'Report a local problem' }),
  ).toBeVisible()
  await page.goto('/staff')
  await expect(
    page.getByRole('heading', { name: 'Staff sign-in required' }),
  ).toBeVisible()
  await page.goto('/rules')
  await expect(
    page.getByRole('heading', { name: 'How matching & SLA rules work' }),
  ).toBeVisible()
  expect(errors).toEqual([])
})
