import { useEffect, useState } from 'react'
import { AppWindow, ArrowLeft, Mic, Monitor, PanelTop, Square, Volume2 } from 'lucide-react'
import { clsx } from 'clsx'
import type { CaptureEvent } from '@shared/ipc'
import { useApp } from '../state/appStore'
import { errorMessage, formatTime } from '../lib/format'
import { Button, Segmented, Spinner } from '../components/ui'
import { ConfirmDialog } from '../components/Modal'

type Phase = { name: 'idle' } | { name: 'picking' } | { name: 'countdown'; remaining: number } | { name: 'recording'; seconds: number } | { name: 'stopping' }

const SURFACES = [
  { icon: PanelTop, title: 'A browser tab', body: 'The cleanest picture. The pointer is not drawn, so the camera does the pointing.' },
  { icon: AppWindow, title: 'A window', body: 'Any app window. Your pointer stays in the picture as you see it.' },
  { icon: Monitor, title: 'The whole screen', body: 'Everything on one display, pointer included.' },
] as const

/** Corner marks of a viewfinder, the one recurring detail of the FrameFlow interface. */
export function Viewfinder({ className }: { className?: string }) {
  const corner = 'absolute h-3 w-3 border-ink-3'
  return (
    <div aria-hidden className={clsx('pointer-events-none absolute inset-0', className)}>
      <span className={clsx(corner, 'left-0 top-0 border-l border-t')} />
      <span className={clsx(corner, 'right-0 top-0 border-r border-t')} />
      <span className={clsx(corner, 'bottom-0 left-0 border-b border-l')} />
      <span className={clsx(corner, 'bottom-0 right-0 border-b border-r')} />
    </div>
  )
}

