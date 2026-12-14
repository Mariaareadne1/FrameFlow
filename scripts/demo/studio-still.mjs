/* global document */
// Retakes the 1440×900-ready studio still from the project film.mjs left in <filmDir>/.profile,
// with the playhead on the site's `stillAt` (a frame that reads), Moments open, Moment 02 selected.
// Usage: npm run dev:web, then node scripts/demo/studio-still.mjs <filmDir> [--site safescan]
import { chromium } from 'playwright'
import { join } from 'node:path'
import { APP, VIEWPORT, loadSite, sleep } from './lib.mjs'

const [dir] = process.argv.slice(2).filter((a, i, all) => a !== '--site' && all[i - 1] !== '--site')
const site = await loadSite()
const context = await chromium.launchPersistentContext(join(dir, '.profile'), { headless: false, viewport: VIEWPORT })
try {
  const app = context.pages()[0] ?? (await context.newPage())
  await app.goto(`${APP}/app/`)
  await app.getByTestId('project-card').first().getByRole('button', { name: /^Open / }).click()
  await app.getByTestId('studio').waitFor()
  await sleep(1500)
  await app.getByRole('navigation', { name: 'Studio sections' }).getByRole('button', { name: 'Moments' }).click()
  await app.locator('[data-testid^="moment-card-"]').nth(1).click()
  await sleep(800)
  // Seek: the scrubber spans the output duration, read from the end timecode.
  const bar = await app.getByTestId('scrubber').boundingBox()
  const total = await app.evaluate(() => {
    const t = [...document.querySelectorAll('[data-testid="timecode"] ~ span, [data-testid="timecode"]')].map((e) => e.textContent ?? '')
    const last = t.at(-1)?.match(/(\d+):(\d+(?:\.\d+)?)/)
    return last ? Number(last[1]) * 60 + Number(last[2]) : 0
  })
  if (!bar || !total) throw new Error('could not find the scrubber or the duration')
  await app.mouse.click(bar.x + (bar.width * site.stillAt) / total, bar.y + bar.height / 2)
  await app.mouse.move(VIEWPORT.width - 4, VIEWPORT.height - 4)
  await sleep(1500)
  await app.screenshot({ path: join(dir, 'studio-still.png') })
  console.log('studio still at', site.stillAt, 's of', total)
} finally {
  await context.close()
}
