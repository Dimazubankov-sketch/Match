import {useEffect,useRef} from 'react'
import {JellyTrash,JellyGift,JellyLock,JellyCheck,JellyPlan,type JellyHandle,type JellyIcon} from 'madeofjelly'

type Props={size?:number;className?:string}
function Sticker({Icon,size=22,className,repeat=0}:{Icon:JellyIcon;repeat?:number}&Props){
 const ref=useRef<JellyHandle>(null)
 const host=useRef<HTMLSpanElement>(null)
 useEffect(()=>{
  const target=host.current?.closest('button,[role=menuitem]')||host.current
  if(!target||matchMedia('(prefers-reduced-motion: reduce)').matches)return
  const play=()=>ref.current?.play()
  const start=setTimeout(play,120)
  const timer=repeat?setInterval(play,repeat):undefined
  if(Icon===JellyLock)target.addEventListener('pointerenter',play)
  if(Icon===JellyLock)target.addEventListener('focus',play)
  return ()=>{
   clearTimeout(start);clearInterval(timer)
   target.removeEventListener('pointerenter',play)
   target.removeEventListener('focus',play)
  }
 },[Icon,repeat])
 return <span aria-hidden ref={host} className={'match-jelly '+(className||'')} style={className?.includes('size-')?{}:{width:size,height:size}}>
  <Icon ref={ref} cutout={Icon===JellyLock} color={Icon===JellyLock?"#ffffff":"#7224f5"} size={size} trigger="manual" sound="off"/>
 </span>
}
export const Gift=(p:Props&{repeat?:number})=><Sticker Icon={JellyGift} {...p}/>
export const Unlock=()=> <Sticker Icon={JellyLock} size={21} repeat={8200}/>
export const Tick=()=> <Sticker Icon={JellyCheck} size={20}/>
export const Plan=()=> <Sticker Icon={JellyPlan} size={22}/>

// Keep the lid raised for the entire drag, independently of the stock playback timer.
export function Trash({open=false,size=22,className=""}:Props&{open?:boolean}){
 const host=useRef<HTMLSpanElement>(null)
 useEffect(()=>{
  const node=host.current
  const target=node?.closest("button,[role=menuitem]")
  if(!node||!target)return
  let timer:number
  const tap=()=>{
   node.dataset.tap="true"
   clearTimeout(timer)
   timer=window.setTimeout(()=>delete node.dataset.tap,160)
  }
  target.addEventListener("click",tap)
  return ()=>{clearTimeout(timer);target.removeEventListener("click",tap)}
 },[])
 return <span aria-hidden ref={host} data-open={open} className={"match-jelly match-bin "+className} style={className.includes("size-")?{}:{width:size,height:size}}>
  <JellyTrash size={size} trigger="manual" sound="off"/>
 </span>
}
