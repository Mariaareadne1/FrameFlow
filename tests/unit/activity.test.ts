import { describe, expect, it } from 'vitest'
import { detectActivity, type GrayFrame } from '../../src/shared/engine/activity'
import { generateAutoZooms } from '../../src/shared/engine/autoZoom'
import { parseCursorTrack } from '../../src/shared/engine/cursor'
import { momentViews } from '../../src/shared/moments'

const W = 64
const H = 36

function frame(t: number, paint?: (x: number, y: number) => number | null): GrayFrame {
  const data = new Uint8Array(W * H).fill(240)
  if (paint) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const v = paint(x, y)
    if (v !== null) data[y * W + x] = v
  }
  return { t, data }
}

const box = (x0: number, y0: number, x1: number, y1: number, v = 20) => (x: number, y: number) => (x >= x0 && x < x1 && y >= y0 && y < y1 ? v : null)

describe('detectActivity', () => {
  it('reports a local change near where it happened', () => {
    const frames = [frame(0), frame(0.2), frame(0.4), frame(0.6, box(48, 4, 60, 12)), frame(0.8, box(48, 4, 60, 12)), frame(1.0, box(48, 4, 60, 12))]
    const events = detectActivity(frames, W, H)
    expect(events).toHaveLength(1)
    expect(events[0]!.kind).toBe('change')
    expect(events[0]!.t).toBeCloseTo(0.4)
    expect(events[0]!.x).toBeGreaterThan(0.7)
    expect(events[0]!.y).toBeLessThan(0.4)
  })

  it('ignores a moving pointer at the real analysis size', () => {
    // 240×135 is the analysis size; a 16×22 px pointer on a 1600 px wide screen is about 3×4 px.
    const w = 240
    const h = 135
    const frames = Array.from({ length: 30 }, (_, i) => {
      const data = new Uint8Array(w * h).fill(240)
      const px = 20 + i * 5
      for (let y = 60; y < 64; y++) for (let x = px; x < px + 3; x++) data[y * w + x] = 10
      return { t: i * 0.2, data }
    })
    expect(detectActivity(frames, w, h)).toEqual([])
  })

  it('ignores whole-screen changes such as scrolling', () => {
    const frames = [frame(0), frame(0.2, (x, y) => ((x + y) % 5 ? 30 : null)), frame(0.4)]
    expect(detectActivity(frames, W, H)).toEqual([])
  })

  it('learns a region that is always animating and still sees a new change elsewhere', () => {
    const frames: GrayFrame[] = []
    for (let i = 0; i < 40; i++) {
      const blink = i % 2 === 0 ? box(0, 0, 16, 16, 0) : null
      const panel = i >= 30 ? box(40, 20, 60, 34) : null
      frames.push(frame(i * 0.2, (x, y) => panel?.(x, y) ?? blink?.(x, y) ?? null))
    }
    const events = detectActivity(frames, W, H)
    const late = events.filter((e) => e.t > 5)
    expect(late).toHaveLength(1)
    expect(late[0]!.x).toBeGreaterThan(0.6)
    expect(events.filter((e) => e.t > 2 && e.t < 5)).toEqual([])
  })

  it('sees a new change while something keeps moving elsewhere', () => {
    // A small sprite wanders on the left the whole time; a panel opens on the right at 3 s.
    const frames: GrayFrame[] = []
    for (let i = 0; i < 25; i++) {
      const sx = 4 + (i % 6) * 2
      const sprite = box(sx, 16, sx + 5, 21)
      const panel = i >= 15 ? box(44, 6, 58, 18) : null
      frames.push(frame(i * 0.2, (x, y) => panel?.(x, y) ?? sprite(x, y)))
    }
    const events = detectActivity(frames, W, H)
    const right = events.filter((e) => e.x > 0.6)
    expect(right).toHaveLength(1)
    expect(right[0]!.t).toBeCloseTo(2.8)
    // The wandering sprite is one event, not one per step.
    expect(events.filter((e) => e.x < 0.4).length).toBeLessThanOrEqual(1)
  })

  it('separates two changes in different places', () => {
    const frames = [frame(0), frame(0.2, box(2, 2, 12, 10)), frame(0.4, box(2, 2, 12, 10)), frame(2.0, (x, y) => box(2, 2, 12, 10)(x, y) ?? box(50, 26, 62, 34)(x, y))]
    expect(detectActivity(frames, W, H)).toHaveLength(2)
  })
})

describe('activity tracks', () => {
  const raw = { version: 1, source: 'activity', samples: [], clicks: [{ t: 2, x: 0.8, y: 0.2, button: 'left', kind: 'change' }] }

  it('survive parsing', () => {
    const track = parseCursorTrack(raw)!
    expect(track.source).toBe('activity')
    expect(track.clicks[0]!.kind).toBe('change')
  })

  it('produce fixed-framing Moments even with the follow feel', () => {
    const track = parseCursorTrack(raw)!
    for (const feel of ['calm', 'follow', 'focus'] as const) {
      const zooms = generateAutoZooms(track, 10, feel)
      expect(zooms).toHaveLength(1)
      expect(zooms[0]!.focus.mode).toBe('fixed')
    }
  })

  it('are labelled as changes, not clicks', () => {
    const track = parseCursorTrack(raw)!
    const zooms = generateAutoZooms(track, 10, 'calm')
    expect(momentViews(zooms, track.clicks, [], 10)[0]!.subtitle).toBe('Change at 0:02')
  })
})
