/* global indexedDB */
// Films the demo: a real take of one of the sites in ./sites recorded through the web app, the
// studio work on it (Moments, a style change, the export) and the exported file itself.
// Usage: npm run dev:web, then node scripts/demo/film.mjs <outDir> [--site safescan]
// Writes <outDir>/site/*.jpg, <outDir>/studio/*.jpg, marks.json, take.mp4, export.mp4 and stills.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { VIEWPORT, clickEl, launch, loadSite, moveTo, openApp, openSite, recordTake, screencast, sleep } from './lib.mjs'

const out = process.argv[2] ?? 'test-results/film'
for (const d of ['site', 'studio']) rmSync(join(out, d), { recursive: true, force: true })
mkdirSync(out, { recursive: true })

const site = await loadSite()
const context = await launch(join(out, '.profile'), { pointer: true, site })
const marks = {}
const mark = (name) => (marks[name] = Date.now() / 1000)

async function readFile(app, path) {
  const b64 = await app.evaluate(async (p) => {
    const db = await new Promise((res) => { const r = indexedDB.open('frameflow'); r.onsuccess = () => res(r.result) })
    const blob = await new Promise((res) => { const q = db.transaction('files').objectStore('files').get(p); q.onsuccess = () => res(q.result) })
    const buf = new Uint8Array(await blob.arrayBuffer())
    let s = ''
    for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000))
    return btoa(s)
  }, path)
  return Buffer.from(b64, 'base64')
}

try {
  const app = await openApp(context)
  const page = await openSite(context, site)
  const siteCast = await screencast(page, join(out, 'site'))
  let siteFilm
  await recordTake(app, page, site, {
    beforeStop: async () => {
      siteFilm = await siteCast.stop()
    },
  })
  const studioCast = await screencast(app, join(out, 'studio'))
  mark('studio')
  await sleep(2200)

  const nav = app.getByRole('navigation', { name: 'Studio sections' })
  const cards = app.locator('[data-testid^="moment-card-"]')
  marks.moments = await cards.count()

  // Pick a Moment and watch the camera move to it.
  mark('select')
  await clickEl(app, cards.nth(1), 900)
  await sleep(1400)
  await clickEl(app, app.getByTestId('play-moment'), 700)
  mark('play')
  await sleep(3600)

  // Change the look.
  mark('design')
  await clickEl(app, nav.getByRole('button', { name: 'Design' }), 800)
  await sleep(900)
  await clickEl(app, app.getByTestId('style-preview-signal').locator('..'), 900)
  mark('signal')
  await sleep(2200)

  // Export.
  mark('export')
  await clickEl(app, app.getByTestId('open-export'), 900)
  await sleep(900)
  await clickEl(app, app.getByRole('radio', { name: '30 fps' }), 600)
  await sleep(300)
  const download = app.waitForEvent('download', { timeout: 240_000 })
  await clickEl(app, app.getByTestId('export-start'), 700)
  mark('exportStart')
  await moveTo(app, 1180, 760, 900)
  await app.getByTestId('export-done').waitFor({ timeout: 240_000 })
  mark('exportDone')
  await (await download).saveAs(join(out, 'export.mp4'))
  await sleep(1800)
  const studioFilm = await studioCast.stop()

  const media = await app.evaluate(async () => {
    const db = await new Promise((res) => { const r = indexedDB.open('frameflow'); r.onsuccess = () => res(r.result) })
    const [rec] = await new Promise((res) => { const q = db.transaction('projects').objectStore('projects').getAll(); q.onsuccess = () => res(q.result) })
    return { media: rec.project.media, zooms: rec.project.zooms.map((z) => [z.start, z.end]) }
  })
  writeFileSync(join(out, 'take.mp4'), await readFile(app, media.media.path))

  // A clean studio still: close the dialog, select a Moment, Design panel open.
  await app.keyboard.press('Escape')
  await sleep(600)
  await nav.getByRole('button', { name: 'Moments' }).click()
  await sleep(700)
  await cards.nth(1).click()
  await app.mouse.move(VIEWPORT.width - 4, VIEWPORT.height - 4)
  await sleep(1500)
  await app.screenshot({ path: join(out, 'studio-still.png') })

  writeFileSync(join(out, 'marks.json'), JSON.stringify({ marks, media, site: siteFilm, studio: studioFilm }, null, 1))
  console.log(JSON.stringify({ marks, zooms: media.zooms, siteFrames: siteFilm.frames.length, studioFrames: studioFilm.frames.length }))
} finally {
  await context.close()
}
