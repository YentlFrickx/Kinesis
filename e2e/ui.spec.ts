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

test('a session name cleared before going back gets the default name', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'New', exact: true }).click()
  await page.getByLabel('Session name').fill('')
  await page.goBack() // unmounts the field without a blur
  await expect(page.getByRole('button', { name: 'More for New session' })).toBeVisible()
})

test('lowering the weekly goal unlocks a milestone that is now met', async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem('rw.history.v1')) return
    localStorage.setItem('rw.goal.v1', JSON.stringify({ weekly: 2 }))
    localStorage.setItem('rw.history.v1', JSON.stringify({ version: 1, entries: [{ id: 'a', sessionId: 's', sessionName: 'Run prep', completedAt: Date.now(), durationSec: 60 }] }))
  })
  await page.goto('/#/history')
  await expect(page.getByRole('heading', { name: 'Milestones · 1/5' })).toBeVisible()
  await page.getByRole('button', { name: 'Decrease weekly goal' }).click()
  await expect(page.getByRole('heading', { name: 'Milestones · 2/5' })).toBeVisible()
})

test('a run that ends while the phone is locked only logs the time it took', async ({ page }) => {
  await page.clock.install()
  await page.addInitScript(() => {
    localStorage.setItem('rw.seeded.v1', '1')
    localStorage.setItem('rw.sessions.v1', JSON.stringify({ version: 1, sessions: [
      { id: 'hold', name: 'Hold', defaultSetRestSec: 0, defaultTransitionSec: 0, items: [{ exerciseId: 'forearm-plank', value: 60, sets: 1 }] },
    ] }))
  })
  await page.goto('/#/play/hold')
  await expect(page.getByRole('heading', { name: 'Plank', level: 1 })).toBeVisible()
  await page.clock.fastForward('02:00:00') // timers were suspended: one late tick covers the whole gap
  await expect(page.getByRole('heading', { name: 'Session complete' })).toBeVisible()
  await page.goto('/#/history')
  await expect(page.getByText('1 session completed · 1 min total')).toBeVisible()
})

test('pages open at the top, not where the previous one was scrolled to', async ({ page }) => {
  await page.goto('/#/library')
  await expect(page.locator('.ex-card').first()).toBeVisible()
  await page.evaluate(() => window.scrollTo(0, 2000))
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(500)
  await page.getByRole('button', { name: 'History', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'History', exact: true })).toBeFocused()
  expect(await page.evaluate(() => window.scrollY)).toBe(0)
})

test('the exercise picker opens at the top and returns to the Add button', async ({ page }) => {
  await page.goto('/#/session/starter-runner-strength')
  const add = page.getByRole('button', { name: '+ Add exercises' })
  await add.click() // at the bottom of a long list
  await expect(page.getByRole('heading', { name: 'Add exercises' })).toBeFocused()
  expect(await page.evaluate(() => window.scrollY)).toBe(0)
  await page.getByRole('button', { name: 'Done', exact: true }).click()
  await expect(add).toBeFocused()
  await expect(add).toBeInViewport()
})

test('copying from the finish screen says so', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => {} } })
    localStorage.setItem('rw.seeded.v1', '1')
    localStorage.setItem('rw.sessions.v1', JSON.stringify({ version: 1, sessions: [
      { id: 'hold', name: 'Hold', defaultSetRestSec: 0, defaultTransitionSec: 0, items: [{ exerciseId: 'forearm-plank', value: 60, sets: 1 }] },
    ] }))
  })
  await page.goto('/#/play/hold')
  await page.getByRole('button', { name: 'Skip' }).click()
  await page.getByRole('button', { name: 'Copy for Strava' }).click()
  await expect(page.getByText('Copied. Paste it into your Strava workout.')).toBeInViewport()
})

test('a generated session that was cut down is named after its real length', async ({ page }) => {
  await page.goto('/#/generate')
  await expect(page.getByRole('heading', { name: /^Preview · ~(1[89]|2[0-2]) min/ })).toBeVisible() // 20 min requested
  const remove = page.locator('.item').getByRole('button', { name: 'Remove' })
  while (await remove.count() > 1) await remove.last().click()
  await page.getByRole('button', { name: 'Save session' }).click()
  await expect(page.getByLabel('Session name')).toHaveValue(/^\d min /) // one exercise: single digits, not "20 min"
})

