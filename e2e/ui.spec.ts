import { expect, test } from '@playwright/test'

test('a sheet keeps keyboard focus inside', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Settings' }).click()
  const inSheet = () => page.evaluate(() => !!document.activeElement?.closest('.sheet'))
  const sheet = page.getByRole('dialog', { name: 'Settings' })
  const first = sheet.locator('button').first()
  await expect(first).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  expect(await inSheet()).toBe(true)
  await expect(first).not.toBeFocused()
  await page.keyboard.press('Tab')
  await expect(first).toBeFocused()
})

test('the editor has a heading, a tab title and steppers that stay on their step', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'More for Feet & calves stretch' }).click()
  await page.getByRole('button', { name: 'Edit' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Feet & calves stretch' })).toBeFocused()
  await expect(page).toHaveTitle('Feet & calves stretch · Kinesis')

  const seconds = page.locator('.item').first().locator('.item-controls .stepper').first()
  const value = seconds.locator('.stepper-val')
  const [minus, plus] = [seconds.locator('button').first(), seconds.locator('button').last()]
  while (await minus.isEnabled()) await minus.click()
  await expect(value).toHaveText('1')
  await plus.click()
  await expect(value).toHaveText('5')
})

test('"not yet in this session" from the picker does not show up in the library', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'New', exact: true }).click()
  await page.getByRole('button', { name: '+ Add exercises' }).click()
  const toggle = page.getByRole('button', { name: 'Not yet in this session', exact: true })
  await toggle.click()
  await expect(page.getByRole('group', { name: 'Active filters' })).toBeVisible()
  await page.getByRole('button', { name: 'Exercises', exact: true }).click()
  await expect(page.locator('.ex-card').first()).toBeVisible()
  await expect(page.getByRole('group', { name: 'Active filters' })).toHaveCount(0)
})

test('a session in progress is offered to continue, not suggested as a new start', async ({ page }) => {
  await page.goto('/')
  const suggested = page.getByRole('region', { name: 'Suggested session' }).getByRole('heading')
  const name = (await suggested.textContent())!
  await page.getByRole('button', { name: `Start ${name}`, exact: true }).click()
  await page.getByRole('button', { name: /Skip/ }).click()
  await expect(page).toHaveTitle(`${name} · Kinesis`) // not the changing step heading
  await expect(page.getByText(/^Step 2 of \d+$/)).toBeAttached()
  await page.goto('/#/')
  await expect(page.getByRole('heading', { name: new RegExp(`Continue.*${name.replace(/[()]/g, '\\$&')}`) })).toBeVisible()
  await expect(suggested).not.toHaveText(name)
})

test('the browser bar follows a manual theme', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('button', { name: 'dark', exact: true }).click()
  const colors = await page.locator('meta[name="theme-color"]').evaluateAll((m) => m.map((x) => (x as HTMLMetaElement).content))
  expect(colors).toEqual(['#151210', '#151210'])
})
