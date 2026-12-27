import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

// Serious/critical WCAG A/AA violations fail the run; no rules are exempted.

async function scan(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
  const bad = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
  expect(bad.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual([])
}

const SCREENS = [
  ['sessions', '#/'], ['library', '#/library'], ['history', '#/history'], ['generator', '#/generate'],
  ['editor', '#/session/starter-runner-strength'], ['player', '#/play/starter-runner-strength'],
] as const

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(colorScheme, () => {
    test.use({ colorScheme, reducedMotion: 'reduce' }) // no half-finished transitions in the contrast check

    for (const [name, hash] of SCREENS) {
      test(`axe: ${name}`, async ({ page }) => {
        await page.goto(`/${hash}`)
        await expect(page.locator('main h1')).toBeAttached()
        await scan(page)
      })
    }

    test('axe: settings sheet', async ({ page }) => {
      await page.goto('/')
      await page.getByRole('button', { name: 'Settings' }).click()
      await expect(page.getByRole('dialog', { name: 'Settings' })).toBeVisible()
      await scan(page)
    })

    test('axe: finish screen', async ({ page }) => {
      await page.goto('/#/play/starter-feet-calves-stretch')
      const complete = page.getByRole('heading', { name: 'Session complete' })
      while (!(await complete.isVisible())) await page.getByRole('button', { name: 'Skip' }).or(complete).first().click()
      await scan(page)
    })
  })
}
