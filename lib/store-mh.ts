export const mhSource='https://mhdistribuidor.netlify.app/'
export const mhCategories={regular:'Regular Fit',slim:'Slim Fit',boxy:'Boxy Fit'} as const
export type MhCategory=keyof typeof mhCategories
export const mhSizes=['S','M','L','XL'] as const
export type MhSize=typeof mhSizes[number]
export const mhCode=/^[A-Za-z0-9][A-Za-z0-9#._/ +(){}-]{0,79}$/
export function parseMhSnapshot(input:string,category:string){
 if(!Object.hasOwn(mhCategories,category)||input.length>100000)return null
 const lines=input.trim().split(/\r?\n/).filter(s=>s.trim())
 if(!lines.length||lines.length>2000)return null
 const seen=new Set<string>(),checked_at=new Date().toISOString()
 const rows:{category:MhCategory;source_code:string;available_sizes:MhSize[];checked_at:string}[]=[]
 for(const line of lines){
  const parts=line.trim().split('|').map(s=>s.trim())
  if(parts.length!==2||!mhCode.test(parts[0])||seen.has(parts[0]))return null
  const available=parts[1]==='-'?[]:parts[1].split(',').map(s=>s.trim().toUpperCase())
  if(available.some(s=>!mhSizes.includes(s as MhSize))||new Set(available).size!==available.length)return null
  seen.add(parts[0]);rows.push({category:category as MhCategory,source_code:parts[0],available_sizes:mhSizes.filter(s=>available.includes(s)),checked_at})
 }
 return rows
}
export function mhIsFresh(checkedAt:string,now=Date.now()){
 const time=Date.parse(checkedAt)
 return Number.isFinite(time)&&time<=now&&now-time<=86400000
}
export const mhTariffKeys=['base_6','base_12','base_24','base_36','base_50','base_100','xl_extra','gramaje_extra','manga_extra'] as const
export type MhTariff=Record<typeof mhTariffKeys[number],number>
export const mhTierKeys=['base_6','base_12','base_24','base_36','base_50','base_100'] as const
export function parseMhTariff(form:FormData):MhTariff|null{
 const vals=mhTariffKeys.map(k=>{const v=String(form.get(k)??'').trim();return /^\d{1,7}(?:\.\d{1,2})?$/.test(v)?Number(v):NaN})
 if(vals.some((v,i)=>!Number.isFinite(v)||v<0||i<6&&v===0))return null
 return Object.fromEntries(mhTariffKeys.map((k,i)=>[k,vals[i]])) as MhTariff
}
export function mhUnitCost(t:MhTariff,tier:typeof mhTierKeys[number],size:MhSize,heavy:boolean|null,long:boolean|null){
 if(heavy===null||long===null)return null
 return Math.round((Number(t[tier])+(size==='XL'?Number(t.xl_extra):0)+(heavy?Number(t.gramaje_extra):0)+(long?Number(t.manga_extra):0))*100)/100
}

// A visible color label is a suggestion, never a confirmed design or translation.
export function mhColorSuggestion(category:string,code:string){
 if(category==='boxy'&&code.startsWith('BASIC '))return code.slice(6)
 if(category==='slim'&&/^(BLANCO|CHOCOLATE|GRIS|NEGRO|SILK)(?:[ A-Z+]+)?$/.test(code))return code
 return ''
}

export const mhPhotoBucket='fivip-store-mh-drafts'
export const mhPhotoBytes=450*1024
export const mhPhotoPath=/^(regular|slim|boxy)\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$/
export function mhCodeFromFilename(filename:string){
 const match=/^(.+)\.(?:jpe?g|png|webp)$/i.exec(filename)
 return match&&mhCode.test(match[1])&&match[1]===match[1].trim()?match[1]:null
}
export function isMhJpeg(bytes:Uint8Array){
 return bytes.length>=4&&bytes.length<=mhPhotoBytes&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255&&bytes[bytes.length-2]===255&&bytes[bytes.length-1]===217
}

// Public supplier URLs are for the admin's private review, never for customer publication.
export const mhReferencePhotoUrl=/^https:\/\/lh3\.googleusercontent\.com\/d\/[A-Za-z0-9_-]{20,100}=w400$/
export function mhReferencePhoto(value:string|null|undefined){return value&&mhReferencePhotoUrl.test(value)?value:null}

export const mhBrandPresets=['NIKE','ADIDAS','OAKLEY','PUMA','LACOSTE','TOMMY HILFIGER','CALVIN KLEIN','HUGO BOSS','REEBOK','UNDER ARMOUR','SIN MARCA'] as const
export function mhBrandLabel(brand:string){return brand?({'NIKE':'Nike','ADIDAS':'Adidas','OAKLEY':'Oakley','PUMA':'Puma','LACOSTE':'Lacoste','TOMMY HILFIGER':'Tommy Hilfiger','CALVIN KLEIN':'Calvin Klein','HUGO BOSS':'Hugo Boss','REEBOK':'Reebok','UNDER ARMOUR':'Under Armour','SIN MARCA':'Sin marca'} as Record<string,string>)[brand]??brand:'Sin clasificar'}
