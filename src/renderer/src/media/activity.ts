import { CanvasSink } from 'mediabunny'
import type { CursorTrack } from '@shared/project'
import { detectActivity, type GrayFrame } from '@shared/engine/activity'
import { openInput } from './source'

/** Analysis frames per second and width: enough to catch a menu opening, cheap to decode. */
const RATE = 6
const WIDTH = 240

/**
 * Builds an "activity" cursor track for a recording without pointer telemetry: no samples,
 * and one `change` event wherever something new happened on screen.
 */
export async function findActivity(path: string, onProgress?: (fraction: number) => void): Promise<CursorTrack> {
  const { input, close } = await openInput(path)
  try {
    const video = await input.getPrimaryVideoTrack()
    if (!video) throw new Error('The recording has no video track.')
    const duration = await input.computeDuration()
    const first = await video.getFirstTimestamp()
    const srcW = await video.getDisplayWidth()
    const srcH = await video.getDisplayHeight()
    const width = WIDTH
    const height = Math.max(2, Math.round((WIDTH * srcH) / Math.max(1, srcW)))
    const sink = new CanvasSink(video, { width, height, fit: 'fill', poolSize: 1 })
    const count = Math.max(2, Math.floor(duration * RATE))
    function* times() {
      for (let i = 0; i < count; i++) yield first + i / RATE
    }
    const frames: GrayFrame[] = []
    let i = 0
    for await (const wrapped of sink.canvasesAtTimestamps(times())) {
      const t = i / RATE
      i++
      if (!wrapped) continue
      const ctx = (wrapped.canvas as OffscreenCanvas | HTMLCanvasElement).getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null
      if (!ctx) continue
      const rgba = ctx.getImageData(0, 0, width, height).data
      const gray = new Uint8Array(width * height)
      for (let p = 0, q = 0; p < gray.length; p++, q += 4) gray[p] = (rgba[q]! * 54 + rgba[q + 1]! * 183 + rgba[q + 2]! * 19) >> 8
      frames.push({ t, data: gray })
      if (i % 12 === 0) onProgress?.(i / count)
    }
    onProgress?.(1)
    return { version: 1, source: 'activity', samples: [], clicks: detectActivity(frames, width, height) }
  } finally {
    await close()
  }
}
