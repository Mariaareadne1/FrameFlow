// Edits the demo film and the portfolio cut from what film.mjs and cfr.mjs captured.
// Usage: node scripts/demo/cut.mjs <filmDir> <outDir>
import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import ffmpeg from 'ffmpeg-static'

const [dir, outDir] = process.argv.slice(2)
mkdirSync(outDir, { recursive: true })
const SRC = { site: join(dir, 'site.mp4'), studio: join(dir, 'studio.mp4'), export: join(dir, 'export.mp4') }

/** Segments: [source, from, to, speed]. Times are seconds in that source. */
const FILM = [
  ['site', 7.6, 17.4, 2], // recording a tab of Meadow: the sheep are drawn, nothing points at them
  ['studio', 0.3, 3.8, 1], // the studio opens with a Moment for each change
  ['studio', 9.8, 12.8, 1], // a Moment plays: the camera moves to the new sheep
  ['studio', 13.6, 16.05, 1.6], // open Design
  ['studio', 16.35, 21.0, 1.4], // → Signal
  ['studio', 21.6, 27.6, 1.6], // Export
  ['studio', 72.7, 74.3, 1], // done
  ['export', 10.8, 16.8, 1], // the exported film
]
const PORTFOLIO = [
  ['export', 10.8, 16.3, 1],
  ['studio', 0.3, 3.3, 1],
  ['studio', 9.8, 12.3, 1],
  ['studio', 18.2, 21.0, 1.2],
]

function render(segments, { width, height, out, fade = 0.4 }) {
  const inputs = [...new Set(segments.map((s) => s[0]))]
  const args = ['-v', 'error', '-y']
  for (const name of inputs) args.push('-i', SRC[name])
  const parts = segments.map(([name, from, to, speed], i) => {
    const input = inputs.indexOf(name)
    return `[${input}:v]trim=${from}:${to},setpts=(PTS-STARTPTS)/${speed},fps=30,scale=${width}:${height}:flags=lanczos,setsar=1[s${i}]`
  })
  const total = segments.reduce((sum, [, from, to, speed]) => sum + (to - from) / speed, 0)
  const graph = [
    ...parts,
    `${segments.map((_, i) => `[s${i}]`).join('')}concat=n=${segments.length}:v=1:a=0${fade ? `,fade=t=in:st=0:d=${fade},fade=t=out:st=${(total - fade).toFixed(3)}:d=${fade}` : ''},format=yuv420p[v]`,
  ].join(';')
  args.push('-filter_complex', graph, '-map', '[v]', '-an', '-c:v', 'libx264', '-crf', '18', '-preset', 'slow', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out)
  execFileSync(ffmpeg, args)
  console.log(out, total.toFixed(1), 's')
}

render(FILM, { width: 1600, height: 900, out: join(outDir, 'frameflow-demo.mp4') })
// The portfolio cut loops and opens on the finished frame, which is also its poster: no fades.
render(PORTFOLIO, { width: 1280, height: 720, out: join(outDir, 'frameflow.mp4'), fade: 0 })
