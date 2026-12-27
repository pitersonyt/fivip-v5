import Orders from '@/components/store/orders'
export const dynamic='force-dynamic'
export default async function Page({searchParams}:{searchParams:Promise<{resultado?:string}>}){return <Orders mode="buyer" query={await searchParams}/>}
