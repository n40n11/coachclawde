import { expect, test } from '@playwright/test'

test.use({ serviceWorkers: 'block' })

test('the app loads Home, switches sections and opens a workout without errors', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`Uncaught: ${e.message}`))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`Console: ${m.text()}`)
  })
  await page.route('https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@main/dist/exercises.json',
    (route) => route.fulfill({ json: [] }))

  await page.clock.setFixedTime(new Date('2026-11-23T08:00:00'))

  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: 'CoachClawde' })).toBeVisible()
  await expect(page.getByText('Upper A', { exact: true })).toBeVisible()
  await expect(page.getByText('Worked out with Sam')).toBeVisible()

  const primary = page.getByRole('navigation', { name: 'Primary' })
  await expect(primary.getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page')
  await page.getByRole('link', { name: 'Notifications' }).click()
  await expect(page.getByText('No pending friend requests.')).toBeVisible()
  await page.getByRole('button', { name: 'Back' }).click()
  await primary.getByRole('link', { name: 'You' }).click()
  await expect(page.getByRole('link', { name: 'Notifications' })).toHaveCount(0)
  const sections = page.getByRole('navigation', { name: 'You' })
  await expect(sections.getByRole('link', { name: 'Progress' })).toHaveAttribute('aria-current', 'page')
  await sections.getByRole('link', { name: 'Recovery' }).click()
  await expect(sections.getByRole('link', { name: 'Recovery' })).toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('heading', { level: 2, name: 'Muscle Profile', exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'All muscle groups' })).toBeVisible()
  await sections.getByRole('link', { name: 'Past Activities' }).click()
  await expect(page.getByRole('button', { name: 'Edit' })).toBeVisible()

  await primary.getByRole('link', { name: 'Workout' }).click()
  await expect(page.getByRole('heading', { level: 1, name: /Demo/ })).toBeVisible()

  await page.getByRole('link', { name: /Upper Body/ }).first().click()
  await expect(page).toHaveURL(/\/session\//)
  await expect(page.getByText('Barbell Bench Press').first()).toBeVisible()

  await page.getByRole('button', { name: 'Start Session' }).click()
  await page.getByRole('button', { name: 'Complete Session' }).click()
  const completion = page.getByRole('dialog', { name: 'Workout complete' })
  await expect(completion.getByRole('button', { name: 'Share card' })).toHaveCount(0)
  await completion.getByText('Hard', { exact: true }).click()
  await completion.getByLabel('Workout comments').fill('Solid session')
  await completion.getByRole('button', { name: 'Worked out with' }).click()
  await completion.getByRole('button', { name: 'Invite a workout partner' }).click()
  await expect(completion.getByText('Connect your account to invite friends.')).toBeVisible()
  await completion.getByRole('button', { name: 'Save workout' }).click()
  await expect(page).toHaveURL(/\/workout$/)
  await primary.getByRole('link', { name: 'You' }).click()
  await sections.getByRole('link', { name: 'Past Activities' }).click()
  await expect(page.getByText('Effort 4/5')).toBeVisible()
  await page.getByRole('link', { name: /Upper Body/ }).first().click()
  await expect(page.getByText('Solid session')).toBeVisible()

  expect(errors).toEqual([])
})
