/* global document, indexedDB, innerWidth, innerHeight, outerWidth, outerHeight */
// Shared helpers for the scripted demo sessions (studio screenshots and the demo film).
// They drive the real web app at localhost:5199 in a headed Chromium and record a real site.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright'

export const APP = process.env.FRAMEFLOW_URL ?? 'http://localhost:5199'
export const VIEWPORT = { width: 1600, height: 900 }

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/**
 * A pointer drawn into FrameFlow's own pages so screencasts show where the hand is. Not part of
 * FrameFlow, and never added to the recorded site: a tab recording shows no pointer.
 */
const POINTER = `(() => {
  if (window.__ffPointer || !location.href.startsWith(${JSON.stringify(APP)})) return; window.__ffPointer = true
  const add = () => {
    const el = document.createElement('div')
    el.style.cssText = 'position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;transform:translate(-100px,-100px);will-change:transform'
    el.innerHTML = '<svg width="22" height="28" viewBox="0 0 22 28"><path d="M2 2v20.5l5.6-5.3 3.6 8.3 3.7-1.6-3.6-8.1H19z" fill="#141619" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>'
    const ring = document.createElement('div')
    ring.style.cssText = 'position:fixed;left:0;top:0;width:28px;height:28px;margin:-14px 0 0 -14px;border-radius:50%;border:2px solid rgba(20,22,25,.55);z-index:2147483646;pointer-events:none;opacity:0;transition:opacity .35s,transform .35s;transform:scale(.4)'
    document.documentElement.append(ring, el)
    addEventListener('pointermove', (e) => { el.style.transform = 'translate(' + (e.clientX - 2) + 'px,' + (e.clientY - 2) + 'px)' }, true)
    addEventListener('pointerdown', (e) => {
      ring.style.left = e.clientX + 'px'; ring.style.top = e.clientY + 'px'
      ring.style.transition = 'none'; ring.style.opacity = '1'; ring.style.transform = 'scale(.4)'
      requestAnimationFrame(() => { ring.style.transition = 'opacity .45s, transform .45s'; ring.style.opacity = '0'; ring.style.transform = 'scale(1.3)' })
    }, true)
  }
  if (document.documentElement) add(); else addEventListener('DOMContentLoaded', add)
})()`

/** The site a take records, from `--site <name>` (scripts/demo/sites/<name>.mjs). Meadow by default. */
export async function loadSite(argv = process.argv) {
  const i = argv.indexOf('--site')
  const name = i > 0 ? argv[i + 1] : 'meadow'
  return (await import(`./sites/${name}.mjs`)).default
}

export async function launch(profileDir, { pointer = true, site } = {}) {
  // A fresh profile every run: Meadow keeps its sheep in storage between visits.
  rmSync(profileDir, { recursive: true, force: true })
  const context = await chromium.launchPersistentContext(profileDir, {
    headless: false,
    viewport: null,
    acceptDownloads: true,
    args: [`--auto-select-tab-capture-source-by-title=${site.title}`, `--window-size=${VIEWPORT.width},${VIEWPORT.height + 90}`],
  })
  if (pointer) await context.addInitScript(POINTER)
  await fitWindow(context.pages()[0] ?? (await context.newPage()))
  return context
}

/**
 * Tab capture records the real window, not Playwright's emulated viewport: size the window so
 * its content area is exactly VIEWPORT, or the take gets a band of empty page.
 */
async function fitWindow(page) {
  const cdp = await page.context().newCDPSession(page)
  const { windowId } = await cdp.send('Browser.getWindowForTarget')
  await cdp.send('Emulation.clearDeviceMetricsOverride')
  for (let i = 0; i < 3; i++) {
    const { outerW, outerH, innerW, innerH } = await page.evaluate(() => ({ outerW: outerWidth, outerH: outerHeight, innerW: innerWidth, innerH: innerHeight }))
    if (innerW === VIEWPORT.width && innerH === VIEWPORT.height) break
    await cdp.send('Browser.setWindowBounds', { windowId, bounds: { width: outerW + VIEWPORT.width - innerW, height: outerH + VIEWPORT.height - innerH } })
    await sleep(300)
  }
}

