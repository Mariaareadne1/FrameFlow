import { BufferTarget, MediaStreamAudioTrackSource, MediaStreamVideoTrackSource, Mp4OutputFormat, Output, QUALITY_HIGH, canEncodeAudio, getFirstEncodableVideoCodec } from 'mediabunny'

/**
 * Browser screen recording: `getDisplayMedia` for the picture, Mediabunny + WebCodecs to
 * encode it straight into an MP4 (the same container the desktop helper writes), so the rest
 * of FrameFlow reads a web recording exactly like a desktop one.
 *
 * What the browser does not give a web page: where the pointer is or when it clicks inside
 * another tab, window or app. FrameFlow finds Moments from what changes on screen instead
 * (see media/activity.ts).
 */

export type Surface = 'browser' | 'window' | 'monitor' | 'unknown'

export interface WebRecording {
  blob: Blob
  width: number
  height: number
  hasAudio: boolean
  surface: Surface
}

export class CaptureCancelledError extends Error {
  constructor() {
    super('Screen sharing was not started.')
  }
}

const FRAME_RATE = 30
/** Large retina screens are scaled down by the browser to keep H.264 within its limits. */
const MAX_WIDTH = 2560
const MAX_HEIGHT = 1600

export function displayCaptureSupported(): boolean {
  return typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getDisplayMedia && typeof VideoEncoder !== 'undefined'
}

function even(n: number): number {
  return Math.max(2, Math.floor(n / 2) * 2)
}

/** Mixes the shared tab/system audio with the microphone into one track. */
function mixAudio(tracks: MediaStreamTrack[]): { track: MediaStreamTrack; close: () => void } {
  if (tracks.length === 1) return { track: tracks[0]!, close: () => undefined }
  const ctx = new AudioContext({ sampleRate: 48000 })
  const dest = ctx.createMediaStreamDestination()
  for (const t of tracks) ctx.createMediaStreamSource(new MediaStream([t])).connect(dest)
  return { track: dest.stream.getAudioTracks()[0]!, close: () => void ctx.close() }
}

export class DisplayRecorder {
  private output: Output | null = null
  private target = new BufferTarget()
  private closers: Array<() => void> = []
  private endedListeners: Array<() => void> = []
  private stopped = false

  private constructor(
    private readonly stream: MediaStream,
    private readonly extraStreams: MediaStream[],
    /** The microphone was requested but the browser refused it. */
    readonly microphoneDenied: boolean,
  ) {
    this.video.addEventListener('ended', () => {
      for (const l of this.endedListeners) l()
    })
  }

  /** Opens the browser's picker. Rejects with CaptureCancelledError if the person closes it. */
  static async request(options: { systemAudio: boolean; microphone: boolean }): Promise<DisplayRecorder> {
    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: FRAME_RATE, max: FRAME_RATE }, width: { max: MAX_WIDTH }, height: { max: MAX_HEIGHT } },
        audio: options.systemAudio,
        // Chrome-only hints; other browsers ignore them.
        ...({ selfBrowserSurface: 'exclude', surfaceSwitching: 'include', systemAudio: options.systemAudio ? 'include' : 'exclude', monitorTypeSurfaces: 'include' } as object),
      } as DisplayMediaStreamOptions)
    } catch (err) {
      if (err instanceof DOMException && (err.name === 'NotAllowedError' || err.name === 'AbortError')) throw new CaptureCancelledError()
      throw err
    }
    const extra: MediaStream[] = []
    let microphoneDenied = false
    if (options.microphone) {
      try {
        extra.push(await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }))
      } catch {
        // Recording continues without the microphone; the caller reports it.
        microphoneDenied = true
      }
    }
    return new DisplayRecorder(stream, extra, microphoneDenied)
  }

  get video(): MediaStreamVideoTrack {
    return this.stream.getVideoTracks()[0] as MediaStreamVideoTrack
  }

  get surface(): Surface {
    const s = (this.video.getSettings() as MediaTrackSettings & { displaySurface?: string }).displaySurface
    return s === 'browser' || s === 'window' || s === 'monitor' ? s : 'unknown'
  }

  /** Called when the person stops sharing from the browser's own bar. */
  onEnded(listener: () => void): void {
    this.endedListeners.push(listener)
  }

  size(): { width: number; height: number } {
    const s = this.video.getSettings()
    return { width: even(s.width ?? 1280), height: even(s.height ?? 720) }
  }

  async start(): Promise<void> {
    const { width, height } = this.size()
    const codec = await getFirstEncodableVideoCodec(['avc', 'vp9', 'av1'], { width, height })
    if (!codec) throw new Error('This browser cannot encode video. Try a recent version of Chrome, Edge or Safari.')
    const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: this.target })
    const videoSource = new MediaStreamVideoTrackSource(this.video, { codec, bitrate: QUALITY_HIGH, keyFrameInterval: 2, sizeChangeBehavior: 'contain' }, { frameRate: FRAME_RATE })
    output.addVideoTrack(videoSource, { frameRate: FRAME_RATE })
    const audioTracks = [...this.stream.getAudioTracks(), ...this.extraStreams.flatMap((s) => s.getAudioTracks())]
    if (audioTracks.length > 0 && (await canEncodeAudio('aac'))) {
      const mixed = mixAudio(audioTracks)
      this.closers.push(mixed.close)
      output.addAudioTrack(new MediaStreamAudioTrackSource(mixed.track as MediaStreamAudioTrack, { codec: 'aac', bitrate: 128_000 }))
    }
    this.output = output
    await output.start()
  }

  private release(): void {
    for (const t of this.stream.getTracks()) t.stop()
    for (const s of this.extraStreams) for (const t of s.getTracks()) t.stop()
    for (const c of this.closers) c()
    this.closers = []
  }

  async stop(): Promise<WebRecording> {
    if (this.stopped) throw new Error('This recording has already stopped.')
    this.stopped = true
    const output = this.output
    const { width, height } = this.size()
    const surface = this.surface
    this.release()
    if (!output) throw new Error('The recording never started.')
    await output.finalize()
    const buffer = this.target.buffer
    if (!buffer || buffer.byteLength === 0) throw new Error('The recording is empty.')
    return { blob: new Blob([buffer], { type: 'video/mp4' }), width, height, hasAudio: output.tracks.some((t) => t.type === 'audio'), surface }
  }

  async cancel(): Promise<void> {
    if (this.stopped) return
    this.stopped = true
    this.release()
    await this.output?.cancel().catch(() => undefined)
  }
}
