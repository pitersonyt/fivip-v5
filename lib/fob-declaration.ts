import { ValidationError } from './form-utils'
import { emptyRow, ROW_COUNT, type DeclarationRow } from './preregistro-declaration'

export type FobConfig={catalog:{name:string;category:string;unit_usd:number|string}[];warn_pct:number|string;review_pct:number|string}
export type DeclarationMeta={kind:'general'|'electronic';detail:DeclarationRow[];review:'normal'|'warn'|'review';referenceTotal?:number;reasons:string[];electronic?:Record<string,string>}
const normalize=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().trim()
const electronic=/\b(CELULAR(?:ES)?|SMARTPHONES?|IPHONES?|TELEFONO(S)?|MACBOOK(S)?|LAPTOPS?|TABLETS?|COMPUTADORAS?|NOTEBOOKS?|CONSOLA(S)?|TELEVISOR(?:ES)?|MONITOR(?:ES)?|IPADS?)\b/
const sensitive=/\b(MEDICINA(S)?|MEDICAMENTO(S)?|PASTILLA(S)?|BATERIA(S)?|PILA(S)?|PERFUME(S)?|AEROSOL(ES)?|LIQUIDO(S)?|ALIMENTO(S)?|GALLETAS?|CHOCOLATES?|SNACKS?|GOLOSINAS?|DULCES?|COMIDA(S)?|FLORES?|PLANTAS?|SEMILLAS?|MAQUILLAJE(S)?|COSMETICO(S)?|CREMA(S)?|VIDRIO(S)?|FRAGIL(ES)?)\b/
type CatalogEntry=FobConfig['catalog'][number]
const catalogIndexes=new WeakMap<FobConfig,{item:CatalogEntry;words:string[]}[]>()
const invariantWords=new Set(['DE','DEL','EN','PARA','CON','SIN','Y','EL','LA','LOS','LAS'])
function pluralOf(base:string,other:string){
 if(invariantWords.has(base))return false
 if(base.endsWith('Z')&&other===base.slice(0,-1)+'CES')return true
 return other===base+'S'||other===base+'ES'
}
function sameWord(a:string,b:string){return a===b||pluralOf(a,b)||pluralOf(b,a)}
function matched(desc:string,c:FobConfig){
 const d=normalize(desc).split(/\s+/)
 let index=catalogIndexes.get(c)
 if(!index){
  index=c.catalog.map(item=>({item,words:normalize(item.name).split(/\s+/)})).sort((a,b)=>b.words.length-a.words.length||b.item.name.length-a.item.name.length)
  catalogIndexes.set(c,index)
 }
 // Prefer the longest specific description, including plural words in phrases.
 return index.find(({words})=>words.length<=d.length&&words.every((word,i)=>sameWord(word,d[i])))?.item
}
const money=(s:unknown)=>{const v=String(s??'').trim();if(!/^\d{1,7}(\.\d{1,2})?$/.test(v)||Number(v)<=0)throw new ValidationError('Indica un FOB positivo en USD con hasta dos decimales.');return Math.round(Number(v)*100)}
function clean(q:unknown,d:unknown):Pick<DeclarationRow,'cantidad'|'descripcion'>{
 const cantidad=String(q??'').trim(),descripcion=String(d??'').trim().toLocaleUpperCase('es')
 if(!/^\d{1,4}$/.test(cantidad)||Number(cantidad)<1||!descripcion||descripcion.length>70)throw new ValidationError('Cada artículo necesita cantidad entera y descripción de hasta 70 caracteres.')
 if(electronic.test(normalize(descripcion)))throw new ValidationError('Los dispositivos electrónicos se registran por separado.')
 return {cantidad,descripcion}
}
export function requiresTransportReview(desc:string,c:FobConfig){
 const d=normalize(desc), category=normalize(matched(desc,c)?.category??'')
 // A catalog value never implies transport eligibility.
 if(['ALIMENTOS','MEDICAMENTOS','FLORES Y PLANTAS','ARTICULOS FRAGILES'].includes(category))return true
 if(category==='COSMETICOS Y CUIDADO PERSONAL'&&!/^(BROCHA|ESPONJA DE MAQUILLAJE|CEPILLO DENTAL)(S|ES)?(?: |$)/.test(d))return true
 if(sensitive.test(d))return true
 return /\b(SUPLEMENTO(S)?|VITAMINA(S)?|JARABE(S)?|CAPSULA(S)?|AMPOLLA(S)?|PANETON(ES)?|PAN DULCE|ESMALTE(S)?|DESODORANTE(S)?|SHAMPOO(S)?|LOCION(ES)?|ACEITE(S)?|INFLAMABLE(S)?|GAS(ES)?|ACEITE(S)?|ENCENDEDOR(ES)?|CUCHILLO(S)?|TIJERA(S)?|AGUJA(S)?|ALFILER(ES)?|CERAMICA(S)?|PORCELANA(S)?|CRISTAL(ES)?|VIDRIO(S)?)\b/.test(d)
}
export function needsItemReview(desc:string,c:FobConfig){
 return !matched(desc,c)||requiresTransportReview(desc,c)
}
function fallbackCategory(desc:string){
 const d=normalize(desc)
 if(/\b(FLORES?|PLANTAS?|SEMILLAS?)\b/.test(d))return 'FLORES Y PLANTAS'
 if(/\b(GALLETAS?|CHOCOLATES?|SNACKS?|GOLOSINAS?|DULCES?|ALIMENTO(S)?|COMIDA(S)?)\b/.test(d))return 'ALIMENTOS'
 if(/\b(MAQUILLAJE(S)?|COSMETICO(S)?|CREMA(S)?|PERFUME(S)?)\b/.test(d))return 'COSMÉTICOS Y CUIDADO PERSONAL'
 if(/\b(JUGUETES?|MUNECAS?|PELUCHE(S)?)\b/.test(d))return 'JUGUETES'
 if(/\b(ACCESORIO(S)?)\b/.test(d))return 'ACCESORIOS'
 if(/\b(MEDICINA(S)?|MEDICAMENTO(S)?|PASTILLA(S)?)\b/.test(d))return 'MEDICAMENTOS'
 return 'OTROS ARTÍCULOS'
}
export function distributeQuick(list:string,total:string,c:FobConfig):DeclarationRow[]{
 if(list.length>4000)throw new ValidationError('La lista es demasiado larga.')
 const lines=list.split(/[\n;,]+/).map(s=>s.trim()).filter(Boolean)
 if(!lines.length||lines.length>40)throw new ValidationError('Incluye entre 1 y 40 artículos.')
 const items=lines.map(line=>{const m=line.match(/^(\d+)(?:\s*[x×]\s*|\s+)(.+)$/i);if(!m)throw new ValidationError('Escribe cantidad y artículo, por ejemplo: 3 POLOS.');return clean(m[1],m[2])})
 const matches=items.map(r=>matched(r.descripcion,c))
 // Unknown articles receive a provisional allocation using the median active reference.
 // This is a distribution weight only; no inferred customs valuation is approved.
 const prices=c.catalog.map(item=>Number(item.unit_usd)).filter(v=>Number.isFinite(v)&&v>0).sort((a,b)=>a-b)
 const mid=Math.floor(prices.length/2)
 const fallback=prices.length?(prices.length%2?prices[mid]:(prices[mid-1]+prices[mid])/2):1
 const weights=items.map((r,i)=>Number(r.cantidad)*(matches[i]?Number(matches[i]!.unit_usd):fallback))
 const sum=weights.reduce((a,b)=>a+b,0), cents=money(total)
 if(cents<items.length||!Number.isFinite(sum)||sum<=0)throw new ValidationError('El FOB no permite repartir un valor positivo a todos los artículos.')
 // Reserve one cent for every row, then allocate the balance by largest remainder.
 const exact=weights.map(w=>w/sum*(cents-items.length))
 const allocation=exact.map(v=>Math.floor(v)+1)
 let remain=cents-allocation.reduce((a,b)=>a+b,0)
 const order=exact.map((v,i)=>({i,r:v-Math.floor(v)})).sort((a,b)=>b.r-a.r||a.i-b.i)
 for(const {i} of order){if(remain<=0)break;allocation[i]++;remain--}
 return items.map((r,i)=>({...r,valor:(allocation[i]/100).toFixed(2)}))
}
export function groupDeclaration(raw:unknown,c:FobConfig){
 if(!Array.isArray(raw)||!raw.length||raw.length>40)throw new ValidationError('Declara entre 1 y 40 artículos.')
 const detail:DeclarationRow[]=raw.map(r=>({...clean(r?.cantidad,r?.descripcion),valor:(money(r?.valor)/100).toFixed(2)}))
 const groups:{category:string;names:string[];qty:number;cents:number}[]=[]
 let reference=0;let total=0;const reasons=new Set<string>();let review:DeclarationMeta['review']='normal'
 const warn=Number(c.warn_pct),limit=Number(c.review_pct)
 const assess=(difference:number)=>{if(difference>limit)review='review';else if(difference>warn&&review==='normal')review='warn'}
 for(const row of detail){
  const item=matched(row.descripcion,c),qty=Number(row.cantidad),cents=money(row.valor)
  total+=cents
  if(needsItemReview(row.descripcion,c)){review='review';reasons.add('ARTÍCULO ESPECIAL O SIN REFERENCIA: '+row.descripcion)}
  if(item){const expected=Number(item.unit_usd)*qty*100;reference+=expected;const diff=Math.abs(cents-expected)/expected*100;assess(diff);if(diff>warn)reasons.add('REVISAR VALOR: '+row.descripcion)}
  const category=item?.category??fallbackCategory(row.descripcion)
  let group=groups.find(g=>g.category===category&&category&&((category+' ('+[...new Set([...g.names,row.descripcion])].join(', ')+')').length<=105))
  if(!group){group={category,names:[],qty:0,cents:0};groups.push(group)}
  if(!group.names.includes(row.descripcion))group.names.push(row.descripcion)
  group.qty+=qty;group.cents+=cents
 }
 if(groups.length>ROW_COUNT)throw new ValidationError('La declaración supera 10 líneas agrupadas. Revisa las descripciones o divide el envío.')
 if(reference>0&&detail.every(r=>matched(r.descripcion,c))){const diff=Math.abs(total-reference)/reference*100;assess(diff);if(diff>warn)reasons.add('REVISAR FOB TOTAL')}
 const rows=groups.map(g=>({cantidad:String(g.qty),descripcion:g.category?g.category+' ('+g.names.join(', ')+')':g.names.join(', '),valor:(g.cents/100).toFixed(2)}))
 const meta:DeclarationMeta={kind:'general',detail,review,referenceTotal:Math.round(reference)/100,reasons:[...reasons]}
 return {rows,meta,total:total/100}
}
export function encodeSmart(rows:DeclarationRow[],meta:DeclarationMeta,total:number){
 const padded=Array.from({length:ROW_COUNT},(_,i)=>i===0?{...rows[0],meta}:rows[i]??emptyRow())
 const contenido_declarado='FIVIP:declaracion:v1\n'+JSON.stringify(padded)
 if(contenido_declarado.length>6000)throw new ValidationError('La declaración es demasiado extensa. Reduce las descripciones.')
 return {contenido_declarado,valor_fob:total}
}
export function electronicDeclaration(form:FormData){
 const read=(k:string,max:number)=>{const v=String(form.get(k)??'').trim().toLocaleUpperCase('es');if(!v||v.length>max)throw new ValidationError('Completa la ficha del electrónico.');return v}
 const tipo=read('device_type',30),marca=read('device_brand',35),modelo=read('device_model',45),condicion=read('device_condition',20),serie=read('device_serial',60),bateria=read('device_battery',30)
 if(!['CELULAR','TABLET','LAPTOP','OTRO ELECTRÓNICO'].includes(tipo)||!['NUEVO','USADO'].includes(condicion)||!['INSTALADA','SIN BATERÍA','NO SÉ'].includes(bateria))throw new ValidationError('Revisa las características del dispositivo.')
 const cents=money(form.get('device_fob'))
 const row={cantidad:'1',descripcion:tipo+' '+marca+' '+modelo,valor:(cents/100).toFixed(2)}
 if(row.descripcion.length>110)throw new ValidationError('Reduce la descripción del equipo.')
 return encodeSmart([row],{kind:'electronic',detail:[row],review:'review',reasons:['PENDIENTE DE VALIDACIÓN DEL TRANSPORTISTA Y COBERTURA'],electronic:{tipo,marca,modelo,condicion,serie,bateria}},cents/100)
}
