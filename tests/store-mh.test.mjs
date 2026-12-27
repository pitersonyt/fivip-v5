import test from 'node:test'
import assert from 'node:assert/strict'
import ts from 'typescript'
import {readFileSync} from 'node:fs'
const source=ts.transpileModule(readFileSync('lib/store-mh.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext}}).outputText
const {parseMhSnapshot,mhIsFresh}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))
test('preserves MH code and observed sizes without fictitious stock',()=>{
 const rows=parseMhSnapshot('1#ML0000 | S,L\n1#ML0003 | l,s,m\nABC | -','regular')
 assert.deepEqual(rows.map(r=>[r.source_code,r.available_sizes]),[['1#ML0000',['S','L']],['1#ML0003',['S','M','L']],['ABC',[]]])
 assert.ok(rows.every(r=>!('stock' in r)))
})
test('rejects malformed or duplicate supplier observations',()=>{
 for(const invalid of ['', 'X|', 'X|S,S','X|XXL','X|S\nX|M','X|S|M','<script>|S'])assert.equal(parseMhSnapshot(invalid,'regular'),null)
 assert.equal(parseMhSnapshot('X|S','toString'),null)
})
test('expires old and invalid observations',()=>{
 const now=Date.parse('2026-12-27T18:00:00Z')
 assert.equal(mhIsFresh('2026-12-27T16:30:00Z',now),true)
 assert.equal(mhIsFresh('2026-12-26T16:30:00Z',now),false)
 assert.equal(mhIsFresh('2026-12-28T16:30:00Z',now),false)
})
test('supplier catalog is admin private and separate from store products',()=>{
 const sql=readFileSync('supabase/migrations/20261227163126_fivip_store_mh_catalog.sql','utf8')
 assert.match(sql,/ENABLE ROW LEVEL SECURITY/)
 assert.match(sql,/REVOKE ALL .* FROM PUBLIC,anon,authenticated/)
 assert.match(sql,/PRIMARY KEY \(category,source_code\)/)
 assert.doesNotMatch(sql,/INSERT INTO public.fivip_store_products|SECURITY DEFINER/)
})

test('preserves supplier labels containing spaces, plus signs and unusual punctuation',()=>{
 const rows=parseMhSnapshot('BLANCO + AZUL | M\n2#N3000} | S,M,L,XL\n2#ZGK0469 (3) | S','regular')
 assert.deepEqual(rows.map(r=>r.source_code),['BLANCO + AZUL','2#N3000}','2#ZGK0469 (3)'])
 assert.equal(parseMhSnapshot('<script>|S','regular'),null)
})
