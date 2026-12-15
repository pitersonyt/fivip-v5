import Image from 'next/image'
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
      <Image
        src="/fivip-logo.webp"
        alt="Logo FIVIP PRO"
        width={48}
        height={48}
        className="size-12 shrink-0 rounded-full object-contain"
        unoptimized
      />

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
