import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {installPlatform,captureInstallPrompt,installState,requestInstall,markAppInstalled} from '../lib/pwa-install.ts'
test('detects mobile and iPad desktop user agent without treating normal Mac as iPad',()=>{
 assert.equal(installPlatform('Mozilla Android 15'), 'android')
 assert.equal(installPlatform('Mozilla iPhone'), 'ios')
 assert.equal(installPlatform('Mozilla Macintosh',5), 'ios')
 assert.equal(installPlatform('Mozilla Macintosh',0), 'desktop')
})
test('native prompt is captured at root and can only be consumed once by the user',async()=>{
 let invoked=0
 const event=new Event('beforeinstallprompt',{cancelable:true})
 event.prompt=async()=>{invoked++}
 event.userChoice=Promise.resolve({outcome:'accepted'})
 captureInstallPrompt(event)
 assert.equal(event.defaultPrevented,true)
 assert.equal(installState().pending,event)
 assert.equal(await requestInstall(),'accepted')
 assert.equal(await requestInstall(),'unavailable')
 assert.equal(invoked,1)
 markAppInstalled()
 assert.equal(installState().installed,true)
})
test('only exact installation route is public and login is still required for private screens',()=>{
 const proxy=readFileSync(new URL('../proxy.ts',import.meta.url),'utf8')
 assert.ok(proxy.includes("request.nextUrl.pathname === '/instalar'"))
 assert.ok(proxy.includes("if (!user || userError)"))
 const publicPage=readFileSync(new URL('../app/instalar/page.tsx',import.meta.url),'utf8')
 assert.ok(publicPage.includes("signedIn?<"))
 assert.ok(publicPage.includes('<PushToggle/>'))
 assert.ok(publicPage.includes('href="/login"'))
})
