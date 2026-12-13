import type { AppInfo, CaptureEvent, FrameFlowAPI, OpenedProject, RecordingResult, StartRecordingOptions } from '@shared/ipc'
import type { Project, RecentProject } from '@shared/project'
import { parseProject } from '@shared/projectModel'
import { FILES, PROJECTS, idbAll, idbDelete, idbGet, idbKeys, idbPut } from './idb'
import { CaptureCancelledError, DisplayRecorder, displayCaptureSupported } from './recorder'

/**
 * The browser implementation of the FrameFlow API. The React studio, camera engine and
 * exporter call the same `window.frameflow` surface as on the desktop; here "paths" are
 * virtual keys into IndexedDB (`/ff/<folder>/<file>`), media plays from blob URLs, and
 * exports end as a download.
 */

interface ProjectRecord {
  project: Project
  thumbnail: string | null
  updatedAt: string
}

const ROOT = '/ff'
const listeners = new Set<(e: CaptureEvent) => void>()
const urls = new Map<string, string>()
const readHandles = new Map<number, Blob>()
const exports = new Map<number, { path: string; parts: Array<{ position: number; data: Uint8Array }> }>()
const finishedExports = new Map<string, Blob>()
let nextHandle = 1

function emit(e: CaptureEvent): void {
  for (const l of listeners) l(e)
}

function newFolder(): string {
  const id = crypto.randomUUID().slice(0, 8)
  const d = new Date()
  const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${id}`
  return `${ROOT}/${stamp}`
}

function folderOf(path: string): string {
  return path.slice(0, path.lastIndexOf('/'))
}

function safeName(name: string): string {
  return name.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'FrameFlow'
}

async function getBlob(path: string): Promise<Blob> {
  const blob = await idbGet<Blob>(FILES, path)
  if (!blob) throw new Error('This file is no longer in your browser’s storage.')
  return blob
}

function cacheUrl(path: string, blob: Blob): string {
  const existing = urls.get(path)
  if (existing) return existing
  const url = URL.createObjectURL(blob)
  urls.set(path, url)
  return url
}

async function warmUrl(path: string): Promise<boolean> {
  if (urls.has(path)) return true
  const blob = await idbGet<Blob>(FILES, path)
  if (!blob) return false
  cacheUrl(path, blob)
  return true
}

async function putFile(path: string, blob: Blob): Promise<void> {
  await idbPut(FILES, path, blob)
  cacheUrl(path, blob)
  // Ask once for storage that the browser won't evict under pressure. Harmless if refused.
  void navigator.storage?.persist?.().catch(() => false)
}

function pickFile(accept: string): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = accept
    input.addEventListener('change', () => resolve(input.files?.[0] ?? null), { once: true })
    input.addEventListener('cancel', () => resolve(null), { once: true })
    input.click()
  })
}

async function importFile(accept: string): Promise<string | null> {
  const file = await pickFile(accept)
  if (!file) return null
  const path = `${newFolder()}/${safeName(file.name)}`
  await putFile(path, file)
  return path
}

function download(blob: Blob, path: string): void {
  const a = document.createElement('a')
  const url = URL.createObjectURL(blob)
  a.href = url
  a.download = path.split('/').pop() ?? 'FrameFlow.mp4'
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

// ---- Recording ----

let recorder: DisplayRecorder | null = null
let phase: 'idle' | 'countdown' | 'recording' | 'stopping' = 'idle'
let ticker: number | null = null
let startedAt = 0
const baseTitle = typeof document !== 'undefined' ? document.title : 'FrameFlow'

function clearTicker(): void {
  if (ticker !== null) window.clearInterval(ticker)
  ticker = null
  document.title = baseTitle
}

async function beginCapture(options: StartRecordingOptions): Promise<void> {
  if (phase !== 'idle') throw new Error('A recording is already in progress.')
  if (!displayCaptureSupported()) throw new Error('This browser can’t record the screen. Use a recent Chrome, Edge or Safari on a computer.')
  let rec: DisplayRecorder
  try {
    rec = await DisplayRecorder.request({ systemAudio: options.systemAudio, microphone: options.microphone })
  } catch (err) {
    if (err instanceof CaptureCancelledError) {
      emit({ type: 'cancelled' })
      return
    }
    throw err
  }
  recorder = rec
  rec.onEnded(() => {
    if (recorder === rec) void stopCapture()
  })
  if (rec.microphoneDenied) emit({ type: 'error', code: 'microphone', message: 'The microphone wasn’t allowed, so this take is recording without it.' })
  phase = 'countdown'
  for (let remaining = Math.max(0, Math.round(options.countdown)); remaining > 0; remaining--) {
    emit({ type: 'countdown', remaining })
    await new Promise((r) => setTimeout(r, 1000))
    if (recorder !== rec || phase !== 'countdown') return
  }
  await rec.start()
  phase = 'recording'
  startedAt = performance.now()
  const { width, height } = rec.size()
  emit({ type: 'started', width, height })
  ticker = window.setInterval(() => {
    const seconds = (performance.now() - startedAt) / 1000
    document.title = `● ${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')} · FrameFlow`
    emit({ type: 'progress', seconds })
  }, 250)
}

