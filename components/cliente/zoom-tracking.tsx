'use client'

import { useRef, useState } from 'react'
import { RotateCw, X } from 'lucide-react'

export function ZoomTracking({ guide }: { guide: string }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [attempt, setAttempt] = useState(0)
  const [loading, setLoading] = useState(false)
  function consult() {
    setLoading(true)
    setAttempt(n => n + 1)
    if (!dialog.current?.open) dialog.current?.showModal()
  }
  return (
    <>
      <button type="button" onClick={consult} aria-haspopup="dialog"
        className="min-h-11 rounded-xl bg-[#D4AF37] px-5 text-sm font-bold text-black">
        Consultar en ZOOM
      </button>
      <dialog ref={dialog} aria-label="Seguimiento de ZOOM" onClose={() => setAttempt(0)}
        className="fixed inset-0 m-auto h-[96dvh] max-h-[100dvh] w-full max-w-3xl rounded-xl border border-zinc-700 bg-[#151515] p-0 text-white backdrop:bg-black/80 sm:h-[90dvh]">
        <div className="flex h-full flex-col">
          <header className="flex items-center justify-between gap-2 p-3">
            <div className="min-w-0">
              <p className="font-bold text-[#D4AF37]">Seguimiento ZOOM</p>
              <p className="truncate text-xs">Guía {guide}</p>
            </div>
            <button type="button" aria-label="Volver a consultar" className="grid size-11 place-items-center" onClick={consult}>
              <RotateCw size={18} />
            </button>
            <button type="button" className="flex min-h-11 items-center gap-1 px-2 text-sm" onClick={() => dialog.current?.close()}>
              <X size={18} /> Cerrar
            </button>
          </header>
          {loading && <p role="status" className="px-3 pb-2 text-sm">Consultando la guía…</p>}
          {attempt > 0 && <iframe key={attempt} title={'Rastreo de la guía ' + guide}
            src={'https://zoom.red/tracking-de-envios-personas/?nro-guia=' + encodeURIComponent(guide.trim()) + '&tipo-consulta=1'}
            className="min-h-0 w-full flex-1 border-0 bg-white" referrerPolicy="no-referrer"
            sandbox="allow-scripts allow-same-origin allow-forms" onLoad={() => setLoading(false)} />}
          <p className="p-3 text-xs text-zinc-300">Si ZOOM no carga, vuelve a consultar o cierra para ver el último estado de FIVIP.</p>
        </div>
      </dialog>
    </>
  )
}
