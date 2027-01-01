import {useState,useRef,useEffect} from "react"
import type {VibexMessageDto} from "@voidex/shared"
import {reactTo} from "./message-updates"
export const emojis=['match','❤️','👍','🔥','😂','👏','😮','😢',...'😍😁🤩🤯🤔😱🤬🥰🥳😎🤝🙏💯🎉😴🤣🤗🤨🙈😇😏💋🤓🤪🫡🥹🫶👌👎🤡💔💜✨⚡🍓🏆🤷🕊🐳🌚🍾💅🗿👀😐😈😨🥱🤮🆒🍌💩🎄🎁💘😘😅😡🥲👋😬🤭🫠','❤️‍🔥','☃️','🤷‍♀️']
export function Reaction({emoji}:{emoji:string}){
 return <span className="reaction-glyph">
   {emoji==='match'?<img className="match-sticker" src="/match-full.jpg" alt="Match"/>:emoji}
 </span>
}
export function Badges({msg}:{msg:VibexMessageDto}){
 const counts=new Map<string,number>()
 for(const emoji of msg.reactions??[])counts.set(emoji,(counts.get(emoji)||0)+1)
 return <span className="reaction-badge" onPointerDown={e=>e.stopPropagation()}>{Array.from(counts,([emoji,n])=>
 <button key={emoji} aria-pressed={msg.myReaction===emoji} onClick={e=>{
  e.stopPropagation()
  reactTo(msg,emoji)
 }}><Reaction emoji={emoji}/>{n}</button>)}</span>
}

// Delay only opening the full-screen media viewer, never a normal control.
export function useQuickHeart(msg:VibexMessageDto,open:(i:number)=>void){
 const last=useRef<{x:number;y:number;at:number}|null>(null)
 const pending=useRef<number|undefined>(undefined)
 const [burst,show]=useState(0)
 useEffect(()=>()=>clearTimeout(pending.current),[])
 const view=(i:number)=>{
  clearTimeout(pending.current)
  pending.current=window.setTimeout(()=>open(i),300)
 }
 function tap(e:React.MouseEvent){
  if(msg.service||!e.detail)return false
  const before=last.current
  last.current={x:e.clientX,y:e.clientY,at:e.timeStamp}
  if(!before||e.timeStamp-before.at>300||Math.hypot(e.clientX-before.x,e.clientY-before.y)>34)return false
  last.current=null
  clearTimeout(pending.current)
  const selection=window.getSelection()
  if(selection?.anchorNode&&e.currentTarget.contains(selection.anchorNode))selection.removeAllRanges()
  show(n=>n+1)
  reactTo(msg,"❤️",true)
  return true
 }
 return {tap,burst,view}
}
