/**
 * The FrameFlow project model. Quick Demo and the Advanced Editor are two views over
 * this exact structure; the preview renderer and the exporter both consume it.
 *
 * Time convention: every timestamp stored in a project (zooms, trims, cursor samples)
 * is in SOURCE seconds — seconds into the original media file. Trimming therefore
 * never moves zooms or cursor data relative to the footage they belong to.
 *
 * Space convention: cursor positions and zoom focus points are normalized to the
 * source video frame: (0,0) top-left, (1,1) bottom-right.
 */

/**
 * v1: FrameFlow 0.1. v2: FrameFlow 2.0 — adds `camera` (replacing `autoZoom`), cursor
 * treatments, Moment labels/disable flags, new style ids and frame shadow tint.
 * v3: adds `sound` (main track gain + extra tracks: microphone, imported audio).
 * Older files are migrated in `parseProject`; they are never regenerated or reset.
 */
export const PROJECT_FORMAT_VERSION = 3
export const PROJECT_FILE_EXTENSION = 'frameflow'

export type AspectRatio = '16:9' | '9:16' | '1:1' | '4:3'
/** 0.1 auto-zoom levels. Only read when migrating v1 files. */
export type LegacyAutoZoomLevel = 'off' | 'subtle' | 'dynamic'
/** How the automatic camera behaves. */
export type CameraFeel = 'still' | 'calm' | 'follow' | 'focus'
/** Art directions. 2.x and 0.1 ids remain valid so old projects keep their identity. */
export type StyleId = 'chalk' | 'graphite' | 'slate' | 'night' | 'signal'
export type Legacy2StyleId = 'studio' | 'editorial' | 'aura' | 'canvas' | 'midnight'
export type LegacyStyleId = 'clean' | 'minimal' | 'colorful'
export type StylePresetId = StyleId | Legacy2StyleId | LegacyStyleId | 'custom'
export type CursorEffect = 'natural' | 'halo' | 'spotlight' | 'pulse'
/** 'snappy' is the 0.1 exponential ease-out (kept for old projects); 'crisp' is its 2.0 successor. */
export type EasingId = 'smooth' | 'crisp' | 'snappy' | 'linear'
export type EditorMode = 'quick' | 'advanced'

export interface Point {
  x: number
  y: number
}

export type ZoomFocus = { mode: 'cursor' } | { mode: 'fixed'; x: number; y: number }

export interface ZoomEvent {
  id: string
  /** Source seconds where the zoom starts ramping in. */
  start: number
  /** Source seconds where the zoom has fully ramped out. */
  end: number
  /** Magnification at full zoom (1 = none). */
  scale: number
  focus: ZoomFocus
  easing: EasingId
  /** Seconds spent ramping in (and out). Clamped to half the event length at render time. */
  transition: number
  /** 'auto' events are regenerated when the camera feel changes; 'manual' ones never are. */
  origin: 'auto' | 'manual'
  /** Optional user name for the Moment this event represents (presentation only). */
  label?: string
  /** A disabled Moment is kept in the project but produces no camera movement. */
  disabled?: boolean
  /** On-screen caption shown during the Moment (frame space, does not zoom). */
  caption?: string
  captionPosition?: 'top' | 'bottom'
  /** Arrow pointing at this source point (normalized; follows the camera). */
  pointer?: Point
}

/** A removed section of the source, in source seconds. */
export interface TrimRange {
  id: string
  start: number
  end: number
}

export type Background =
  | { kind: 'preset'; presetId: string }
  | { kind: 'solid'; color: string }

export interface FrameStyle {
  /** Padding around the video as a fraction of the shorter output side (0 – 0.3). */
  padding: number
  /** Corner radius in output pixels at a 1080px reference short side. */
  radius: number
  /** Shadow strength 0 – 1. */
  shadow: number
  /** Inset of the video inside its padded area, 0.5 – 1. 1 = fill the available area. */
  scale: number
  /** Shadow colour (hex). Absent = black, the 0.1 behaviour. */
  shadowTint?: string
}

