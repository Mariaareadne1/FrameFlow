/* global document */
// Portfolio and landing stills from what film.mjs captured.
// Usage: node scripts/demo/stills.mjs <filmDir> <outDir>
//  frameflow.webp         1440×900 studio, framed on the Graphite backdrop (reads on white and on dark)
//  frameflow-poster.webp  1280×720 first frame of frameflow.mp4
//  frameflow-demo-poster.webp  poster for the landing film
//  before.webp / after.webp  the same instant as recorded and as exported (landing page)
import { execFileSync } from 'node:child_process'
import { loadSite } from './lib.mjs'
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import ffmpeg from 'ffmpeg-static'
import { chromium } from 'playwright'

const [dir, outDir] = process.argv.slice(2).filter((a, i, all) => a !== '--site' && all[i - 1] !== '--site').map((p) => resolve(p))
const { beforeAfterAt } = await loadSite()
const run = (...args) => execFileSync(ffmpeg, ['-v', 'error', '-y', ...args])
const webp = (q) => ['-c:v', 'libwebp', '-quality', String(q), '-compression_level', '6']

const shot = readFileSync(join(dir, 'studio-still.png')).toString('base64')
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })
await page.setContent(`<!doctype html><style>
  html,body{margin:0;height:100%}
  body{display:grid;place-items:center;background:linear-gradient(180deg,#E2E5E8,#D1D5DA)}
  img{width:1296px;border-radius:12px;box-shadow:0 1px 2px rgba(20,22,25,.08),0 12px 40px rgba(20,22,25,.16);outline:1px solid rgba(20,22,25,.06)}
</style><img src="data:image/png;base64,${shot}">`)
await page.waitForFunction(() => document.images[0].complete)
await page.screenshot({ path: join(dir, 'studio-framed.png') })
await browser.close()

run('-i', join(dir, 'studio-framed.png'), '-vf', 'scale=1440:900:flags=lanczos', ...webp(90), join(outDir, 'frameflow.webp'))
run('-i', join(outDir, 'frameflow.mp4'), '-frames:v', '1', ...webp(88), join(outDir, 'frameflow-poster.webp'))
// The landing film fades in: its poster is the first fully visible frame.
run('-ss', '0.5', '-i', join(outDir, 'frameflow-demo.mp4'), '-frames:v', '1', ...webp(86), join(outDir, 'frameflow-demo-poster.webp'))
// Before and after: the same moment of the take, while the camera sits on a Moment.
run('-ss', String(beforeAfterAt), '-i', join(dir, 'take.mp4'), '-frames:v', '1', '-vf', 'scale=1280:-2:flags=lanczos', ...webp(86), join(outDir, 'before.webp'))
run('-ss', String(beforeAfterAt), '-i', join(dir, 'export.mp4'), '-frames:v', '1', '-vf', 'scale=1280:-2:flags=lanczos', ...webp(86), join(outDir, 'after.webp'))
console.log('stills written to', outDir)
