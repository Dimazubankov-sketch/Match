import {create} from 'zustand'
import type {InfiniteData} from '@tanstack/react-query'
import type {VibexMessageDto as Message} from '@voidex/shared'
import {api} from '@/lib/api'
import {queryClient} from '@/lib/query'
import {toast} from '@/ui/overlays'
import {vk} from './data'
import {useVibexSession} from './vibex-session'

type Change = {kind:'task';index:number;done:boolean} | {kind:'reaction';emoji:string;remove:boolean}
type Pending = Record<string,Change>
type Pages = InfiniteData<{items:Message[]}>
const pending=create<Record<string,Pending>>(()=>({}))
const active=()=>useVibexSession.getState().active
const keyOf=(msg:Message)=>active()+':'+msg.conversationId+':'+msg.id

function apply(msg:Message,change:Change):Message{
  if(change.kind==='task'){
    return {...msg,tasks:msg.tasks?.map((t,i)=>i===change.index?{...t,done:change.done}:t)}
  }
  const reactions=[...(msg.reactions||[])]
  const index=msg.myReaction?reactions.indexOf(msg.myReaction):-1
  if(index!==-1)reactions.splice(index,1)
  if(!change.remove)reactions.push(change.emoji)
  return {...msg,reactions,myReaction:change.remove?undefined:change.emoji}
}

// Keep unconfirmed choices visible even if a live refresh replaces the query.
export function useMessageUpdates(msg:Message){
  const key=keyOf(msg)
  const changes=pending(s=>s[key])
  return changes?Object.values(changes).reduce(apply,msg):msg
}

function enqueue(msg:Message,change:Change){
  const account=active()
  const key=keyOf(msg)
  const field=change.kind==='task'?String(change.index):'reaction'
  const running=pending.getState()[key]?.[field]
  pending.setState(s=>({[key]:{...s[key],[field]:change}}))
  if(!running)void flush()

  // One request per field at a time. Intermediate taps collapse into the last intent.
  async function flush(){
    const queryKey=vk.messages(msg.conversationId)
    while(true){
      const next=pending.getState()[key][field]
      let failed=false
      try{
        if(next.kind==='task'){
          await api.post('/api/vibex/chats/'+msg.conversationId+'/tasks/'+msg.id,{index:next.index,done:next.done})
        }else{
          await api.post('/api/vibex/messages/'+msg.id+'/reaction',{emoji:next.emoji,ensure:true,remove:next.remove})
        }
        if(account===active()){
          await queryClient.cancelQueries({queryKey,exact:true})
          if(account===active())queryClient.setQueryData<Pages>(queryKey,data=>data&&({
            ...data,pages:data.pages.map(page=>({...page,items:page.items.map(m=>m.id===msg.id?apply(m,next):m)}))
          }))
        }
      }catch{failed=true}
      if(account===active()&&pending.getState()[key][field]!==next)continue
      pending.setState(s=>{
        const copy={...s},fields={...s[key]}
        delete fields[field]
        if(Object.keys(fields).length)copy[key]=fields
        else delete copy[key]
        return copy
      },true)
      if(failed&&account===active()){
        toast({title:next.kind==='task'?'Не удалось обновить задачу':'Не удалось изменить реакцию',tone:'danger'})
        void queryClient.invalidateQueries({queryKey,exact:true})
      }
      return
    }
  }
}

export function updateTask(msg:Message,index:number,done:boolean){
  enqueue(msg,{kind:'task',index,done})
}

export function reactTo(msg:Message,emoji:string,ensure=false){
  const change=pending.getState()[keyOf(msg)]?.reaction
  const current=change?.kind==='reaction'?(change.remove?undefined:change.emoji):msg.myReaction
  if(ensure&&current===emoji)return
  enqueue(msg,{kind:'reaction',emoji,remove:current===emoji})
}
