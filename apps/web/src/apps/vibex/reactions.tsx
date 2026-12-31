import {useState,useRef,useEffect} from "react"
import type {VibexMessageDto} from "@voidex/shared"
import {api} from '@/lib/api'
import {queryClient} from '@/lib/query'
import {toast} from '@/ui/overlays'
import {vk} from './data'
export const emojis=['match','❤️','👍','🔥','😂','👏','😮','😢',...'😍😁🤩🤯🤔😱🤬🥰🥳😎🤝🙏💯🎉😴🤣🤗🤨🙈😇😏💋🤓🤪🫡🥹🫶👌👎🤡💔💜✨⚡🍓🏆🤷🕊🐳🌚🍾💅🗿👀😐😈😨🥱🤮🆒🍌💩🎄🎁💘😘😅😡🥲👋😬🤭🫠','❤️‍🔥','☃️','🤷‍♀️']
export function Reaction({emoji}:{emoji:string}){
 return emoji==='match'?<img className="match-sticker" src="/match-full.jpg" alt="Match"/>:<span className="emoji-pop">{emoji}</span>
}
export function Badges({msg}:{msg:any}){
 const counts=new Map<string,number>()
 for(const emoji of msg.reactions)counts.set(emoji,(counts.get(emoji)||0)+1)
 return <span className="reaction-badge" onPointerDown={e=>e.stopPropagation()}>{Array.from(counts,([emoji,n])=>
 <button key={emoji+n} aria-pressed={msg.myReaction===emoji} onClick={async e=>{
  e.stopPropagation()
  try{
   await api.post('/api/vibex/messages/'+msg.id+'/reaction',{emoji})
   await queryClient.invalidateQueries({queryKey:vk.messages(msg.conversationId)})
  }catch{toast({title:'Не удалось изменить реакцию',tone:'danger'})}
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
  if(msg.myReaction!=='❤️')void api.post('/api/vibex/messages/'+msg.id+'/reaction',{emoji:'❤️',ensure:true})
   .then(()=>queryClient.invalidateQueries({queryKey:vk.messages(msg.conversationId)}))
   .catch(()=>toast({title:'Не удалось поставить реакцию',tone:'danger'}))
  return true
 }
 return {tap,burst,view}
}
