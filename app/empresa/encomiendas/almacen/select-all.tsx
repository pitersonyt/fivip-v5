'use client'
export function SelectAll(){
 return <button type="button" className="min-h-10 rounded-lg border border-zinc-700 px-3 text-xs font-semibold text-[#D4AF37]" onClick={e=>{const fields=Array.from(e.currentTarget.form?.querySelectorAll<HTMLInputElement>('input[name="shipment"]:not(:disabled)')??[]);const next=fields.some(f=>!f.checked);fields.forEach(f=>{f.checked=next})}}>Seleccionar / deseleccionar todas</button>
}
