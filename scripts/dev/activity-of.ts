// Runs the change detector on a video file, the same way the web app does (6 fps, 240 px grey).
// Usage: npx vite-node scripts/dev/activity-of.ts <video.mp4>
import { execFileSync } from 'node:child_process'
import ffmpeg from 'ffmpeg-static'
import { detectActivity, type GrayFrame } from '../../src/shared/engine/activity'

const file = process.argv[2]
if (!file) throw new Error('usage: activity-of <video>')
const W = 240
const H = 135
const raw = execFileSync(ffmpeg as unknown as string, ['-v', 'error', '-i', file, '-vf', `fps=6,scale=${W}:${H}`, '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { maxBuffer: 1 << 30 })
const frames: GrayFrame[] = []
for (let i = 0; (i + 1) * W * H <= raw.length; i++) frames.push({ t: i / 6, data: raw.subarray(i * W * H, (i + 1) * W * H) })
for (const e of detectActivity(frames, W, H)) console.log(e.t.toFixed(2), e.x.toFixed(2), e.y.toFixed(2))
