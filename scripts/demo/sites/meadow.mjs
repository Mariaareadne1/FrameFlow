// Meadow (https://meadow-interactive.vercel.app): a drawn loop becomes a sheep where it was drawn.
import { drawSheep, sleep } from '../lib.mjs'

export default {
  url: 'https://meadow-interactive.vercel.app',
  title: 'Meadow',
  async warmUp(page) {
    await sleep(4500) // the meadow fades in
    // Meadow hides its "Draw a sheep." heading after the first sheep; get that out of the way.
    await drawSheep(page, 470, 300, 0.8)
    await sleep(2500)
  },
  // Three sheep in three places, a pause after each so the change settles.
  async perform(page) {
    await drawSheep(page, 560, 430)
    await sleep(2600)
    await drawSheep(page, 1000, 300, 0.9)
    await sleep(2600)
    await drawSheep(page, 860, 620, 1.05)
    await sleep(2800)
  },
  /** Seconds into the take for the before/after stills: the camera sits on a Moment. */
  beforeAfterAt: 12.6,
  /** Seconds into the take for studio-still.mjs. */
  stillAt: 12.6,
  // Edit points in this take (film.mjs + cfr.mjs output), found from 1 s contact sheets.
  cut: {
    film: [
      ['site', 7.6, 17.4, 2], // recording a tab of Meadow: the sheep are drawn, nothing points at them
      ['studio', 0.3, 3.8, 1], // the studio opens with a Moment for each change
      ['studio', 9.8, 12.8, 1], // a Moment plays: the camera moves to the new sheep
      ['studio', 13.6, 16.05, 1.6], // open Design
      ['studio', 16.35, 21.0, 1.4], // → Signal
      ['studio', 21.6, 27.6, 1.6], // Export
      ['studio', 72.7, 74.3, 1], // done
      ['export', 10.8, 16.8, 1], // the exported film
    ],
    portfolio: [
      ['export', 10.8, 16.3, 1],
      ['studio', 0.3, 3.3, 1],
      ['studio', 9.8, 12.3, 1],
      ['studio', 18.2, 21.0, 1.2],
    ],
  },
}
