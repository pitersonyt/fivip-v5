export const mhSource='https://mhdistribuidor.netlify.app/'
export const mhCategories={regular:'Regular Fit',slim:'Slim Fit',boxy:'Boxy Fit'} as const
export type MhCategory=keyof typeof mhCategories
export const mhSizes=['S','M','L','XL'] as const
export type MhSize=typeof mhSizes[number]
export const mhCode=/^[A-Za-z0-9][A-Za-z0-9#._/-]{0,79}$/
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