async function stopCapture(): Promise<void> {
  const rec = recorder
  if (!rec) return
  if (phase === 'countdown') return cancelCapture()
  if (phase !== 'recording') return
  phase = 'stopping'
  clearTicker()
  emit({ type: 'stopping' })
  try {
    const recording = await rec.stop()
    const folder = newFolder()
    const videoPath = `${folder}/recording.mp4`
    await putFile(videoPath, recording.blob)
    // Moments come from on-screen activity: the browser does not report the pointer.
    const { findActivity } = await import('../renderer/src/media/activity')
    const track = await findActivity(videoPath)
    const cursorPath = `${folder}/activity.json`
    await putFile(cursorPath, new Blob([JSON.stringify(track)], { type: 'application/json' }))
    const result: RecordingResult = {
      folder,
      videoPath,
      cursorPath,
      duration: (performance.now() - startedAt) / 1000,
      width: recording.width,
      height: recording.height,
      hasAudio: recording.hasAudio,
      hasSystemAudio: recording.hasAudio,
      microphonePath: null,
    }
    emit({ type: 'stopped', result })
  } catch (err) {
    emit({ type: 'error', code: 'record', message: err instanceof Error ? err.message : String(err) })
  } finally {
    recorder = null
    phase = 'idle'
  }
}

async function cancelCapture(): Promise<void> {
  const rec = recorder
  recorder = null
  phase = 'idle'
  clearTicker()
  await rec?.cancel()
  emit({ type: 'cancelled' })
}

// ---- Projects ----

async function readProject(path: string): Promise<ProjectRecord> {
  const rec = await idbGet<ProjectRecord>(PROJECTS, path)
  if (!rec) throw new Error('This project is no longer in your browser’s storage.')
  return rec
}

async function readJson(path: string): Promise<unknown> {
  return JSON.parse(await (await getBlob(path)).text()) as unknown
}

