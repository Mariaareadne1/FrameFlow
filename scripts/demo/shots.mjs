/* global indexedDB */
// Screenshots of every studio surface with a real Meadow take, for design review.
// Usage: npm run dev:web, then node scripts/demo/shots.mjs <outDir>
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { launch, loadSite, openApp, openSite, recordTake, sleep } from './lib.mjs'

const out = process.argv[2] ?? 'test-results/shots'
mkdirSync(out, { recursive: true })
const site = await loadSite()
const context = await launch(join(out, '.profile'), { pointer: false, site })
try {
  const app = await openApp(context)
  await app.screenshot({ path: join(out, '01-home-empty.png') })
  await app.getByTestId('record-demo').click()
  await sleep(500)
  await app.screenshot({ path: join(out, '02-record.png') })
  await app.getByRole('button', { name: 'Projects' }).click()
  const page = await openSite(context, site)
  await recordTake(app, page, site)
  await sleep(2500)
  await app.screenshot({ path: join(out, '03-studio-moments.png') })
  const info = await app.evaluate(async () => {
    const db = await new Promise((res) => { const r = indexedDB.open('frameflow'); r.onsuccess = () => res(r.result) })
    const all = (store) => new Promise((res) => { const q = db.transaction(store).objectStore(store).getAll(); q.onsuccess = () => res(q.result) })
    const [rec] = await all('projects')
    const files = await all('files')
    const act = files.find((f) => f.type === 'application/json')
    return { media: rec.project.media, clicks: act ? JSON.parse(await act.text()).clicks : null }
  })
  const b64 = await app.evaluate(async (path) => {
    const db = await new Promise((res) => { const r = indexedDB.open('frameflow'); r.onsuccess = () => res(r.result) })
    const blob = await new Promise((res) => { const q = db.transaction('files').objectStore('files').get(path); q.onsuccess = () => res(q.result) })
    const buf = new Uint8Array(await blob.arrayBuffer()); let s = ''
    for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000))
    return btoa(s)
  }, info.media.path)
  writeFileSync(join(out, 'take.mp4'), Buffer.from(b64, 'base64'))
  console.log(JSON.stringify(info.media), JSON.stringify(info.clicks?.map((c) => [c.t.toFixed(2), c.x.toFixed(2), c.y.toFixed(2)])))
  const cards = app.locator('[data-testid^="moment-card-"]')
  console.log('moments', await cards.count(), await cards.allInnerTexts())
  if ((await cards.count()) > 1) {
    await cards.nth(1).click()
    await sleep(1800)
    await app.screenshot({ path: join(out, '04-moment-selected.png') })
  }
  for (const [i, name] of ['Design', 'Camera', 'Cursor', 'Sound', 'Timeline'].entries()) {
    await app.getByRole('navigation', { name: 'Studio sections' }).getByRole('button', { name }).click()
    await sleep(900)
    await app.screenshot({ path: join(out, `${String(5 + i).padStart(2, '0')}-${name.toLowerCase()}.png`) })
  }
  await app.getByTestId('open-export').click()
  await sleep(900)
  await app.screenshot({ path: join(out, '10-export.png') })
  await app.keyboard.press('Escape')
  await app.getByTestId('go-home').click()
  await sleep(1200)
  await app.screenshot({ path: join(out, '11-home-projects.png') })
} finally {
  await context.close()
}
