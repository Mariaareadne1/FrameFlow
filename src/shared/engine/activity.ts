import type { ClickEvent } from '../project'

/**
 * Moments from on-screen activity, for recordings without pointer telemetry (the web app).
 *
 * A browser page is never told where the pointer is in another tab or app, so the web
 * recorder cannot log clicks. What it can see is the picture. A click almost always changes
 * something near where it landed: a menu opens, a panel slides, a field fills. This finds
 * those changes in a small greyscale copy of the video and reports them as `change` events
 * that the ordinary automatic camera (engine/autoZoom.ts) turns into Moments.
 *
 * Regions that change all the time (a looping animation, a video playing in the page) are
 * learned and ignored, and whole-screen changes (scrolling, switching pages) are skipped,
 * because zooming into them would frame nothing in particular.
 */

export interface ActivityOptions {
  /** A pixel counts as changed above this difference (0–255). */
  threshold: number
  /** Smallest change worth a Moment, as a fraction of the frame (a moving pointer is smaller). */
  minArea: number
  /** Changes larger than this fraction of the frame are page-level and skipped. */
  maxArea: number
  /** A pixel that changed in more than this share of recent frames is "always moving". */
  busyLevel: number
  /** How quickly the always-moving map learns (per frame). */
  learnRate: number
  /** Seconds without fresh change before a new change counts as a new event. */
  quiet: number
}

export const DEFAULT_ACTIVITY: ActivityOptions = {
  threshold: 22,
  minArea: 0.0025,
  maxArea: 0.55,
  busyLevel: 0.3,
  learnRate: 0.12,
  quiet: 0.5,
}

export interface GrayFrame {
  /** Source seconds. */
  t: number
  /** width × height luminance values. */
  data: Uint8Array | Uint8ClampedArray
}

const GRID = 8

/** Centre of the densest neighbourhood of changed pixels, normalized to [0,1]². */
function focusOf(mask: Uint8Array, width: number, height: number): { x: number; y: number } {
  const gw = GRID
  const gh = Math.max(1, Math.round((GRID * height) / width))
  const cells = new Float64Array(gw * gh)
  const sx = new Float64Array(gw * gh)
  const sy = new Float64Array(gw * gh)
  for (let y = 0; y < height; y++) {
    const cy = Math.min(gh - 1, Math.floor((y / height) * gh))
    for (let x = 0; x < width; x++) {
      if (!mask[y * width + x]) continue
      const c = cy * gw + Math.min(gw - 1, Math.floor((x / width) * gw))
      cells[c]! += 1
      sx[c]! += x
      sy[c]! += y
    }
  }
  // Best 3×3 neighbourhood of cells.
  let best = -1
  let bestScore = -1
  for (let cy = 0; cy < gh; cy++) {
    for (let cx = 0; cx < gw; cx++) {
      let score = 0
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = cx + dx
        const ny = cy + dy
        if (nx >= 0 && ny >= 0 && nx < gw && ny < gh) score += cells[ny * gw + nx]! * (dx === 0 && dy === 0 ? 1.5 : 1)
      }
      if (score > bestScore) {
        bestScore = score
        best = cy * gw + cx
      }
    }
  }
  const bx = best % gw
  const by = Math.floor(best / gw)
  let n = 0
  let mx = 0
  let my = 0
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const nx = bx + dx
    const ny = by + dy
    if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue
    const c = ny * gw + nx
    n += cells[c]!
    mx += sx[c]!
    my += sy[c]!
  }
  if (n === 0) return { x: 0.5, y: 0.5 }
  return { x: (mx / n + 0.5) / width, y: (my / n + 0.5) / height }
}

/**
 * Finds the start of each burst of fresh, local change. Frames must be in time order and
 * share one size. Returns `change` events (left "clicks" for the automatic camera).
 */
export function detectActivity(frames: readonly GrayFrame[], width: number, height: number, options: Partial<ActivityOptions> = {}): ClickEvent[] {
  const o = { ...DEFAULT_ACTIVITY, ...options }
  const size = width * height
  const busy = new Float32Array(size)
  const mask = new Uint8Array(size)
  const events: ClickEvent[] = []
  let lastFreshAt = -Infinity
  let lastEvent: ClickEvent | null = null
  for (let i = 1; i < frames.length; i++) {
    const prev = frames[i - 1]!.data
    const cur = frames[i]!.data
    let fresh = 0
    let changedAll = 0
    for (let p = 0; p < size; p++) {
      const changed = Math.abs(cur[p]! - prev[p]!) > o.threshold
      if (changed) changedAll++
      const isFresh = changed && busy[p]! < o.busyLevel
      mask[p] = isFresh ? 1 : 0
      if (isFresh) fresh++
      busy[p] = busy[p]! + ((changed ? 1 : 0) - busy[p]!) * o.learnRate
    }
    const t = frames[i]!.t
    const area = fresh / size
    if (changedAll / size > o.maxArea) {
      // Scrolling or a new page: not a place to zoom. It also ends the current burst.
      lastFreshAt = t
      lastEvent = null
      continue
    }
    if (area < o.minArea) continue
    const at = focusOf(mask, width, height)
    const continuing = lastEvent && t - lastFreshAt <= o.quiet && Math.hypot(at.x - lastEvent.x, at.y - lastEvent.y) < 0.2
    lastFreshAt = t
    if (continuing) continue
    // The click came just before the first frame that shows its result.
    const prevT = frames[i - 1]!.t
    lastEvent = { t: Math.max(0, prevT), x: at.x, y: at.y, button: 'left', kind: 'change' }
    events.push(lastEvent)
  }
  return events
}
