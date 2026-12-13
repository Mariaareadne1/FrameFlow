import { Spinner } from '../components/ui'

export function Processing() {
  return (
    <div className="ff-fade flex h-full flex-col items-center justify-center gap-4 bg-paper" data-testid="processing">
      <Spinner size={20} />
      <div className="text-center">
        <p className="font-display text-[20px] leading-tight">Building your Moments</p>
        <p className="mt-2 text-[14px] text-ink-2">Finding where things happen, setting the camera and applying your style</p>
      </div>
    </div>
  )
}
