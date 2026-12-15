import { ImageResponse } from 'next/og'
import { createElement as h } from 'react'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

export const runtime = 'nodejs'
export const dynamic = 'force-static'

export async function GET() {
  // Use the approved brand banner once uploaded; preserve the existing card until then.
  try {
    const banner = await readFile(join(process.cwd(), 'public', 'fivip-social-preview.png'))
    return new Response(new Uint8Array(banner), {
      headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=3600' }
    })
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
  }

  const logo = await readFile(join(process.cwd(), 'public', 'fivip-icon-512.png'))
  const src = 'data:image/png;base64,' + logo.toString('base64')
  const gold = '#D4AF37'
  return new ImageResponse(
    h('div', {style:{display:'flex',width:'100%',height:'100%',backgroundColor:'#101010',padding:48,color:'#ffffff',fontFamily:'sans-serif'}},
      h('div',{style:{display:'flex',position:'relative',width:'100%',height:'100%',border:'2px solid '+gold,borderRadius:28,alignItems:'center',padding:44,gap:42}},
        h('img',{src,width:315,height:315,style:{objectFit:'contain',borderRadius:24}}),
        h('div',{style:{display:'flex',flex:1,flexDirection:'column',justifyContent:'center',gap:14}},
          h('div',{style:{display:'flex',color:gold,fontSize:22,letterSpacing:4,fontWeight:700}},'CORPORATIVO FIVIP SAC'),
          h('div',{style:{display:'flex',fontSize:66,fontWeight:800,lineHeight:1.05}},'FIVIP PRO'),
          h('div',{style:{display:'flex',width:90,height:4,backgroundColor:gold,marginTop:8,marginBottom:8}}),
          h('div',{style:{display:'flex',fontSize:33,fontWeight:600,lineHeight:1.2}},'Remesas y servicios'),
          h('div',{style:{display:'flex',fontSize:23,color:'#d4d4d8',lineHeight:1.4}},'Remesas · Encomiendas · Entretenimiento'),
          h('div',{style:{display:'flex',fontSize:20,color:gold,marginTop:12}},'Accede a tu cuenta')
        )
      )
    ),
    {width:1200,height:630,headers:{'Cache-Control':'public, max-age=3600'}}
  )
}