test('screen readers hear what is next, also when the rest is exactly 10 seconds', async ({ page }) => {
  await page.clock.install()
  await page.addInitScript(() => {
    localStorage.setItem('rw.seeded.v1', '1')
    localStorage.setItem('rw.sessions.v1', JSON.stringify({ version: 1, sessions: [
      { id: 'hold', name: 'Hold', defaultSetRestSec: 0, defaultTransitionSec: 10, items: [{ exerciseId: 'forearm-plank', value: 60, sets: 1 }] },
    ] }))
  })
  await page.goto('/#/play/hold')
  const live = page.locator('.player [role="status"][aria-live="polite"]')
  await expect(live).toHaveText('Up next: Plank')
  await page.clock.runFor(7500)
  await expect(live).toHaveText('3 seconds left')
})

const seed = (sessions: unknown[]) => `if (!localStorage.getItem('rw.seeded.v1')) {
  localStorage.setItem('rw.seeded.v1', '1')
  localStorage.setItem('rw.sessions.v1', ${JSON.stringify(JSON.stringify({ version: 1, sessions }))})
}`
const hold = { id: 'hold', name: 'Hold', defaultSetRestSec: 0, defaultTransitionSec: 0, items: [{ id: 'i', exerciseId: 'forearm-plank', value: 60, sets: 1 }] }

test('two open tabs keep each other\'s changes, and a run in progress is left alone', async ({ context }) => {
  await context.addInitScript(seed([hold]))
  const [a, b] = [await context.newPage(), await context.newPage()]
  await a.goto('/')
  await b.goto('/#/play/hold')
  await expect(b.getByRole('heading', { name: 'Plank', level: 1 })).toBeVisible()

  await a.getByRole('button', { name: 'More for Hold' }).click()
  await a.getByRole('button', { name: 'Delete', exact: true }).click()
  await a.getByRole('button', { name: 'Delete session' }).click()
  await b.getByRole('button', { name: 'Skip' }).click()
  await expect(b.getByRole('heading', { name: 'Session complete' })).toBeFocused() // focus moves along to the finish screen

  await a.getByRole('button', { name: 'History', exact: true }).click()
  await expect(a.getByText('1 session completed')).toBeVisible()
  await b.getByRole('button', { name: 'Done', exact: true }).click()
  await expect(b.getByRole('button', { name: 'More for Hold' })).toHaveCount(0)
})

test('the tab title follows a rename in the editor', async ({ page }) => {
  await page.addInitScript(seed([hold]))
  await page.goto('/#/session/hold')
  await expect(page).toHaveTitle('Hold · Kinesis')
  await page.getByLabel('Session name').fill('Long hold')
  await expect(page).toHaveTitle('Long hold · Kinesis')
})

test('dragging a short row over a taller one does not make them trade places back and forth', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile', 'mouse drag')
  await page.addInitScript(seed([{ ...hold, items: [hold.items[0], { id: 'j', exerciseId: 'push-up', value: 10, sets: 1 }] }]))
  await page.goto('/#/session/hold')
  const rows = page.locator('.items > li')
  const names = page.locator('.items .item-toggle strong') // not the whole row: the tips mention other exercises
  await rows.first().locator('.item-toggle').click() // collapse the first: the second is now much taller
  const grip = (await rows.first().locator('.grip').boundingBox())!
  const tall = (await rows.nth(1).boundingBox())!
  const x = grip.x + grip.width / 2
  await page.mouse.move(x, grip.y + grip.height / 2)
  await page.mouse.down()
  for (let i = 0; i < 4; i++) {
    await page.mouse.move(x, tall.y + 5 + i)
    await expect(names).toHaveText(['Plank', 'Push-up'])
  }
  await page.mouse.move(x, tall.y + tall.height - 5)
  await expect(names).toHaveText(['Push-up', 'Plank'])
  await page.mouse.up()
  await expect(names).toHaveText(['Push-up', 'Plank'])
})

