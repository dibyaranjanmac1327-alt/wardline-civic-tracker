import { expect, test } from '@playwright/test'

test('landing, report, staff desk and SLA rules render cleanly', async ({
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
    page.getByRole('heading', { name: 'Report a local civic issue' }),
  ).toBeVisible()
  await page.goto('/staff')
  await expect(
    page.getByRole('heading', { name: 'Issues, SLA & Moderation' }),
  ).toBeVisible()
  await page.goto('/rules')
  await expect(
    page.getByRole('heading', { name: 'Configurable department & SLA rules' }),
  ).toBeVisible()
  expect(errors).toEqual([])
})
