/**
 * FrameFlow mark: viewfinder corners around a signal-orange point, the spot the camera
 * moves to. Flat, two colours, readable at 16 px.
 */
export function LogoMark({ size = 28, ink = '#141619' }: { size?: number; ink?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <path d="M4 11V6.5A2.5 2.5 0 0 1 6.5 4H11M21 4h4.5A2.5 2.5 0 0 1 28 6.5V11M28 21v4.5a2.5 2.5 0 0 1-2.5 2.5H21M11 28H6.5A2.5 2.5 0 0 1 4 25.5V21" fill="none" stroke={ink} strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="19" cy="13" r="4" fill="#E5471B" />
    </svg>
  )
}

export function Wordmark({ size = 16 }: { size?: number }) {
  return (
    <div className="flex items-center gap-2">
      <LogoMark size={Math.round(size * 1.375)} />
      <span className="font-medium leading-none tracking-[-0.01em] text-ink" style={{ fontSize: size }}>
        FrameFlow
      </span>
    </div>
  )
}