test('a rep step left open while the app was suspended does not log the whole absence', async ({ page }) => {
  await page.clock.install()
  await page.addInitScript(seed([{ ...hold, items: [{ id: 'i', exerciseId: 'push-up', value: 10, sets: 1 }] }]))
  await page.goto('/#/play/hold')
  await expect(page.getByRole('heading', { name: 'Push-up', level: 1 })).toBeVisible()
  await page.clock.fastForward('09:00:00')
  await page.getByRole('button', { name: 'Done', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Session complete' })).toBeVisible()
  await page.goto('/#/history')
  await expect(page.getByText('1 session completed · 5 min total')).toBeVisible()
})

test('"Do it again" moves focus to the exercise', async ({ page }) => {
  await page.addInitScript(seed([hold]))
  await page.goto('/#/play/hold')
  await page.getByRole('button', { name: 'Skip' }).click()
  await page.getByRole('button', { name: 'Do it again' }).click()
  await expect(page.getByRole('heading', { name: 'Plank', level: 1 })).toBeFocused()
})

test('the countdown beeps on a device without any voices', async ({ page }) => {
  await page.clock.install()
  await page.addInitScript(seed([{ ...hold, items: [{ ...hold.items[0], value: 10 }] }]))
  await page.addInitScript(() => {
    const beeps: number[] = []
    Object.assign(window, { beeps })
    speechSynthesis.getVoices = () => []
    // Without a tap the browser keeps audio suspended, and beeps then wait for it instead of starting.
    Object.defineProperty(AudioContext.prototype, 'state', { get: () => 'running' })
    const start = OscillatorNode.prototype.start
    OscillatorNode.prototype.start = function (...args) { beeps.push(this.frequency.value); start.apply(this, args) }
  })
  await page.goto('/#/play/hold')
  await expect(page.getByRole('heading', { name: 'Plank', level: 1 })).toBeVisible()
  await page.clock.runFor(9500)
  await expect(page.getByText('No English voice found: cues are beeps only.')).toBeVisible()
  const countdown = await page.evaluate(() => (window as unknown as { beeps: number[] }).beeps.filter((f) => f === 760).length)
  expect(countdown).toBe(3)
})

test('the day rolls over in an app that stays open past midnight', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 0, 6, 23, 58) }) // a Tuesday
  await page.goto('/')
  await expect(page.getByText('Tuesday 6 January').or(page.getByText('Tuesday, January 6'))).toBeVisible()
  await page.clock.runFor('03:00')
  await expect(page.getByText('Wednesday 7 January').or(page.getByText('Wednesday, January 7'))).toBeVisible()
})

test('a run resumed on a rep step is not held by the invisible pause', async ({ page }) => {
  await page.clock.install()
  await page.addInitScript(seed([{ ...hold, items: [{ id: 'i', exerciseId: 'push-up', value: 10, sets: 1 }] }]))
  await page.goto('/#/play/hold')
  await expect(page.getByRole('heading', { name: 'Push-up', level: 1 })).toBeVisible()
  await page.clock.runFor(4000) // saved every 3 s
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Push-up', level: 1 })).toBeVisible()
  const pose = () => page.locator('.player-figure .bone').evaluateAll((l) => l.map((x) => x.getAttribute('y1')).join())
  const before = await pose()
  await page.clock.runFor(500)
  expect(await pose()).not.toBe(before) // the figure moves
  await page.clock.runFor(120_000)
  await page.getByRole('button', { name: 'Done', exact: true }).click()
  await page.goto('/#/history')
  await expect(page.getByText(/^1 session completed · 2 min/)).toBeVisible() // and the time counts
})

