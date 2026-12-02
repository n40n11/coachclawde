import { expect, test } from '@playwright/test'


test('the app loads the feed, switches sections and opens a workout without errors', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`Uncaught: ${e.message}`))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`Console: ${m.text()}`)
  })

  await page.clock.setFixedTime(new Date('2026-11-23T08:00:00'))

  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: 'Feed' })).toBeVisible()
  await expect(page.getByText('Upper A', { exact: true })).toBeVisible()

  const primary = page.getByRole('navigation', { name: 'Primary' })
  await primary.getByRole('link', { name: 'You' }).click()
  const sections = page.getByRole('navigation', { name: 'You' })
  await expect(sections.getByRole('link', { name: 'Progress' })).toHaveAttribute('aria-current', 'page')
  await sections.getByRole('link', { name: 'Recovery' }).click()
  await expect(page.getByRole('heading', { name: 'Recovery' })).toBeVisible()
  await sections.getByRole('link', { name: 'Past Activities' }).click()
  await expect(page.getByRole('button', { name: 'Edit' })).toBeVisible()

  await primary.getByRole('link', { name: 'Workout' }).click()
  await expect(page.getByRole('heading', { level: 1, name: /Demo/ })).toBeVisible()

  await page.getByRole('link', { name: /Upper Body/ }).first().click()
  await expect(page).toHaveURL(/\/session\//)
  await expect(page.getByText('Barbell Bench Press').first()).toBeVisible()

  expect(errors).toEqual([])
})
