import { cn } from '@/lib/utils'

export function BrandLogo({
  className,
  inverted = true,
}: {
  className?: string
  inverted?: boolean
}) {
  return (
    <div className={cn('flex items-center gap-3', className)}>
      <div
        aria-hidden="true"
        className="flex size-11 items-center justify-center rounded-full border-2 border-[#D4AF37] bg-[#101010] text-sm font-bold text-[#D4AF37]"
      >
        FV
      </div>

      <div className="flex flex-col leading-none">
        <span
          className={cn(
            'text-lg font-bold tracking-tight',
            inverted ? 'text-white' : 'text-black'
          )}
        >
          FIVIP <span className="text-[#D4AF37]">PRO</span>
        </span>

        <span className="mt-1 text-[10px] font-medium uppercase tracking-[0.18em] text-[#D4AF37]">
          VERSION 6
        </span>
      </div>
    </div>
  )
}
