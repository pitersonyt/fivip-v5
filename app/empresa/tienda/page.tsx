import ManageStore from '@/components/store/manage'
export const dynamic='force-dynamic'
export default async function Page({searchParams}:{searchParams:Promise<{tienda?:string;resultado?:string;seccion?:string}>}){return <ManageStore mode="admin" query={await searchParams}/>}
