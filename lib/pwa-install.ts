export type InstallPrompt = Event & {
 prompt: () => Promise<void>
 userChoice: Promise<{outcome:'accepted'|'dismissed';platform?:string}>
}
export type InstallPlatform='ios'|'android'|'desktop'
export function installPlatform(userAgent:string,touchPoints=0):InstallPlatform{
 if(/iPhone|iPad|iPod/i.test(userAgent)||(/Macintosh/i.test(userAgent)&&touchPoints>1))return 'ios'
 return /Android/i.test(userAgent)?'android':'desktop'
}
// Capture at the root so a prompt fired on the portal is still available after navigation.
let pending:InstallPrompt|null=null
let installed=false
const listeners=new Set<()=>void>()
const emit=()=>listeners.forEach(listener=>listener())
export function captureInstallPrompt(event:Event){
 const prompt=event as InstallPrompt
 if(typeof prompt.prompt!=='function'||!prompt.userChoice)return
 event.preventDefault()
 pending=prompt
 emit()
}
export function markAppInstalled(){pending=null;installed=true;emit()}
export function installState(){return {pending,installed}}
export function subscribeInstall(listener:()=>void){listeners.add(listener);return ()=>{listeners.delete(listener)}}
export async function requestInstall(){
 const prompt=pending
 if(!prompt)return 'unavailable'
 // The browser permits prompt() only once, within a direct user gesture.
 pending=null;emit()
 await prompt.prompt()
 const choice=await prompt.userChoice
 return choice.outcome
}