/** Moves like a hand: eased, slightly curved, never teleporting. */
const last = new WeakMap()
export async function moveTo(page, x, y, ms = 650) {
  const from = last.get(page) ?? { x: VIEWPORT.width * 0.55, y: VIEWPORT.height * 0.62 }
  const steps = Math.max(8, Math.round(ms / 16))
  const bend = (Math.random() - 0.5) * 0.18
  for (let i = 1; i <= steps; i++) {
    const t = i / steps
    const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
    const nx = from.x + (x - from.x) * e - (y - from.y) * bend * Math.sin(Math.PI * t)
    const ny = from.y + (y - from.y) * e + (x - from.x) * bend * Math.sin(Math.PI * t)
    await page.mouse.move(nx, ny)
    await sleep(ms / steps)
  }
  last.set(page, { x, y })
}

export async function clickAt(page, x, y, ms) {
  await moveTo(page, x, y, ms)
  await sleep(120)
  await page.mouse.down()
  await sleep(70)
  await page.mouse.up()
}

export async function clickEl(page, locator, ms) {
  const box = await locator.boundingBox()
  if (!box) throw new Error('element not visible')
  await clickAt(page, box.x + box.width / 2, box.y + box.height / 2, ms)
}

/** A woolly loop: Meadow turns it into a sheep where it was drawn. */
export async function drawSheep(page, cx, cy, size = 1) {
  const pts = []
  for (let i = 0; i <= 44; i++) {
    const a = (i / 44) * Math.PI * 2
    const r = (30 + 6 * Math.sin(a * 7)) * size
    pts.push([cx + Math.cos(a) * r * 1.3, cy + Math.sin(a) * r])
  }
  await moveTo(page, pts[0][0], pts[0][1], 700)
  await page.mouse.down()
  for (const [x, y] of pts) {
    await page.mouse.move(x, y, { steps: 2 })
    await sleep(14)
  }
  await page.mouse.up()
  last.set(page, { x: pts.at(-1)[0], y: pts.at(-1)[1] })
}

/** Opens the app with saved preferences and no projects from earlier runs. */
export async function openApp(context, prefs = {}) {
  const app = await context.newPage()
  for (const p of context.pages()) if (p !== app) await p.close()
  await app.goto(`${APP}/app/`)
  await app.evaluate(async (p) => {
    localStorage.setItem('frameflow.prefs.v3', JSON.stringify({ style: 'graphite', camera: 'calm', cursor: 'halo', countdown: 0, ...p }))
    await new Promise((res) => { const r = indexedDB.deleteDatabase('frameflow'); r.onsuccess = r.onerror = r.onblocked = () => res() })
  }, prefs)
  await app.reload()
  return app
}

export async function openSite(context, site) {
  const page = await context.newPage()
  await page.goto(site.url)
  await page.waitForFunction((t) => document.title.includes(t), site.title)
  await site.warmUp(page)
  return page
}

/** Records a take of the site through FrameFlow, then stops and waits for the studio. */
export async function recordTake(app, page, site, { beforeStop } = {}) {
  await app.bringToFront()
  await clickEl(app, app.getByTestId('record-demo'))
  await sleep(700)
  await clickEl(app, app.getByTestId('start-recording'))
  try {
    await app.getByTestId('stop-recording').waitFor({ timeout: 20_000 })
  } catch (err) {
    await app.screenshot({ path: 'test-results/record-failed.png' })
    throw err
  }
  await page.bringToFront()
  await sleep(1200)
  await site.perform(page)
  await beforeStop?.()
  await app.bringToFront()
  await sleep(500)
  await clickEl(app, app.getByTestId('stop-recording'))
  await app.getByTestId('studio').waitFor({ timeout: 90_000 })
}

/** Films a page through Chrome's screencast. Frames arrive only when something changes. */
export async function screencast(page, dir) {
  mkdirSync(dir, { recursive: true })
  const cdp = await page.context().newCDPSession(page)
  const frames = []
  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    const file = join(dir, `${String(frames.length).padStart(5, '0')}.jpg`)
    writeFileSync(file, Buffer.from(data, 'base64'))
    frames.push({ file, t: metadata.timestamp })
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {})
  })
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: VIEWPORT.width, maxHeight: VIEWPORT.height })
  return {
    now: () => Date.now() / 1000,
    async stop() {
      await cdp.send('Page.stopScreencast').catch(() => {})
      return { frames, end: Date.now() / 1000 }
    },
  }
}
