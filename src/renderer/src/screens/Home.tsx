import { useCallback, useEffect, useState } from 'react'
import { Ellipsis, FileWarning, FolderOpen, Pencil, Plus, Settings, Trash2, Upload, X } from 'lucide-react'
import { clsx } from 'clsx'
import type { RecentProject } from '@shared/project'
import { useApp } from '../state/appStore'
import { useEditor } from '../state/editorStore'
import { useStudio } from '../state/studioStore'
import { openProjectAt, projectFromImport } from '../lib/projectFlow'
import { errorMessage, formatDate, formatTime } from '../lib/format'
import { Wordmark } from '../components/Logo'
import { Badge, Button, EmptyState, IconButton, Menu, Spinner } from '../components/ui'
import { ConfirmDialog } from '../components/Modal'
import { IS_WEB } from '../lib/runtime'

function enterStudio(): void {
  const project = useEditor.getState().project
  useStudio.getState().reset(project?.mode === 'advanced' ? 'timeline' : 'moments')
  useApp.getState().navigate({ name: 'studio' })
}

function ProjectCard({ project, busy, onOpen, onChanged }: { project: RecentProject; busy: boolean; onOpen: () => void; onChanged: () => void }) {
  const toast = useApp((s) => s.toast)
  const [renaming, setRenaming] = useState(false)
  const [name, setName] = useState(project.name)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const portrait = project.aspectRatio === '9:16'

  const commitRename = async () => {
    setRenaming(false)
    const next = name.trim()
    if (!next || next === project.name) return setName(project.name)
    try {
      await window.frameflow.project.rename(project.path, next)
      onChanged()
    } catch (err) {
      setName(project.name)
      toast('error', errorMessage(err))
    }
  }

  return (
    <article className="ff-lift group relative overflow-hidden rounded-[var(--radius-card)] bg-surface ring-1 ring-line-soft" data-testid="project-card">
      <button onClick={onOpen} className="block w-full text-left" aria-label={`Open ${project.name}`}>
        <div className="relative flex aspect-[16/10] items-center justify-center overflow-hidden bg-sunk">
          {project.thumbnail ? (
            <img src={project.thumbnail} alt="" className={portrait ? 'h-full w-auto object-contain' : 'h-full w-full object-cover'} loading="lazy" decoding="async" />
          ) : (
            <span className="font-mono text-[12px] text-ink-3">No preview</span>
          )}
          <div className="absolute bottom-2 left-2 flex gap-1">
            {project.aspectRatio && <Badge className="bg-surface">{project.aspectRatio}</Badge>}
            {project.mediaMissing && (
              <Badge tone="alert">
                <FileWarning size={12} strokeWidth={1.5} /> Video missing
              </Badge>
            )}
          </div>
          {busy && (
            <div className="absolute inset-0 flex items-center justify-center bg-paper/60">
              <Spinner />
            </div>
          )}
        </div>
      </button>
      <div className="px-4 pb-4 pt-3">
        {renaming ? (
          <input
            autoFocus
            aria-label="Project name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => void commitRename()}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur()
              if (e.key === 'Escape') {
                setName(project.name)
                setRenaming(false)
              }
            }}
            className="-mx-1 w-[calc(100%+8px)] rounded-[4px] bg-paper px-1 text-[14px] font-medium leading-5 text-ink outline-none ring-2 ring-accent"
          />
        ) : (
          <button onClick={onOpen} className="block w-full truncate text-left text-[14px] font-medium leading-5 text-ink">
            {project.name}
          </button>
        )}
        <div className="mt-1 font-mono text-[12px] tabular-nums text-ink-3">
          {formatTime(project.duration)} · {formatDate(project.updatedAt)}
        </div>
      </div>
      <div className="absolute right-2 top-2 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
        <Menu
          label={`${project.name} actions`}
          trigger={(t) => (
            <button {...t} aria-label="Project actions" className="flex h-8 w-8 items-center justify-center rounded-[8px] bg-surface text-ink ring-1 ring-line hover:bg-sunk">
              <Ellipsis size={16} strokeWidth={1.5} />
            </button>
          )}
          items={
            IS_WEB
              ? [
                  { label: 'Rename', icon: <Pencil size={16} strokeWidth={1.5} />, onSelect: () => setRenaming(true) },
                  { label: 'Delete', icon: <Trash2 size={16} strokeWidth={1.5} />, danger: true, onSelect: () => setConfirmDelete(true) },
                ]
              : [
                  { label: 'Rename', icon: <Pencil size={16} strokeWidth={1.5} />, onSelect: () => setRenaming(true) },
                  { label: 'Show in Finder', icon: <FolderOpen size={16} strokeWidth={1.5} />, onSelect: () => void window.frameflow.project.reveal(project.path).catch((e) => toast('error', errorMessage(e))) },
                  {
                    label: 'Remove from Recents',
                    icon: <X size={16} strokeWidth={1.5} />,
                    onSelect: async () => {
                      await window.frameflow.project.forget(project.path)
                      onChanged()
                      toast('info', `“${project.name}” was removed from Recents. Its files were not deleted.`)
                    },
                  },
                ]
          }
        />
      </div>
      <ConfirmDialog
        open={confirmDelete}
        title={`Delete “${project.name}”?`}
        body="The project and its recording are removed from this browser. Videos you exported are not affected."
        confirmLabel="Delete project"
        danger
        onCancel={() => setConfirmDelete(false)}
        onConfirm={async () => {
          setConfirmDelete(false)
          await window.frameflow.project.forget(project.path)
          onChanged()
        }}
      />
    </article>
  )
}

