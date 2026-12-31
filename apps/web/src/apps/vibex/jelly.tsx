import {useEffect,useRef} from 'react'
import {JellyTrash,JellyGift,JellyLock,JellyCheck,JellyPlan,type JellyHandle,type JellyIcon} from 'madeofjelly'

type Props={size?:number;className?:string}
function Sticker({Icon,size=22,className,repeat=false}:{Icon:JellyIcon;repeat?:boolean}&Props){
 const ref=useRef<JellyHandle>(null)
 const host=useRef<HTMLSpanElement>(null)
 useEffect(()=>{
  const target=host.current?.closest('button,[role=menuitem]')||host.current
  if(!target||matchMedia('(prefers-reduced-motion: reduce)').matches)return
  const play=()=>ref.current?.play()
  const start=setTimeout(play,120)
  const timer=repeat?setInterval(play,8200):undefined
  target.addEventListener('pointerenter',play)
  target.addEventListener('focus',play)
  return ()=>{
   clearTimeout(start);clearInterval(timer)
   target.removeEventListener('pointerenter',play)
   target.removeEventListener('focus',play)
  }
 },[repeat])
 return <span aria-hidden ref={host} className={'match-jelly '+(className||'')} style={className?.includes('size-')?{}:{width:size,height:size}}>
  <Icon ref={ref} color="currentColor" size={size} trigger="manual" sound="off"/>
 </span>
}
export const Trash=(p:Props)=><Sticker Icon={JellyTrash} {...p}/>
export const Gift=(p:Props)=><Sticker Icon={JellyGift} {...p}/>
export const Unlock=()=> <Sticker Icon={JellyLock} size={21} repeat/>
export const Tick=()=> <Sticker Icon={JellyCheck} size={20}/>
export const Plan=()=> <Sticker Icon={JellyPlan} size={22}/>
