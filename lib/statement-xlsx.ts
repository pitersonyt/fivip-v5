// Minimal native XLSX exporter. No third-party dependencies or network calls.
type Sheet={name:string;rows:string[][];header:number;numeric:number[];widths:number[]}
const xml=(s:string)=>String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;')
const decl='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const pkg='http://schemas.openxmlformats.org/package/2006/relationships'
const enc=new TextEncoder()
function col(i:number):string{let s='';for(i++;i>0;i=Math.floor((i-1)/26))s=String.fromCharCode(65+(i-1)%26)+s;return s}
function sheet(s:Sheet){
 const end=col(s.widths.length-1)+Math.max(s.header,s.rows.length)
 const rows=s.rows.map((row,i)=>'<row r="'+(i+1)+'">'+row.map((v,j)=>{
  const addr=col(j)+(i+1),head=i+1===s.header
  const numeric=i+1>s.header&&s.numeric.includes(j)&&/^-?\d+(\.\d+)?$/.test(v)&&v.replace(/[-.]/g,'').replace(/^0+/,'').replace(/0+$/,'').length<=15&&Number.isFinite(Number(v))
  return numeric?'<c r="'+addr+'" s="2"><v>'+xml(v)+'</v></c>':'<c r="'+addr+'" s="'+(head?1:i===0&&s.header>1?3:0)+'" t="inlineStr"><is><t xml:space="preserve">'+xml(v)+'</t></is></c>'
 }).join('')+'</row>').join('')
 return decl+'<worksheet xmlns="'+ns+'"><dimension ref="A1:'+end+'"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="'+s.header+'" topLeftCell="A'+(s.header+1)+'" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="16"/><cols>'+s.widths.map((w,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+w+'" customWidth="1"/>').join('')+'</cols><sheetData>'+rows+'</sheetData><autoFilter ref="A'+s.header+':'+end+'"/></worksheet>'
}
const crcTable=Array.from({length:256},(_,n)=>{let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0})
function crc(data:Uint8Array){let c=0xffffffff;for(const x of data)c=crcTable[(c^x)&255]^(c>>>8);return (c^0xffffffff)>>>0}
function zip(files:Record<string,string>):ArrayBuffer{
 const local:Uint8Array[]=[],central:Uint8Array[]=[];let offset=0,centralSize=0
 for(const [path,source] of Object.entries(files)){
  const name=enc.encode(path),data=enc.encode(source),checksum=crc(data)
  const a=new Uint8Array(30+name.length),av=new DataView(a.buffer)
  av.setUint32(0,0x04034b50,true);av.setUint16(4,20,true);av.setUint16(6,0x800,true);av.setUint16(12,33,true)
  av.setUint32(14,checksum,true);av.setUint32(18,data.length,true);av.setUint32(22,data.length,true);av.setUint16(26,name.length,true);a.set(name,30)
  const b=new Uint8Array(46+name.length),bv=new DataView(b.buffer)
  bv.setUint32(0,0x02014b50,true);bv.setUint16(4,20,true);bv.setUint16(6,20,true);bv.setUint16(8,0x800,true);bv.setUint16(14,33,true)
  bv.setUint32(16,checksum,true);bv.setUint32(20,data.length,true);bv.setUint32(24,data.length,true);bv.setUint16(28,name.length,true);bv.setUint32(42,offset,true);b.set(name,46)
  local.push(a,data);central.push(b);offset+=a.length+data.length;centralSize+=b.length
 }
 const end=new Uint8Array(22),ev=new DataView(end.buffer)
 ev.setUint32(0,0x06054b50,true);ev.setUint16(8,central.length,true);ev.setUint16(10,central.length,true);ev.setUint32(12,centralSize,true);ev.setUint32(16,offset,true)
 const result=new ArrayBuffer(offset+centralSize+22),out=new Uint8Array(result);let pos=0
 for(const part of [...local,...central,end]){out.set(part,pos);pos+=part.length}
 return result
}
export function makeStatementXlsx(sheets:Sheet[]):ArrayBuffer{
 const files:Record<string,string>={}
 files['[Content_Types].xml']=decl+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+sheets.map((_,i)=>'<Override PartName="/xl/worksheets/sheet'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('')+'</Types>'
 files['_rels/.rels']=decl+'<Relationships xmlns="'+pkg+'"><Relationship Id="rId1" Type="'+rel+'/officeDocument" Target="xl/workbook.xml"/></Relationships>'
 files['xl/workbook.xml']=decl+'<workbook xmlns="'+ns+'" xmlns:r="'+rel+'"><bookViews><workbookView/></bookViews><sheets>'+sheets.map((s,i)=>'<sheet name="'+xml(s.name)+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join('')+'</sheets></workbook>'
 files['xl/_rels/workbook.xml.rels']=decl+'<Relationships xmlns="'+pkg+'">'+sheets.map((_,i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+rel+'/worksheet" Target="worksheets/sheet'+(i+1)+'.xml"/>').join('')+'<Relationship Id="rId'+(sheets.length+1)+'" Type="'+rel+'/styles" Target="styles.xml"/></Relationships>'
 files['xl/styles.xml']=decl+'<styleSheet xmlns="'+ns+'"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00######;[Red]-#,##0.00######"/></numFmts><fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFE4A0"/><name val="Calibri"/></font><font><b/><sz val="14"/><color rgb="FF806219"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF202020"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'
 sheets.forEach((s,i)=>{files['xl/worksheets/sheet'+(i+1)+'.xml']=sheet(s)})
 return zip(files)
}
