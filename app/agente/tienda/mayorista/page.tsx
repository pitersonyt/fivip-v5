import Wholesale from '@/components/store/wholesale'
export const dynamic='force-dynamic'
export default async function Page({searchParams}:{searchParams:Promise<{tienda?:string;resultado?:string}>}){return <Wholesale mode="agent" query={await searchParams}/>}
