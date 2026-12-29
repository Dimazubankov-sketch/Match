import {useState,useEffect} from "react"
import {useChats,useChat} from "./data"
import {useVibexSelf} from "./vibex-session"
import {VibexAvatar} from "@/brand/brand"

export function highlighted(text:string){
 return text?.split(/((?<![\p{L}\p{N}_@])@[\p{L}\p{N}_.+!-]+)/gu).map((part,i)=>i%2?<strong className="underline underline-offset-2" key={i}>{part}</strong>:part)
}

type Field=HTMLInputElement|HTMLTextAreaElement
export function Mentions({field,value,change,chatId,bottom}:{field:string,value:string,change:(s:string)=>void,chatId?:string,bottom?:number}){
 const [cursor,set]=useState<{el:Field,pos:number}|null>(null)
 useEffect(()=>{
  function sync(){
   const el=document.activeElement
   if((el instanceof HTMLTextAreaElement||el instanceof HTMLInputElement)&&el.dataset.mention===field)
    set({el,pos:el.selectionStart??0})
   else if(!el?.closest("[data-choices]"))set(null)
  }
  sync()
  const events=["selectionchange","focusin","input","keyup","click"]
  events.forEach(e=>document.addEventListener(e,sync,true))
  return ()=>events.forEach(e=>document.removeEventListener(e,sync,true))
 },[field,value])
 const token=cursor&&value.slice(0,cursor.pos).match(/(?:^|[^\p{L}\p{N}_@])@([\p{L}\p{N}_.+!-]*)$/u)
 if(!cursor||!token)return null
 return <Choices chatId={chatId} bottom={bottom} query={token[1]} choose={handle=>{
  const {el,pos}=cursor
  const prefix=value.slice(0,pos-token[1].length-1)+"@"+handle+" "
  const next=prefix+value.slice(pos).replace(/^[\p{L}\p{N}_.+!-]* ?/u,"")
  if(el.maxLength>=0&&next.length>el.maxLength)return
  change(next)
  el.focus()
  requestAnimationFrame(()=>el.setSelectionRange(prefix.length,prefix.length))
 }}/>
}

function Choices({chatId,bottom,query,choose}:{chatId?:string,bottom?:number,query:string,choose:(h:string)=>void}){
 const chats=useChats().data??[]
 const chat=useChat(chatId??null).data
 const me=useVibexSelf()
 const people=chatId?chat?.group?.members??(chat?.peer?[chat.peer]:[]):chats.flatMap(c=>c.peer&&!c.blocked&&c.lastMessage?[c.peer]:[])
 const matches=people.filter(p=>p.id!==me?.id&&p.handle&&(p.handle+" "+p.name).toLowerCase().includes(query.toLowerCase()))
 if(!matches.length)return null
 return <div data-choices="" style={{position:bottom?"absolute":"relative",bottom,left:bottom?10:0,right:bottom?10:0,zIndex:60,maxHeight:"min(190px,24dvh)",overflowY:"auto",borderRadius:18,background:"var(--color-surface,#fff)",boxShadow:"0 4px 25px #0002"}} className="bg-surface text-text" onPointerDown={e=>e.stopPropagation()}>
 {matches.map(p=><button key={p.id} type="button" style={{display:"flex",alignItems:"center",width:"100%",gap:10,padding:"9px 14px",textAlign:"left",fontSize:15}} onMouseDown={e=>e.preventDefault()} onClick={()=>choose(p.handle)}>
 <VibexAvatar userId={p.id} name={p.name} version={p.avatarVersion} size={32}/><span className="truncate">{p.name} <span className="text-primary">@{p.handle}</span></span>
 </button>)}
 </div>
}
