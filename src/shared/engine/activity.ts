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
  minArea: 0.0012,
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

/** Columns of the region grid; rows follow the frame's aspect ratio. */
const GRID = 16
/** Fresh pixels a grid cell needs before it counts as active. */
const CELL_MIN = 3

interface Region {
  cells: number[]
  area: number
  x: number
  y: number
}

/** Groups active cells into 8-connected regions with their pixel-weighted centre. */
function regionsOf(active: Uint8Array, counts: Float64Array, sx: Float64Array, sy: Float64Array, gw: number, gh: number): Region[] {
  const seen = new Uint8Array(active.length)
  const regions: Region[] = []
  for (let start = 0; start < active.length; start++) {
    if (!active[start] || seen[start]) continue
    const stack = [start]
    seen[start] = 1
    const cells: number[] = []
    let area = 0
    let mx = 0
    let my = 0
    while (stack.length) {
      const c = stack.pop()!
      cells.push(c)
      area += counts[c]!
      mx += sx[c]!
      my += sy[c]!
      const cx = c % gw
      const cy = Math.floor(c / gw)
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = cx + dx
        const ny = cy + dy
        if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue
        const n = ny * gw + nx
        if (active[n] && !seen[n]) {
          seen[n] = 1
          stack.push(n)
        }
      }
    }
    regions.push({ cells, area, x: mx / Math.max(1, area), y: my / Math.max(1, area) })
  }
  return regions
}

/**
 * Finds the start of each burst of fresh, local change. Frames must be in time order and
 * share one size. Returns `change` events (left "clicks" for the automatic camera).
 *
 * The frame is split into a grid. A region of neighbouring active cells starts a new event
 * only if none of its cells, or the cells around them, changed in the last `quiet` seconds,
 * so something still moving elsewhere (or a sheep walking on from where it appeared) never
 * hides or repeats an event.
 */
export function detectActivity(frames: readonly GrayFrame[], width: number, height: number, options: Partial<ActivityOptions> = {}): ClickEvent[] {
  const o = { ...DEFAULT_ACTIVITY, ...options }
  const size = width * height
  const gw = GRID
  const gh = Math.max(1, Math.round((GRID * height) / width))
  const cellOf = new Int32Array(size)
  for (let y = 0; y < height; y++) {
    const cy = Math.min(gh - 1, Math.floor((y / height) * gh))
    for (let x = 0; x < width; x++) cellOf[y * width + x] = cy * gw + Math.min(gw - 1, Math.floor((x / width) * gw))
  }
  const busy = new Float32Array(size)
  // When a cell last took part in a change big enough to be a Moment.
  const lastActive = new Float64Array(gw * gh).fill(-Infinity)
  // Any activity at all, and when the current burst of it began (an event is timed from there).
  const lastSeen = new Float64Array(gw * gh).fill(-Infinity)
  const burstStart = new Float64Array(gw * gh).fill(-Infinity)
  const counts = new Float64Array(gw * gh)
  const sx = new Float64Array(gw * gh)
  const sy = new Float64Array(gw * gh)
  const active = new Uint8Array(gw * gh)
  const events: ClickEvent[] = []
  for (let i = 1; i < frames.length; i++) {
    const prev = frames[i - 1]!.data
    const cur = frames[i]!.data
    const t = frames[i]!.t
    counts.fill(0)
    sx.fill(0)
    sy.fill(0)
    let changedAll = 0
    for (let p = 0; p < size; p++) {
      const changed = Math.abs(cur[p]! - prev[p]!) > o.threshold
      if (changed) {
        changedAll++
        if (busy[p]! < o.busyLevel) {
          const c = cellOf[p]!
          counts[c]! += 1
          sx[c]! += p % width
          sy[c]! += Math.floor(p / width)
        }
      }
      busy[p] = busy[p]! + ((changed ? 1 : 0) - busy[p]!) * o.learnRate
    }
    if (changedAll / size > o.maxArea) {
      // Scrolling or a new page: not a place to zoom, and it resets what counts as new.
      lastActive.fill(t)
      continue
    }
    const prevT = frames[i - 1]!.t
    for (let c = 0; c < active.length; c++) {
      active[c] = counts[c]! >= CELL_MIN ? 1 : 0
      if (counts[c]! > 0) {
        if (t - lastSeen[c]! > o.quiet) burstStart[c] = prevT
        lastSeen[c] = t
      }
    }
    for (const region of regionsOf(active, counts, sx, sy, gw, gh)) {
      if (region.area / size < o.minArea) continue
      const recent = region.cells.some((c) => {
        const cx = c % gw
        const cy = Math.floor(c / gw)
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const nx = cx + dx
          const ny = cy + dy
          if (nx >= 0 && ny >= 0 && nx < gw && ny < gh && t - lastActive[ny * gw + nx]! <= o.quiet) return true
        }
        return false
      })
      for (const c of region.cells) lastActive[c] = t
      if (recent) continue
      // The click came just before the first frame of the burst that shows its result.
      const start = Math.min(...region.cells.map((c) => burstStart[c]!))
      events.push({ t: Math.max(0, Number.isFinite(start) ? start : prevT), x: (region.x + 0.5) / width, y: (region.y + 0.5) / height, button: 'left', kind: 'change' })
    }
  }
  return events.sort((a, b) => a.t - b.t)
}
