'use client'

import { useFormStatus } from 'react-dom'
import { LoaderCircle } from 'lucide-react'

type SubmitButtonProps = {
  label: string
  pendingLabel?: string
  className?: string
  disabled?: boolean
}

export function SubmitButton({
  label,
  pendingLabel = 'Procesando...',
  className = '',
  disabled = false,
}: SubmitButtonProps) {
  const { pending } = useFormStatus()

  return (
    <button
      type="submit"
      disabled={pending || disabled}
      aria-busy={pending}
      className={`inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 ${className}`}
    >
      {pending && (
        <LoaderCircle
          className="h-5 w-5 animate-spin"
          aria-hidden="true"
        />
      )}

      {pending ? pendingLabel : label}
    </button>
  )
}