test('a sheet left open when the timer runs out does not come back with "Do it again"', async ({ page }) => {
  await page.clock.install()
  await page.addInitScript(seed([hold]))
  await page.goto('/#/play/hold')
  await page.getByRole('button', { name: 'End session' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.clock.runFor(61_000)
  await page.getByRole('button', { name: 'Do it again' }).click()
  await expect(page.getByRole('heading', { name: 'Plank', level: 1 })).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('a quick drag downwards keeps following the pointer and ends when it is released', async ({ page }, info) => {
  const touch = info.project.name === 'mobile'
  const cdp = touch ? await page.context().newCDPSession(page) : undefined
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: { x: number; y: number }[]) => cdp!.send('Input.dispatchTouchEvent', { type, touchPoints: points })
  const down = async (x: number, y: number) => { if (touch) return send('touchStart', [{ x, y }]); await page.mouse.move(x, y); await page.mouse.down() }
  const move = (x: number, y: number) => (touch ? send('touchMove', [{ x, y }]) : page.mouse.move(x, y))
  const items = ['forearm-plank', 'push-up', 'glute-bridge', 'dead-bug'].map((exerciseId, n) => ({ id: `i${n}`, exerciseId, value: 10, sets: 1 }))
  await page.addInitScript(seed([{ ...hold, items }]))
  await page.goto('/#/session/hold')
  await page.getByRole('button', { name: 'Collapse all' }).click()
  const rows = page.locator('.items > li')
  const names = page.locator('.items .item-toggle strong')
  const [a, b, c, d] = await names.allTextContents()
  const grip = (await rows.first().locator('.grip').boundingBox())!
  const at = async (n: number) => { const r = (await rows.nth(n).boundingBox())!; return r.y + r.height - 2 }
  const x = grip.x + grip.width / 2
  await down(x, grip.y + grip.height / 2)
  // The dragged row's node is moved in the document, which releases pointer capture: from then on the grip only got the
  // events that happened to land on it. Here the pointer is beside it.
  await move(x - 150, await at(1))
  await expect(names).toHaveText([b, a, c, d])
  await move(x - 150, await at(2))
  await expect(names).toHaveText([b, c, a, d])
  await (touch ? send('touchEnd', []) : page.mouse.up())
  await expect(page.locator('.item.dragging')).toHaveCount(0)
  await page.mouse.move(x, await at(3) - 20) // hovering another grip afterwards moves nothing
  await page.mouse.move(x, await at(3) - 18)
  await expect(names).toHaveText([b, c, a, d])
})

test('going back after a finished or ended session does not start it again', async ({ page }) => {
  await page.addInitScript(seed([hold]))
  await page.goto('/')
  const start = page.getByRole('button', { name: 'Start Hold', exact: true })
  const back = async () => {
    await page.goBack()
    await expect(start).toBeVisible()
    await expect(page).toHaveURL(/\/(#\/)?$/)
  }
  await start.click()
  await page.getByRole('button', { name: 'Skip' }).click()
  await page.getByRole('button', { name: 'Done', exact: true }).click()
  await expect(start).toBeVisible()
  await back()
  await start.click()
  await page.getByRole('button', { name: 'End session' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'End session' }).click()
  await expect(start).toBeVisible()
  await back()
})

test('an ended session is not saved again while the player closes', async ({ page }) => {
  await page.addInitScript(seed([hold]))
  await page.goto('/')
  await page.getByRole('button', { name: 'Start Hold', exact: true }).click()
  await page.getByRole('button', { name: 'End session' }).click()
  // `pagehide` saves the run, like the timers that may fire before the route changes.
  await page.getByRole('dialog').getByRole('button', { name: 'End session' }).evaluate((b) => {
    (b as HTMLButtonElement).click()
    window.dispatchEvent(new Event('pagehide'))
  })
  await expect(page.getByRole('button', { name: 'Start Hold', exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: /^Continue/ })).toHaveCount(0)
  expect(await page.evaluate(() => localStorage.getItem('rw.run.v1'))).toBeNull()
})

test('Undo does not disappear while it has focus', async ({ page }) => {
  await page.clock.install()
  await page.addInitScript(seed([hold]))
  await page.goto('/#/session/hold')
  await page.getByRole('button', { name: 'Remove Plank', exact: true }).click()
  const undo = page.getByRole('button', { name: 'Undo' })
  await undo.focus()
  await page.clock.runFor(20_000)
  await expect(undo).toBeFocused()
  await undo.blur()
  await page.clock.runFor(6500)
  await expect(undo).toHaveCount(0)
})

test('focus stays in the list after removing a row', async ({ page }) => {
  const items = ['forearm-plank', 'push-up'].map((exerciseId, n) => ({ id: `i${n}`, exerciseId, value: 10, sets: 1 }))
  await page.addInitScript(seed([{ ...hold, items }, { ...hold, id: 'two', name: 'Two' }]))
  await page.addInitScript(() => localStorage.setItem('rw.history.v1', JSON.stringify({ version: 1, entries: ['Newer', 'Older'].map((sessionName, n) => (
    { id: `h${n}`, sessionId: 's', sessionName, completedAt: Date.now() - n * 60_000, durationSec: 60 })) })))

  await page.goto('/#/session/hold')
  await page.getByRole('button', { name: 'Remove Plank' }).click()
  await expect(page.locator('.item-toggle')).toBeFocused() // the push-up that took its place
  await page.getByRole('button', { name: 'Remove Push-up' }).click()
  await expect(page.getByRole('button', { name: '+ Add exercises' })).toBeFocused()

  await page.goto('/#/history')
  await page.getByRole('button', { name: 'Remove Newer from history' }).click()
  await expect(page.getByRole('button', { name: 'Remove Older from history' })).toBeFocused()
  await page.getByRole('button', { name: 'Clear history' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Clear history' }).click()
  await expect(page.getByRole('heading', { name: 'History', exact: true })).toBeFocused()

  await page.goto('/#/')
  for (const name of ['Hold', 'Two']) {
    await page.getByRole('button', { name: `More for ${name}` }).click()
    await page.getByRole('button', { name: 'Delete', exact: true }).click()
    await page.getByRole('button', { name: 'Delete session' }).click()
    await expect(page.getByRole('button', { name: name === 'Hold' ? 'More for Two' : 'New', exact: true })).toBeFocused()
  }
})

test('focus stays in the generated list after swapping or removing an exercise', async ({ page }) => {
  await page.goto('/#/generate')
  const swap = page.getByRole('button', { name: /^Swap / })
  const names = page.locator('.item strong')
  const before = await names.nth(1).textContent()
  await swap.nth(1).click()
  await expect(names.nth(1)).not.toHaveText(before!)
  await expect(swap.nth(1)).toBeFocused()
  await page.locator('.item').first().getByRole('button', { name: /^Remove / }).click()
  await expect(swap.first()).toBeFocused()
})

test('focus stays in the exercise list when a used button disappears', async ({ page }) => {
  await page.addInitScript(seed([{ ...hold, items: [] }]))
  await page.goto('/#/session/hold')
  await page.getByRole('button', { name: '+ Add exercises' }).click()
  const cards = page.locator('.ex-card')
  const first = cards.first().getByRole('button', { name: /^Add / })
  const added = (await cards.first().locator('strong').textContent())!
  await first.click()
  await expect(page.getByRole('button', { name: `Add ${added} again (1 in this session)`, exact: true })).toBeFocused()
  await page.getByRole('button', { name: 'Not yet in this session', exact: true }).click()
  await expect(cards.first().locator('strong')).not.toHaveText(added)
  await first.click() // the added exercise leaves the list
  await expect(first).toBeFocused()

  const count = page.getByText(/^\d+ exercises?$/)
  await page.getByRole('button', { name: 'Strength', exact: true }).click()
  const chips = page.getByRole('group', { name: 'Active filters' }).getByRole('button', { name: /^Remove filter/ })
  await expect(chips).toHaveCount(2)
  await chips.first().click()
  await expect(chips).toHaveCount(1)
  await expect(chips.first()).toBeFocused()
  await chips.first().click()
  await expect(chips).toHaveCount(0)
  await expect(count).toBeFocused()

  const stars = page.getByRole('button', { name: /^Mark .* as favourite$/ })
  for (const n of [0, 1]) await stars.nth(n).click()
  await page.getByRole('button', { name: 'Favourites', exact: true }).click()
  await expect(stars).toHaveCount(2)
  await stars.first().click()
  await expect(stars).toHaveCount(1)
  await expect(stars.first()).toBeFocused()
  await page.getByRole('button', { name: 'Clear filters' }).click()
  await expect(count).toBeFocused()
})

test('focus is kept after resetting a rest time, undoing a removal and discarding a run', async ({ page }) => {
  const items = ['forearm-plank', 'push-up'].map((exerciseId, n) => ({ id: `i${n}`, exerciseId, value: 10, sets: 1, restAfterSec: 20 }))
  await page.addInitScript(seed([{ ...hold, items }]))
  await page.goto('/#/session/hold')
  await page.getByRole('button', { name: 'reset', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Increase Plank rest after' })).toBeFocused() // decrease is disabled at 0

  await page.getByRole('button', { name: 'Remove Plank', exact: true }).click()
  const pushUp = page.locator('.item-toggle', { hasText: 'Push-up' })
  await expect(pushUp).toBeFocused()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.locator('.item')).toHaveCount(2)
  await expect(pushUp).toBeFocused()

  await page.goto('/#/play/hold')
  await expect(page.getByRole('button', { name: 'End session' })).toBeVisible()
  await page.goto('/#/')
  await page.getByRole('button', { name: 'Discard' }).click()
  await expect(page.getByRole('heading', { name: /^Continue/ })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Sessions', exact: true })).toBeFocused()
})

test('undoing the deletion of a session in progress brings its run back too', async ({ page }) => {
  await page.addInitScript(seed([hold]))
  await page.goto('/#/play/hold')
  await expect(page.getByRole('heading', { name: 'Plank', level: 1 })).toBeVisible()
  await page.goto('/#/')
  const resume = page.getByRole('heading', { name: /^Continue/ })
  await expect(resume).toBeVisible()
  await page.getByRole('button', { name: 'More for Hold' }).click()
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await page.getByRole('button', { name: 'Delete session' }).click()
  await expect(resume).toHaveCount(0)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(resume).toBeVisible()
})

test('a row dragged past the end of the list becomes the last one', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile', 'mouse drag')
  const items = ['forearm-plank', 'push-up', 'dead-bug'].map((exerciseId, n) => ({ id: `i${n}`, exerciseId, value: 10, sets: 1 }))
  await page.addInitScript(seed([{ ...hold, items }]))
  await page.goto('/#/session/hold')
  await page.getByRole('button', { name: 'Collapse all' }).click()
  const names = page.locator('.items .item-toggle strong')
  const [a, b, c] = await names.allTextContents()
  const grip = (await page.locator('.grip').first().boundingBox())!
  const list = (await page.locator('.items').boundingBox())!
  const x = grip.x + grip.width / 2
  await page.mouse.move(x, grip.y + grip.height / 2)
  await page.mouse.down()
  await page.mouse.move(x, list.y + list.height + 30) // one quick move, past every row
  await expect(names).toHaveText([b, c, a])
  await page.mouse.move(x, list.y - 30)
  await expect(names).toHaveText([a, b, c])
  await page.mouse.up()
})

test('dragging to the edge of the window scrolls on to rows that are off screen', async ({ page }, info) => {
  const touch = info.project.name === 'mobile'
  const cdp = touch ? await page.context().newCDPSession(page) : undefined
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: { x: number; y: number }[]) => cdp!.send('Input.dispatchTouchEvent', { type, touchPoints })
  const move = (x: number, y: number) => (touch ? send('touchMove', [{ x, y }]) : page.mouse.move(x, y))
  const items = ['forearm-plank', 'push-up', 'glute-bridge', 'dead-bug', 'step-up', 'wall-sit'].map((exerciseId, n) => ({ id: `i${n}`, exerciseId, value: 10, sets: 1 }))
  await page.addInitScript(seed([{ ...hold, items }]))
  await page.goto('/#/session/hold')
  const names = page.locator('.items .item-toggle strong')
  const [a, ...rest] = await names.allTextContents()
  await expect(names.last()).not.toBeInViewport()
  const grip = (await page.locator('.grip').first().boundingBox())!
  const bar = (await page.locator('.bar').boundingBox())!
  const x = grip.x + grip.width / 2
  const y = grip.y + grip.height / 2
  if (touch) await send('touchStart', [{ x, y }])
  else { await page.mouse.move(x, y); await page.mouse.down() }
  await move(x, bar.y - 5) // and hold it there
  await expect(names).toHaveText([...rest, a], { timeout: 15_000 })
  await move(x, 5)
  await expect(names).toHaveText([a, ...rest], { timeout: 15_000 })
  await (touch ? send('touchEnd', []) : page.mouse.up())
  await expect(page.locator('.item.dragging')).toHaveCount(0)
  const scrolled = () => page.evaluate(() => window.scrollY)
  const at = await scrolled()
  await page.waitForTimeout(300)
  expect(await scrolled()).toBe(at)
})

test('a session that ended before midnight on a locked phone counts for that day', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 0, 6, 23, 50) })
  await page.addInitScript(seed([hold]))
  await page.goto('/#/play/hold')
  await expect(page.getByRole('heading', { name: 'Plank', level: 1 })).toBeVisible()
  await page.clock.fastForward('08:00:00')
  await expect(page.getByRole('heading', { name: 'Session complete' })).toBeVisible()
  await page.goto('/#/history')
  await expect(page.getByRole('heading', { name: 'Yesterday' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Today', exact: true })).toHaveCount(0)
})

test('screen readers hear new stepper values and import results', async ({ page }) => {
  await page.addInitScript(seed([hold]))
  await page.goto('/#/generate')
  const duration = page.getByRole('group', { name: 'duration', exact: true })
  await duration.getByRole('button', { name: 'Increase duration' }).click()
  await expect(duration.locator('[aria-live=polite]')).toHaveText('25 min')
  for (let i = 0; i < 4; i++) await duration.getByRole('button', { name: 'Decrease duration' }).click()
  await expect(duration.locator('[aria-live=polite]')).toHaveText('5 min')
  await expect(duration.getByRole('button', { name: 'Decrease duration' })).toBeDisabled()
  await page.goto('/#/')
  // The region has to be there before the message is.
  await expect(page.getByRole('heading', { name: 'Sessions', level: 1 })).toBeVisible()
  await expect(page.getByRole('status')).toBeAttached()
  await expect(page.getByRole('status')).toBeEmpty()
})

test('disabled icon buttons and menu options look disabled', async ({ page }) => {
  await page.addInitScript(seed([{ ...hold, items: [] }]))
  await page.goto('/')
  const start = page.getByRole('button', { name: 'Start Hold', exact: true })
  await expect(start).toBeDisabled()
  await expect(start).toHaveCSS('opacity', '0.4')
  await page.getByRole('button', { name: 'More for Hold' }).click()
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await page.getByRole('button', { name: 'Delete session' }).click()
  await page.getByRole('button', { name: 'Settings' }).click()
  await expect(page.getByRole('button', { name: 'Export' })).toHaveCSS('opacity', '0.4') // nothing to back up
})

test('the hidden-equipment note only counts exercises that match the search', async ({ page }) => {
  await page.goto('/#/library')
  const search = page.getByLabel('Search exercises')
  await search.fill('goblet')
  await expect(page.getByText('1 exercise hidden')).toBeVisible()
  await page.getByRole('button', { name: 'Show all', exact: true }).click()
  await expect(page.locator('.ex-card')).toHaveCount(1)
  const star = page.getByRole('button', { name: /^Mark .* as favourite$/ })
  await star.click()
  await expect(star).toHaveAttribute('aria-pressed', 'true') // the label stays: "remove …, pressed" said the opposite
  await search.fill('child')
  await expect(page.getByText('need equipment you have not selected')).toHaveCount(0)
})

test('the editor writes seconds the way the language does', async ({ page }) => {
  await page.addInitScript(seed([hold]))
  await page.addInitScript(() => localStorage.setItem('rw.lang.v1', 'nl'))
  await page.goto('/#/session/hold')
  await expect(page.locator('.rest-settings .stepper-val').first()).toHaveText('0 s')
})

test.describe('British browser', () => {
  test.use({ locale: 'en-GB' })
  test('shows history times on a 24-hour clock', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('rw.history.v1', JSON.stringify({ version: 1, entries: [
      { id: 'a', sessionId: 's', sessionName: 'Run prep', completedAt: new Date(2026, 0, 5, 18, 7).getTime(), durationSec: 60 },
    ] })))
    await page.goto('/#/history')
    await expect(page.getByText('18:07 · 1 min')).toBeVisible()
    await expect(page.getByRole('heading', { name: /^Monday,? 5 January 2026$/ })).toBeVisible()
  })
})
