// SafeScan (https://safescan-ten.vercel.app/app/): paste a link, get a verdict and its reasons.
// A Flutter app drawn on a canvas, so it is driven by position (viewport 1600×900).
import { clickAt, moveTo, sleep } from '../lib.mjs'

const FIELD = [800, 584]
const BACK = [26, 26]

async function check(page, url) {
  await clickAt(page, ...FIELD, 800)
  await sleep(350)
  await page.keyboard.type(url, { delay: 70 })
  await sleep(450)
  await page.keyboard.press('Enter')
}

export default {
  url: 'https://safescan-ten.vercel.app/app/',
  title: 'SafeScan',
  async warmUp(page) {
    await sleep(3000)
    await clickAt(page, 1550, 26, 600) // Skip the onboarding
    await sleep(1500)
  },
  async perform(page) {
    await check(page, 'paypa1.com/account/verify')
    await sleep(5200) // analysing, then the Dangerous verdict
    await moveTo(page, 800, 600, 500)
    for (let i = 0; i < 6; i++) {
      await page.mouse.wheel(0, 110)
      await sleep(60)
    }
    await sleep(2800) // the reasons
    await clickAt(page, ...BACK, 900) // back home ("Scan another" opens the camera)
    await sleep(1600)
    await check(page, 'github.com')
    await sleep(5600) // a safe verdict, for contrast
  },
  /** Seconds into the take for the before/after stills: the camera sits on a Moment. */
  beforeAfterAt: 10.2,
  /** Seconds into the take for studio-still.mjs. */
  stillAt: 10.4,
  // Edit points in this take (film.mjs + cfr.mjs output), found from 1 s contact sheets.
  cut: {
    film: [
      ['site', 6.0, 16.4, 2], // a lookalike PayPal link: analysing, Dangerous, the reasons
      ['site', 20.2, 25.6, 2], // back, github.com: Safe
      ['studio', 0.3, 3.8, 1], // the studio opens with a Moment for each change
      ['studio', 9.6, 12.0, 1], // a Moment plays: the camera moves to the verdict
      ['studio', 12.0, 16.0, 1.6], // open Design
      ['studio', 16.0, 19.4, 1.4], // → Signal
      ['studio', 19.6, 30.4, 2.4], // Export, the progress
      ['export', 9.2, 12.2, 1], // the exported film: Dangerous, up close
      ['export', 21.8, 24.6, 1], // and Safe
    ],
    portfolio: [
      ['export', 9.7, 12.4, 1],
      ['export', 21.9, 24.6, 1],
      ['studio', 0.3, 3.3, 1],
      ['studio', 10.0, 12.0, 1],
      ['studio', 16.0, 19.0, 1.2],
    ],
  },
}
