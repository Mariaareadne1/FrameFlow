// Edits the demo film and the portfolio cut from what film.mjs and cfr.mjs captured.
// Usage: node scripts/demo/cut.mjs <filmDir> <outDir> [--site safescan]
import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import ffmpeg from 'ffmpeg-static'
import { loadSite } from './lib.mjs'

const [dir, outDir] = process.argv.slice(2).filter((a, i, all) => a !== '--site' && all[i - 1] !== '--site')
mkdirSync(outDir, { recursive: true })
const SRC = { site: join(dir, 'site.mp4'), studio: join(dir, 'studio.mp4'), export: join(dir, 'export.mp4') }

// Segments come from the site module: { film, portfolio }, each a list of
// [source, from, to, speed], times in seconds in that source.
const { cut } = await loadSite()
const FILM = cut.film
const PORTFOLIO = cut.portfolio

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