export interface CursorStyle {
  visible: boolean
  /** Multiplier for cursor size, 0.5 – 3. */
  size: number
  /** 0 = raw movement, 1 = very smooth. */
  smoothing: number
  /** Legacy 0.1 flag, kept in sync with `effect` ('pulse' ⇔ true) for older readers. */
  clickEffect: boolean
  effect: CursorEffect
  /** Strength of the cursor treatment, 0 – 1. */
  effectIntensity: number
}

export interface CameraSettings {
  feel: CameraFeel
  /** Multiplies the magnification of automatic Moments (0.5 – 1.5). */
  intensity: number
  /** Multiplies transition speed of automatic Moments (0.5 – 1.5; higher = quicker). */
  speed: number
  /** 0 = crisp (snappy easing), 1 = soft (smooth easing). */
  softness: number
  /** How lazily the camera follows the cursor, 0 – 1 (maps to 0.15 – 0.75 s). */
  followSmoothing: number
  /** Cursor movement (normalized) ignored before the camera starts to follow. */
  deadzone: number
  /** Shortest pan between chained Moments, seconds (0.7; migrated 0.1 projects keep 0.05). */
  minHandoff: number
}

/** An extra audio file mixed under the video (e.g. the microphone, or an imported voice-over). */
export interface SoundTrack {
  id: string
  kind: 'microphone' | 'imported'
  label: string
  /** Absolute path of the audio file; starts at source time 0 and is trimmed with the video. */
  path: string
  /** Linear gain, 0 – 2 (1 = as recorded). */
  gain: number
}

export interface SoundSettings {
  /** Gain of the recording's own audio track (system audio, or the microphone when alone). */
  mainGain: number
  tracks: SoundTrack[]
}

export interface ExportSettings {
  /** 'mp4' (H.264 + AAC) or an animated 'gif' (silent, looping). */
  format: 'mp4' | 'gif'
  /** Short side of the output in pixels (MP4). */
  resolution: 720 | 1080 | 1440 | 2160
  fps: 30 | 60
  quality: 'standard' | 'high'
  /** Width of a GIF in pixels. */
  gifWidth: 480 | 720 | 960
  gifFps: 10 | 15 | 20
}

export interface MediaInfo {
  /** Absolute path of the source video. */
  path: string
  width: number
  height: number
  /** Seconds. */
  duration: number
  hasAudio: boolean
  /** Absolute path to the cursor track JSON, if one was recorded. */
  cursorPath: string | null
  /** True when the system cursor is baked into the pixels (e.g. imported videos). */
  cursorEmbedded: boolean
}

export interface Project {
  version: number
  id: string
  name: string
  createdAt: string
  updatedAt: string
  /** The last editing surface used; purely a UI hint. */
  mode: EditorMode
  media: MediaInfo
  style: StylePresetId
  aspectRatio: AspectRatio
  background: Background
  frame: FrameStyle
  cursor: CursorStyle
  camera: CameraSettings
  sound: SoundSettings
  zooms: ZoomEvent[]
  trims: TrimRange[]
  export: ExportSettings
}

/** Recorded cursor telemetry, stored next to the recording as JSON. */
export interface CursorTrack {
  version: number
  /**
   * 'telemetry': pointer samples and clicks recorded by the desktop helper.
   * 'activity': no pointer data; `clicks` are on-screen changes found in the video (web app).
   */
  source?: 'telemetry' | 'activity'
  /** Samples sorted by t; t in source seconds, x/y normalized to the video frame. */
  samples: CursorSample[]
  clicks: ClickEvent[]
}

export interface CursorSample {
  t: number
  x: number
  y: number
}

export interface ClickEvent {
  t: number
  x: number
  y: number
  button: 'left' | 'right'
  /** 'change': found from on-screen activity rather than a recorded click. */
  kind?: 'click' | 'change'
}

export interface RecentProject {
  path: string
  name: string
  updatedAt: string
  duration: number
  thumbnail: string | null
  aspectRatio?: AspectRatio
  /** Computed when listing: the project's video can no longer be found. */
  mediaMissing?: boolean
}
