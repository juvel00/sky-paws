import { chromium } from 'playwright-core'
import { gameServer } from '../server.js'
import { mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'

mkdirSync('test-output', { recursive: true })
const server = gameServer(':memory:')
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
const url = 'http://127.0.0.1:' + server.address().port
let browser
try {
  browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    reducedMotion: 'reduce',
    hasTouch: true,
  })
  const errors = []
  page.on('pageerror', (error) => {
    errors.push(error)
    console.error(error)
  })
  page.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text())
  })
  await page.goto(url)
  await page.waitForSelector('#play:enabled', { timeout: 5000 })
  await page.evaluate(() => document.fonts.ready)
  for (const [width, height] of [
    [1440, 900],
    [1024, 768],
    [390, 844],
    [320, 640],
  ]) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(90)
    await page.screenshot({ path: 'test-output/' + width + '.png', fullPage: true })
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
  }

  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.getByRole('button', { name: 'Add name' }).tap()
  assert.equal(await page.inputValue('#name'), '')
  await page.tap('#editor .close')
  await page.tap('#play')
  const tapColor = await page.locator('canvas').evaluate((canvas) => {
    return getComputedStyle(canvas).webkitTapHighlightColor
  })
  assert.equal(tapColor, 'rgba(0, 0, 0, 0)', 'A flap should not highlight the game canvas')
  await page.waitForTimeout(400)
  await page.screenshot({ path: 'test-output/flight.png' })
  await page.tap('canvas')
  await page.locator('#again').waitFor({ timeout: 3000 })
  await page.screenshot({ path: 'test-output/over.png' })
  await page.click('#home')
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.click('#help')
  assert.equal(await page.locator('#guide').isVisible(), true)
  await page.click('.done')
  await page.getByRole('button', { name: 'Add name' }).click()
  await page.fill('#name', 'MangoCat')
  await page.click('form button')
  await page.waitForSelector('#editor', { state: 'hidden', timeout: 3000 })
  await page.click('#audio')
  assert.equal(await page.getAttribute('#audio', 'aria-label'), 'Enable sound')
  await page.keyboard.press('Space')
  await page.waitForSelector('#pause', { timeout: 1500 })
  await page.keyboard.press('p')
  assert.equal(await page.textContent('#message'), 'Paused')
  await page.click('#again')
  await page.waitForSelector('#pause', { timeout: 1500 })
  await page.keyboard.press('p')
  await page.click('#home')
  await page.click('#audio')
  await page.click('#full')
  await page.waitForSelector('#full[aria-label="Exit full screen"]', { timeout: 2000 })
  await page.click('#full')
  await page.waitForSelector('#full[aria-label="Full screen"]', { timeout: 2000 })
  await page.reload()
  await page.waitForSelector('#play:enabled')
  assert.equal(await page.textContent('#nickname'), 'MangoCat')
  await page.getByRole('button', { name: 'Edit name' }).click()
  assert.equal(await page.inputValue('#name'), 'MangoCat')
  await page.click('#editor .close')

  // Time the first gate with normal keyboard input, then let the flight end.
  for (let attempt = 0; attempt < 3; attempt++) {
    await page.keyboard.press('Space')
    await page.waitForSelector('#pause', { timeout: 1000 })
    await page.evaluate(async () => {
      const began = performance.now()
      for (let i = 1; i <= 4; i++) {
        await new Promise((done) => setTimeout(done, began + i * 570 - performance.now()))
        if (document.querySelector('#pause').hidden) break
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowUp' }))
      }
    })
    await page.waitForSelector('#again', { timeout: 3000 })
    if (Number(await page.textContent('#last')) > 0) break
    await page.waitForTimeout(400)
  }
  await page.waitForSelector('li.mine', { timeout: 3000 })
  assert.equal(await page.textContent('#rank'), '1')
  await page.waitForTimeout(400)
  await page.screenshot({ path: 'test-output/scored.png' })
  await page.click('#again')
  await page.waitForSelector('#pause', { timeout: 1000 })
  await page.reload()
  await page.waitForSelector('li.mine', { timeout: 3000 })
  assert.equal(await page.textContent('#best span'), await page.textContent('#personal'))
  assert.deepEqual(errors, [])
  console.log(
    'Passed responsive layouts, touch, audio toggle, controls, dialogs, fullscreen, scoring, retry and reload.',
  )
} finally {
  await browser?.close()
  server.close()
}
