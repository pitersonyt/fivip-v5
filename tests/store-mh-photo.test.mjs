import test from 'node:test'
import assert from 'node:assert/strict'
import ts from 'typescript'
import {readFileSync} from 'node:fs'
const code=ts.transpileModule(readFileSync('lib/store-mh.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext}}).outputText
const {mhCodeFromFilename,mhPhotoPath,isMhJpeg,mhPhotoBytes}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'))
test('file matching retains exact supplier references, without interpreting paths',()=>{
 assert.equal(mhCodeFromFilename('1#ML0000.JPG'),'1#ML0000')
 assert.equal(mhCodeFromFilename('BLANCO + AZUL.png'),'BLANCO + AZUL')
 assert.equal(mhCodeFromFilename('2#ZGK0469 (3).webp'),'2#ZGK0469 (3)')
 assert.equal(mhCodeFromFilename('../prenda.jpg'),null)
 assert.equal(mhCodeFromFilename('prenda.svg'),null)
})
test('private JPEG validation and storage path restrict accepted inputs',()=>{
 assert.equal(isMhJpeg(new Uint8Array([255,216,255,255,217])),true)
 assert.equal(isMhJpeg(new Uint8Array([0,0,0,255,217])),false)
 assert.equal(isMhJpeg(new Uint8Array(mhPhotoBytes+1)),false)
 assert.equal(mhPhotoPath.test('regular/01234567-1234-1234-1234-123456789012.jpg'),true)
 assert.equal(mhPhotoPath.test('regular/../../photo.jpg'),false)
})
test('draft photos are private with administrator-only policies',()=>{
 const sql=readFileSync('supabase/migrations/20261227230009_fivip_store_mh_private_draft_photos.sql','utf8')
 assert.match(sql,/VALUES\('fivip-store-mh-drafts','fivip-store-mh-drafts',false,460800/)
 assert.match(sql,/fivip_is_super_admin/)
 assert.match(sql,/NOT EXISTS .*photo_path=name/)
})