/** The browser version of the record screen: the browser's own picker chooses the source. */
export function WebRecord() {
  const navigate = useApp((s) => s.navigate)
  const toast = useApp((s) => s.toast)
  const prefs = useApp((s) => s.prefs)
  const setPrefs = useApp((s) => s.setPrefs)
  const [phase, setPhase] = useState<Phase>({ name: 'idle' })
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  const [supported, setSupported] = useState(true)

  useEffect(() => {
    window.frameflow.capture.permission().then((p) => setSupported(p === 'granted'), () => setSupported(false))
    return window.frameflow.capture.onEvent((e: CaptureEvent) => {
      if (e.type === 'countdown') setPhase({ name: 'countdown', remaining: e.remaining })
      else if (e.type === 'started') setPhase({ name: 'recording', seconds: 0 })
      else if (e.type === 'progress') setPhase({ name: 'recording', seconds: e.seconds })
      else if (e.type === 'stopping') setPhase({ name: 'stopping' })
      else if (e.type === 'cancelled') setPhase({ name: 'idle' })
      else if (e.type === 'error' && e.code !== 'microphone') setPhase({ name: 'idle' })
    })
  }, [])

  const start = async () => {
    setPhase({ name: 'picking' })
    try {
      await window.frameflow.capture.start({ source: { type: 'display', id: 0 }, microphone: prefs.microphone, systemAudio: prefs.systemAudio, countdown: prefs.countdown })
    } catch (err) {
      toast('error', errorMessage(err))
      setPhase({ name: 'idle' })
    }
  }

  const active = phase.name === 'countdown' || phase.name === 'recording' || phase.name === 'stopping'

  return (
    <div className="flex h-full flex-col bg-paper" data-testid="record-setup">
      <header className="flex h-14 shrink-0 items-center gap-3 px-6">
        <Button variant="ghost" disabled={active} onClick={() => navigate({ name: 'home' })}>
          <ArrowLeft size={16} strokeWidth={1.5} /> Projects
        </Button>
      </header>

      {active ? (
        <div className="ff-fade flex flex-1 flex-col items-center justify-center gap-8" data-testid="recording-status">
          {phase.name === 'countdown' && (
            <>
              <div className="font-mono text-[128px] leading-none tabular-nums text-ink">{phase.remaining}</div>
              <p className="text-[15px] text-ink-2">Recording starts in a moment. Switch to what you’re showing</p>
            </>
          )}
          {phase.name === 'recording' && (
            <>
              <div className="relative px-12 py-8">
                <Viewfinder />
                <div className="flex items-center gap-4">
                  <span className="ff-pulse h-3 w-3 rounded-full bg-accent" aria-hidden />
                  <span className="font-mono text-[64px] leading-none tabular-nums">{formatTime(phase.seconds)}</span>
                </div>
              </div>
              <p className="max-w-[440px] text-center text-[14px] leading-relaxed text-ink-2">
                Recording. Click deliberately and let each result settle for a beat, so FrameFlow can find the Moment. Stop here or from the browser’s sharing bar
              </p>
            </>
          )}
          {phase.name === 'stopping' && (
            <div className="flex items-center gap-3 text-[14px] text-ink-2">
              <Spinner /> Saving the take and finding Moments
            </div>
          )}
          {phase.name !== 'stopping' && (
            <div className="flex gap-2">
              <Button variant="primary" size="lg" data-testid="stop-recording" onClick={() => void window.frameflow.capture.stop()}>
                <Square size={12} fill="currentColor" /> {phase.name === 'countdown' ? 'Cancel' : 'Stop recording'}
              </Button>
              {phase.name === 'recording' && (
                <Button variant="ghost" size="lg" onClick={() => setConfirmDiscard(true)}>
                  Discard
                </Button>
              )}
            </div>
          )}
          <ConfirmDialog
            open={confirmDiscard && phase.name === 'recording'}
            title="Discard this take?"
            body="The recording so far will be deleted. This can’t be undone."
            confirmLabel="Discard recording"
            danger
            onCancel={() => setConfirmDiscard(false)}
            onConfirm={() => {
              setConfirmDiscard(false)
              void window.frameflow.capture.cancel()
            }}
          />
        </div>
      ) : (
        <div className="mx-auto flex min-h-0 w-full max-w-[1120px] flex-1 gap-8 overflow-y-auto px-8 pb-12 pt-4">
          <div className="flex min-w-0 flex-1 flex-col">
            <h1 className="font-display text-[36px] leading-[1.1]">Record a take</h1>
            <p className="mt-2 max-w-[560px] text-[15px] leading-relaxed text-ink-2">
              Your browser asks what to share. Pick one of these, then use your product as you normally would.
            </p>
            <ul className="mt-8 grid grid-cols-3 gap-4">
              {SURFACES.map(({ icon: Icon, title, body }) => (
                <li key={title} className="rounded-[var(--radius-card)] border border-line-soft bg-surface p-5">
                  <Icon size={18} strokeWidth={1.5} className="text-ink-2" />
                  <div className="mt-4 text-[14px] font-medium">{title}</div>
                  <p className="mt-1 text-[13px] leading-relaxed text-ink-2">{body}</p>
                </li>
              ))}
            </ul>
            <section className="mt-8 max-w-[640px] border-l-2 border-accent pl-4" data-testid="web-capture-note">
              <h2 className="text-[14px] font-medium">What a web page can and can’t see</h2>
              <p className="mt-2 text-[13px] leading-relaxed text-ink-2">
                The browser shares the picture, not your pointer. It never tells a web page where you moved or clicked in another tab or app. So FrameFlow finds Moments from what changes on screen: a menu opening, a panel sliding in, a field filling. Each one is labelled “Change at 0:08” and you can move, add or remove them in the studio.
              </p>
              <p className="mt-2 text-[13px] leading-relaxed text-ink-2">
                Recordings stay in this browser. Nothing is uploaded. For a styled cursor that glides between exact clicks, use the macOS app.
              </p>
            </section>
          </div>

          <aside className="flex w-[300px] shrink-0 flex-col rounded-[var(--radius-sheet)] border border-line-soft bg-surface p-6">
            <div className="text-[13px] text-ink-2">Sound</div>
            <div className="mt-2 grid grid-cols-2 gap-2" role="group" aria-label="Sound">
              {(
                [
                  { key: 'systemAudio', label: 'Tab or system audio', icon: Volume2 },
                  { key: 'microphone', label: 'Microphone', icon: Mic },
                ] as const
              ).map((o) => {
                const on = prefs[o.key]
                return (
                  <button
                    key={o.key}
                    role="switch"
                    aria-checked={on}
                    aria-label={o.label}
                    data-testid={`sound-${o.key}`}
                    onClick={() => setPrefs({ [o.key]: !on })}
                    className={clsx('rounded-[var(--radius-control)] border p-3 text-left transition-colors', on ? 'border-ink bg-ink text-paper' : 'border-line-soft bg-sunk text-ink hover:bg-sunk-2')}
                  >
                    <o.icon size={16} strokeWidth={1.5} />
                    <div className="mt-2 text-[13px] leading-tight">{o.label}</div>
                    <div className={clsx('mt-1 text-[12px]', on ? 'text-paper/70' : 'text-ink-3')}>{on ? 'On' : 'Off'}</div>
                  </button>
                )
              })}
            </div>
            <div className="mt-6 text-[13px] text-ink-2">Countdown</div>
            <Segmented
              className="mt-2"
              label="Countdown"
              value={String(prefs.countdown)}
              onChange={(v) => setPrefs({ countdown: Number(v) })}
              options={[{ value: '0', label: 'None' }, { value: '3', label: '3 s' }, { value: '5', label: '5 s' }]}
            />
            <div className="mt-auto pt-10">
              {supported ? (
                <Button variant="primary" size="lg" className="w-full" data-testid="start-recording" disabled={phase.name === 'picking'} onClick={() => void start()}>
                  {phase.name === 'picking' ? <Spinner size={14} /> : <span className="h-2.5 w-2.5 rounded-full bg-accent" aria-hidden />}
                  Choose what to share
                </Button>
              ) : (
                <p className="text-[13px] leading-relaxed text-alert-ink" data-testid="capture-unsupported">
                  This browser can’t record the screen. Use a recent Chrome, Edge or Safari on a computer, or import a video from Projects.
                </p>
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  )
}