export function Home() {
  const navigate = useApp((s) => s.navigate)
  const toast = useApp((s) => s.toast)
  const prefs = useApp((s) => s.prefs)
  const setSettingsOpen = useApp((s) => s.setSettingsOpen)
  const [recents, setRecents] = useState<RecentProject[] | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  const refresh = useCallback(() => {
    window.frameflow.project.recent().then(setRecents, () => setRecents([]))
  }, [])

  useEffect(() => {
    useEditor.getState().close()
    refresh()
  }, [refresh])

  const run = async (label: string, fn: () => Promise<boolean | void>) => {
    setBusy(label)
    try {
      const opened = await fn()
      if (opened !== false) enterStudio()
    } catch (err) {
      toast('error', errorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  const openFile = () =>
    run('open', async () => {
      const opened = await window.frameflow.project.chooseAndOpen()
      if (!opened) return false
      useEditor.getState().load(opened)
    })

  return (
    <div className="flex h-full flex-col bg-paper" data-testid="home">
      <header className={clsx('drag-region flex h-14 shrink-0 items-center justify-between border-b border-line-soft pr-6', IS_WEB ? 'pl-6' : 'pl-24')}>
        {IS_WEB ? (
          <a href="/" className="no-drag" aria-label="FrameFlow home">
            <Wordmark />
          </a>
        ) : (
          <Wordmark />
        )}
        <div className="no-drag flex items-center gap-1">
          {!IS_WEB && (
            <Button variant="ghost" onClick={openFile} data-testid="open-project-file">
              <FolderOpen size={16} strokeWidth={1.5} /> Open
            </Button>
          )}
          <IconButton label="Settings" onClick={() => setSettingsOpen(true)}>
            <Settings size={16} strokeWidth={1.5} />
          </IconButton>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-[1200px] px-8 pb-20 pt-10">
          <section className="ff-rise flex flex-wrap items-end justify-between gap-6">
            <div>
              <h1 className="font-display text-[32px] leading-[1.15] text-ink">Projects</h1>
              <p className="mt-2 text-[16px] text-ink-2">{IS_WEB ? 'Record your product, and FrameFlow frames it and moves the camera to each thing that changed' : 'Record your product, and FrameFlow frames it and moves the camera to what you clicked'}</p>
            </div>
            <div className="flex gap-2" aria-label="Create">
              <Button
                data-testid="import-video"
                size="lg"
                disabled={!!busy}
                onClick={() => run('import', () => projectFromImport(prefs))}
              >
                {busy === 'import' ? <Spinner size={14} /> : <Upload size={16} strokeWidth={1.5} />} Import a video
              </Button>
              <Button data-testid="record-demo" variant="primary" size="lg" onClick={() => navigate({ name: 'record' })}>
                <span className="h-2.5 w-2.5 rounded-full bg-accent" aria-hidden /> Record
              </Button>
            </div>
          </section>

          <section className="mt-10" aria-label="Recent projects">
            {recents === null ? (
              <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-6">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="ff-shimmer aspect-[16/12] rounded-[var(--radius-card)]" />
                ))}
              </div>
            ) : recents.length === 0 ? (
              <EmptyState
                art={<Plus size={20} strokeWidth={1.5} className="text-ink-3" />}
                title="No projects yet"
                body={IS_WEB ? 'Record a tab, a window or your screen, or import a video. Projects are saved in this browser as you edit.' : 'Record a demo or import a video. Projects are saved here automatically, and stay on this Mac.'}
                action={
                  <Button variant="primary" data-testid="new-project" onClick={() => navigate({ name: 'record' })}>
                    Record your first take
                  </Button>
                }
              />
            ) : (
              <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-6" data-testid="recent-projects">
                {recents.map((r) => (
                  <ProjectCard key={r.path} project={r} busy={busy === `open:${r.path}`} onOpen={() => run(`open:${r.path}`, () => openProjectAt(r.path))} onChanged={refresh} />
                ))}
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  )
}
