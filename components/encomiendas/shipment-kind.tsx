'use client'
import Image from 'next/image'
export type ShipmentKind='general'|'electronic'
export function ShipmentKindSelector({onSelect}:{onSelect:(kind:ShipmentKind)=>void}){
 return <section className="grid gap-4">
    <h2 className="text-center text-2xl font-bold">¿Qué deseas enviar?</h2>
    {([{kind:'general',title:'ENCOMIENDA GENERAL',description:'Ropa, calzado, juguetes y hogar',image:'/shipping-general.webp'},{kind:'electronic',title:'ENVÍO DE ELECTRÓNICOS',description:'Celulares, tablets y laptops',image:'/shipping-electronics.webp'}] as const).map(option=><button key={option.kind} type="button" onClick={()=>onSelect(option.kind)} className="group overflow-hidden rounded-2xl border-2 border-[#D4AF37]/75 bg-[#191919] text-left text-white transition hover:border-[#D4AF37] focus-visible:outline focus-visible:outline-[#D4AF37]">
      <Image src={option.image} alt="" width={734} height={400} className="aspect-[1.9] w-full object-cover" unoptimized/>
      <div className="flex items-center justify-between gap-3 p-4"><div className="border-l-4 border-[#D4AF37] pl-3"><h3 className="text-lg font-bold sm:text-xl">{option.title}</h3><p className="text-sm text-zinc-300">{option.description}</p>{option.kind==='electronic'&&<p className="text-sm font-medium text-[#D4AF37]">1 equipo por paquete y guía</p>}</div><span aria-hidden="true" className="text-3xl text-[#D4AF37]">›</span></div>
    </button>)}
  </section>

}