export const webApi: FrameFlowAPI = {
  app: {
    info: async (): Promise<AppInfo> => ({ version: __FRAMEFLOW_VERSION__, platform: 'web' as NodeJS.Platform, isTest: false, libraryPath: 'This browser' }),
    // On the web the closest thing to "show the file" is downloading it again.
    revealInFinder: async (path) => {
      const blob = finishedExports.get(path)
      if (blob) download(blob, path)
    },
  },
  capture: {
    permission: async () => (displayCaptureSupported() ? 'granted' : 'unsupported'),
    openPermissionSettings: async () => undefined,
    listSources: async () => [],
    start: beginCapture,
    stop: stopCapture,
    cancel: cancelCapture,
    onEvent: (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  },
  media: {
    url: (path) => urls.get(path) ?? '',
    open: async (path) => {
      const blob = await getBlob(path)
      const handle = nextHandle++
      readHandles.set(handle, blob)
      return { handle, size: blob.size }
    },
    read: async (handle, start, end) => {
      const blob = readHandles.get(handle)
      if (!blob) throw new Error('This file was closed.')
      return new Uint8Array(await blob.slice(start, end).arrayBuffer())
    },
    close: async (handle) => {
      readHandles.delete(handle)
    },
    chooseVideo: () => importFile('video/mp4,video/quicktime,video/webm,.mp4,.mov,.m4v,.webm'),
    chooseAudio: () => importFile('audio/*,.m4a,.mp3,.wav,.aac'),
    exists: async (path) => (await idbGet<Blob>(FILES, path)) !== undefined,
  },
  project: {
    createPath: async (_name, folder) => `${folder ?? newFolder()}/project.frameflow`,
    save: async (path, project, thumbnail) => {
      const clean = parseProject(project)
      const prev = await idbGet<ProjectRecord>(PROJECTS, path)
      await idbPut(PROJECTS, path, { project: clean, thumbnail: thumbnail ?? prev?.thumbnail ?? null, updatedAt: new Date().toISOString() } satisfies ProjectRecord)
    },
    saveAs: async (project) => {
      download(new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' }), `${safeName(project.name)}.frameflow`)
      return null
    },
    open: async (path): Promise<OpenedProject> => {
      const rec = await readProject(path)
      const project = parseProject(rec.project)
      const mediaMissing = !(await warmUrl(project.media.path))
      for (const t of project.sound.tracks) await warmUrl(t.path)
      const cursor = project.media.cursorPath ? await readJson(project.media.cursorPath).catch(() => null) : null
      return { path, project, mediaMissing, cursor }
    },
    chooseAndOpen: async () => null,
    recent: async (): Promise<RecentProject[]> => {
      const all = await idbAll<ProjectRecord>(PROJECTS)
      const files = new Set(await idbKeys(FILES))
      return all
        .map(({ key, value }) => ({
          path: key,
          name: value.project.name,
          updatedAt: value.updatedAt,
          duration: value.project.media.duration,
          thumbnail: value.thumbnail,
          aspectRatio: value.project.aspectRatio,
          mediaMissing: !files.has(value.project.media.path),
        }))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    },
    // On the web, "forget" deletes: nothing else holds the files.
    forget: async (path) => {
      const folder = folderOf(path)
      await idbDelete(PROJECTS, path)
      const projects = await idbKeys(PROJECTS)
      if (projects.some((p) => folderOf(p) === folder)) return
      for (const key of await idbKeys(FILES)) {
        if (folderOf(key) !== folder) continue
        await idbDelete(FILES, key)
        const url = urls.get(key)
        if (url) URL.revokeObjectURL(url)
        urls.delete(key)
      }
    },
    rename: async (path, name) => {
      const rec = await readProject(path)
      await idbPut(PROJECTS, path, { ...rec, project: { ...rec.project, name } })
    },
    reveal: async () => undefined,
    readCursor: (path) => readJson(path),
  },
  export: {
    chooseDestination: async (name, format = 'mp4') => `/downloads/${safeName(name)}.${format}`,
    begin: async (path) => {
      const handle = nextHandle++
      exports.set(handle, { path, parts: [] })
      return handle
    },
    write: async (handle, position, data) => {
      const job = exports.get(handle)
      if (!job) throw new Error('This export was closed.')
      job.parts.push({ position, data: data.slice() })
    },
    finish: async (handle) => {
      const job = exports.get(handle)
      if (!job) throw new Error('This export was closed.')
      exports.delete(handle)
      const size = job.parts.reduce((m, p) => Math.max(m, p.position + p.data.byteLength), 0)
      const bytes = new Uint8Array(size)
      for (const p of job.parts) bytes.set(p.data, p.position)
      const blob = new Blob([bytes], { type: job.path.endsWith('.gif') ? 'image/gif' : 'video/mp4' })
      finishedExports.set(job.path, blob)
      download(blob, job.path)
    },
    abort: async (handle) => {
      exports.delete(handle)
    },
  },
}

export function installWebApi(): void {
  window.frameflow = webApi
}
