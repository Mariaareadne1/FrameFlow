import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'

const TARGET = readFileSync(join(process.cwd(), 'tests/demo-app/index.html'), 'utf8').replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, '')

async function openTarget(page: Page): Promise<Page> {
  const target = await page.context().newPage()
  await target.setContent(TARGET)
  await expect(target).toHaveTitle('FrameFlow Demo Target')
  return target
}

test('records a tab, finds Moments from on-screen changes, and exports an MP4', async ({ page }) => {
  const problems: string[] = []
  page.on('pageerror', (e) => problems.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(m.text())
  })
  await page.goto('/app/')
  await page.evaluate(() => localStorage.setItem('frameflow.prefs.v3', JSON.stringify({ style: 'graphite', camera: 'calm', cursor: 'halo', countdown: 0 })))
  await page.reload()
  const target = await openTarget(page)
  await page.bringToFront()

  await page.getByTestId('record-demo').click()
  await expect(page.getByTestId('web-capture-note')).toContainText('not your pointer')
  await page.getByTestId('start-recording').click()
  await expect(page.getByTestId('recording-status')).toContainText('Recording', { timeout: 15_000 })

  // Use the target page: open a menu, type, press a button — each changes one area.
  await target.bringToFront()
  await target.waitForTimeout(1500)
  await target.click('#menuBtn')
  await target.waitForTimeout(2200)
  await target.click('#menuBtn')
  await target.waitForTimeout(1500)
  await target.locator('input').first().fill('Quarterly numbers')
  await target.waitForTimeout(2200)
  await target.locator('button.primary').first().click()
  await target.waitForTimeout(2500)

  await page.bringToFront()
  await page.getByTestId('stop-recording').click()
  await expect(page.getByTestId('studio')).toBeVisible({ timeout: 60_000 })

  const changes = await page.evaluate(async () => {
    const db: IDBDatabase = await new Promise((res, rej) => {
      const r = indexedDB.open('frameflow')
      r.onsuccess = () => res(r.result)
      r.onerror = () => rej(r.error)
    })
    const keys: string[] = await new Promise((res) => {
      const req = db.transaction('files').objectStore('files').getAllKeys()
      req.onsuccess = () => res(req.result.map(String))
    })
    const key = keys.find((k) => k.endsWith('activity.json'))!
    const blob: Blob = await new Promise((res) => {
      const req = db.transaction('files').objectStore('files').get(key)
      req.onsuccess = () => res(req.result)
    })
    return JSON.parse(await blob.text()) as { source: string; clicks: Array<{ t: number; x: number; y: number }> }
  })
  expect(changes.source).toBe('activity')
  // Menu open, menu close, typing, button press.
  expect(changes.clicks.length).toBeGreaterThanOrEqual(3)
  const moments = page.locator('[data-testid^="moment-card-"]')
  await expect.poll(() => moments.count(), { timeout: 20_000 }).toBeGreaterThanOrEqual(1)
  await expect(moments.first()).toContainText('Change at')

  // The project is in browser storage and appears in Projects.
  const stored = await page.evaluate(async () => {
    const db: IDBDatabase = await new Promise((res, rej) => {
      const r = indexedDB.open('frameflow')
      r.onsuccess = () => res(r.result)
      r.onerror = () => rej(r.error)
    })
    return new Promise<number>((res) => {
      const req = db.transaction('projects').objectStore('projects').count()
      req.onsuccess = () => res(req.result)
    })
  })
  expect(stored).toBe(1)

  // Export a short 720p MP4 as a download.
  await page.getByTestId('open-export').click()
  await page.getByRole('radio', { name: '720p' }).click()
  const downloading = page.waitForEvent('download', { timeout: 120_000 })
  await page.getByTestId('export-start').click()
  const download = await downloading
  expect(download.suggestedFilename()).toMatch(/\.mp4$/)
  const path = await download.path()
  const bytes = readFileSync(path!)
  expect(bytes.subarray(4, 8).toString('latin1')).toBe('ftyp')
  expect(bytes.byteLength).toBeGreaterThan(50_000)
  await expect(page.getByTestId('export-done')).toBeVisible()
  // Nothing was blocked by the Content-Security-Policy, and nothing threw.
  expect(problems).toEqual([])
  await target.close()
})

test('the landing page plays the film and leads to the app', async ({ page }) => {
  const problems: string[] = []
  page.on('pageerror', (e) => problems.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(m.text())
  })
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Turn a screen recording into a product film')
  await expect.poll(() => page.locator('.film video').evaluate((v: HTMLVideoElement) => v.readyState)).toBeGreaterThanOrEqual(2)
  for (const img of await page.locator('.pair img').all()) {
    await img.scrollIntoViewIfNeeded()
    await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBe(1280)
  }
  await page.getByTestId('try-it-now').click()
  await expect(page).toHaveURL(/\/app\/?$/)
  await expect(page.getByTestId('record-demo')).toBeVisible()
  expect(problems).toEqual([])
})
