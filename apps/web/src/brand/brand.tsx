import {useEffect,useState,useId} from 'react'
import {api} from '@/lib/api'
import {useVibexSession} from '@/apps/vibex/vibex-session'
export const initials=(s='')=>s.trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase()
export const VibexGlyph=({className}:any)=><img src="/mark.png" className={className} style={{objectFit:'contain',transform:'scale(1.4)'}} alt="Match"/>
export function VibexMark({className}:{className?:string}){
 const id=useId()
 return <svg className={className} style={{transform:"scale(1.4)"}} viewBox="0 0 100 100" aria-label="Match" role="img">
  <defs><filter id={id} colorInterpolationFilters="sRGB"><feColorMatrix type="matrix" values="0 0 0 0 .64 0 0 0 0 .34 0 0 0 0 .98 0 -1.9 0 0 1.76"/></filter></defs>
  <image href="/mark.png" width="100" height="100" style={{clipPath:"inset(8%)"}} filter={"url(#"+id+")"}/>
 </svg>
}
export function VibexAvatar({name,userId,size=40,version,className=''}:any){
 const [src,set]=useState(''),sid=useVibexSession(s=>s.active)
 useEffect(()=>{let gone=false,url='';set('')
 if(version&&userId)api.get<Blob>('/api/vibex/people/'+userId+'/avatar?v='+version).then(b=>{if(!gone)set(url=URL.createObjectURL(b))}).catch(()=>{})
 return ()=>{gone=true;if(url)URL.revokeObjectURL(url)}},[version,userId,sid])
 return <span className={'inline-flex shrink-0 items-center justify-center rounded-full overflow-hidden bg-primary-soft text-primary font-semibold '+className} style={{width:size,height:size,fontSize:size*.36}}>{src?<img src={src} className="size-full object-cover"/>:<span className="match-avatar size-full" aria-label={name}/>}</span>
}
