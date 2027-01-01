import {useState,useRef,useEffect,type CSSProperties} from "react"
import type {VibexMessageDto} from "@voidex/shared"
import {reactTo} from "./message-updates"
export const emojis=['match','❤️','👍','🔥','😂','👏','😮','😢',...'😍😁🤩🤯🤔😱🤬🥰🥳😎🤝🙏💯🎉😴🤣🤗🤨🙈😇😏💋🤓🤪🫡🥹🫶👌👎🤡💔💜✨⚡🍓🏆🤷🕊🐳🌚🍾💅🗿👀😐😈😨🥱🤮🆒🍌💩🎄🎁💘😘😅😡🥲👋😬🤭🫠','❤️‍🔥','☃️','🤷‍♀️']
// Gesture, duration in ms and signed amplitude. A negative tilt mirrors the gesture.
const gestures:Record<string,[string,number,number]>={
 match:['flip',1020,14], '❤️':['beat',950,12], '👍':['nod',790,-16], '🔥':['flame',860,10],
 '😂':['laugh',980,-16], '👏':['clap',840,15], '😮':['gasp',1150,6], '😢':['sigh',1470,-11],
 '😍':['beat',1260,-9], '😁':['nod',810,9], '🤩':['flash',980,13], '🤯':['launch',990,-6],
 '🤔':['tilt',1550,17], '😱':['gasp',900,-10], '🤬':['shake',760,8], '🥰':['sway',1460,-14],
 '🥳':['party',1210,22], '😎':['tilt',1200,-12], '🤝':['clap',920,-7], '🙏':['nod',1220,4],
 '💯':['stamp',860,-13], '🎉':['party',940,-24], '😴':['sigh',1890,16], '🤣':['laugh',1080,29],
 '🤗':['sway',1380,16], '🤨':['tilt',1310,13], '🙈':['sigh',1130,-9], '😇':['float',1560,7],
 '😏':['tilt',1420,-17], '💋':['beat',870,-15], '🤓':['nod',1090,12], '🤪':['laugh',870,24],
 '🫡':['stamp',1070,13], '🥹':['sway',1700,-8], '🫶':['beat',1140,7], '👌':['flip',1010,-10],
 '👎':['nod',880,17], '🤡':['shake',1040,-13], '💔':['shake',1210,11], '💜':['beat',1310,10],
 '✨':['flash',1220,26], '⚡':['flash',680,-17], '🍓':['sway',1250,-22], '🏆':['launch',1290,8],
 '🤷':['gasp',1380,-13], '🕊':['float',1310,-12], '🐳':['float',1710,15], '🌚':['tilt',1840,22],
 '🍾':['launch',1040,19], '💅':['sway',1140,-18], '🗿':['stamp',1440,-4], '👀':['peek',1540,7],
 '😐':['peek',1710,-3], '😈':['tilt',1250,19], '😨':['shake',1060,6], '🥱':['sigh',1780,-14],
 '🤮':['nod',1120,-10], '🆒':['flip',1240,8], '🍌':['sway',1120,24], '💩':['nod',970,-14],
 '🎄':['sway',1830,10], '🎁':['party',1170,-12], '💘':['beat',1000,16], '😘':['beat',1180,-13],
 '😅':['laugh',1150,-9], '😡':['shake',820,-9], '🥲':['sigh',1510,9], '👋':['sway',890,27],
 '😬':['shake',920,5], '🤭':['laugh',1330,10], '🫠':['sigh',1590,18], '❤️‍🔥':['flame',1090,-13],
 '☃️':['sway',1470,12], '🤷‍♀️':['gasp',1300,14], '🦋':['flip',1360,17], '🌙':['float',1760,-8],
 '🤍':['beat',1370,-6], '🌸':['flash',1590,23], '🚀':['launch',1110,12], '☀️':['flash',1340,-20],
 '🍀':['sway',1620,14], '🐾':['nod',870,15], '🌊':['float',1250,13], '💫':['party',1260,26],
}
export function Reaction({emoji}:{emoji:string}){
 const [motion,ms,angle]=gestures[emoji]??['nod',920,10]
 return <span className="reaction-glyph" data-motion={motion}
   style={{'--gesture':'rx-'+motion,'--tempo':ms+'ms','--tilt':angle+'deg','--delay':(ms%270)+'ms'} as CSSProperties}>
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
