// Turns screencast frames (which arrive only on change) into a constant-rate clip.
// Usage: node scripts/demo/cfr.mjs <filmDir>  → <filmDir>/site.mp4 and studio.mp4, timed from marks.json
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import ffmpeg from 'ffmpeg-static'

const dir = process.argv[2]
const { site, studio } = JSON.parse(readFileSync(join(dir, 'marks.json'), 'utf8'))

for (const [name, film] of [['site', site], ['studio', studio]]) {
  const { frames, end } = film
  const lines = ['ffconcat version 1.0']
  frames.forEach((f, i) => {
    const next = frames[i + 1]?.t ?? end
    lines.push(`file '${f.file}'`, `duration ${Math.max(0.001, next - f.t).toFixed(4)}`)
  })
  lines.push(`file '${frames.at(-1).file}'`)
  writeFileSync(join(dir, `${name}.txt`), lines.join('\n'))
  execFileSync(ffmpeg, ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', join(dir, `${name}.txt`), '-vf', 'fps=30,scale=1600:900:flags=lanczos,format=yuv420p', '-c:v', 'libx264', '-crf', '14', '-preset', 'slow', join(dir, `${name}.mp4`)])
  console.log(name, 'starts at', frames[0].t, 'frames', frames.length)
}
