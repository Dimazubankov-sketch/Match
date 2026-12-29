import {useId} from 'react'
import {useEffect,useState,useLayoutEffect} from 'react'
import {api} from '@/lib/api'
import {useVibexSession} from '@/apps/vibex/vibex-session'
export const initials=(s='')=>s.trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase()
export const VibexGlyph=({className}:any)=>{const id=useId();return <svg viewBox="0 0 100 100" className={className} role="img" aria-label="Match" style={{objectFit:'contain',transform:'scale(1.4)'}} ><defs><filter id={id} colorInterpolationFilters="sRGB"><feColorMatrix type="matrix" values="0 0 0 0 .64  0 0 0 0 .34  0 0 0 0 .98  0 -1.9 0 0 1.76"/></filter></defs><image style={{clipPath:"inset(8%)"}} href="/mark.png" width="100" height="100" filter={"url(#"+id+")"}/></svg>}
export const VibexMark=VibexGlyph
import {useQuery} from "@tanstack/react-query"
import {queryClient} from "@/lib/query"
export function avatarKey(id:string){return ["match-avatar",id]}
export function useCurrentAvatar(id:string,version:number){
 const sid=useVibexSession(s=>s.active)
 const key=avatarKey(id)
 const {data,refetch}=useQuery({queryKey:key,enabled:!!id&&!!sid&&!!version,staleTime:Infinity,
  queryFn:async({signal})=>{
   const current=queryClient.getQueryData<any>(key)?.version||0
   const blob=await api.get<Blob>('/api/vibex/people/'+id+'/avatar?v='+version,{signal})
   return {blob,version:Math.max(version,current)}
  }})
 useEffect(()=>{if(data&&version>data.version)void refetch()},[version,data?.version,id])
 const [image,set]=useState<{url:string;id:string;blob:Blob}>()
 useLayoutEffect(()=>{
  if(!data?.blob)return
  const url=URL.createObjectURL(data.blob)
  set({url,id,blob:data.blob})
  return ()=>URL.revokeObjectURL(url)
 },[data?.blob,id])
 return image?.id===id&&image.blob===data?.blob?image.url:undefined
}
export function VibexAvatar({name,userId,size=40,version,className=''}:any){
 const src=useCurrentAvatar(userId,version)
 return <span className={'inline-flex shrink-0 items-center justify-center rounded-full overflow-hidden bg-primary-soft text-primary font-semibold '+className} style={{width:size,height:size,fontSize:size*.36}}>{src?<img src={src} className="size-full object-cover"/>:<span className="match-avatar size-full" aria-label={name}/>}</span>
}
