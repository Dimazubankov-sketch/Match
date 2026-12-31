import {Plan,Tick} from "./jelly"
import {useState} from 'react'
import {useQuery} from '@tanstack/react-query'
import {Sheet,toast} from '@/ui/overlays'
import {api} from '@/lib/api'
import {queryClient} from '@/lib/query'
import {vk} from './data'
import {RiAddLine,RiPencilLine,RiCloseLine} from '@remixicon/react'
import type {VibexMessageDto} from '@voidex/shared'

type Template={id?:string;name:string;text:string}
export function Shortcuts({filter,insert}:{filter:string;insert:(text:string)=>void}){
 const path='/api/vibex/quick-replies'
 const q=useQuery({queryKey:['vibex','quick-replies'],queryFn:()=>api.get<Template[]>(path)})
 const [draft,set]=useState<Template>(),[pending,wait]=useState(false),[error,report]=useState('')
 async function save(remove=false){
  wait(true)
  try{
   if(remove)await api.delete(path+'/'+draft!.id)
   else await api.post(path,draft)
   await q.refetch();set(undefined);report('')
  }catch{report('Не удалось сохранить. Проверьте, свободно ли имя команды.')}
  finally{wait(false)}
 }
 return <div className="absolute inset-x-0 bottom-full z-40 mb-2 max-h-[34dvh] overflow-auto rounded-3xl border border-border bg-surface p-2 text-left text-text shadow-xl" onPointerDown={e=>e.stopPropagation()}>
  <button className="flex w-full items-center gap-2 p-2 font-semibold text-primary" onClick={()=>set({name:filter.slice(0,32),text:''})}><RiAddLine size={19}/>Добавить быстрый ответ</button>
  {q.data?.filter(d=>d.name.toLowerCase().startsWith(filter.toLowerCase())).map(d=><div key={d.id} className="flex items-center border-t border-border">
   <button className="min-w-0 flex-1 p-2 text-left" onClick={()=>insert(d.text)}><b className="block truncate">/{d.name}</b><span className="block truncate text-sm text-text-secondary">{d.text}</span></button>
   <button className="p-3" aria-label={'Изменить /'+d.name} onClick={()=>set(d)}><RiPencilLine size={18}/></button>
  </div>)}
  {draft&&<Sheet open top width={430} title="Быстрый ответ" onClose={()=>{set(undefined);report('')}}>
   <div className="grid gap-3 text-text">
    <input className="pm-field" autoFocus placeholder="Имя команды без /" maxLength={32} value={draft.name} onChange={e=>set({...draft,name:e.target.value.replace(/[^\p{L}\d_-]/gu,'')})}/>
    <textarea className="pm-field" placeholder="Текст ответа" rows={5} maxLength={2000} value={draft.text} onChange={e=>set({...draft,text:e.target.value})}/>
    {error&&<p role="alert">{error}</p>}
    <button className="pm-submit" disabled={pending||!draft.name||!draft.text.trim()} onClick={()=>save()}>Сохранить</button>
    {draft.id&&<button className="py-2 text-red-500" disabled={pending} onClick={()=>save(true)}>Удалить ответ</button>}
   </div>
  </Sheet>}
 </div>
}
export function TaskEditor({send,close}:{send:(text:string,tasks:string[])=>Promise<void>;close:()=>void}){
 const [title,name]=useState(''),[rows,set]=useState(['','']),[busy,wait]=useState(false)
 const items=rows.map(s=>s.trim()).filter(Boolean)
 async function submit(){
  wait(true)
  try{await send(title.trim(),items);close()}catch{toast({title:'Не удалось отправить список',tone:'danger'});wait(false)}
 }
 return <Sheet top open width={460} title="Список задач" onClose={close}>
  <div className="grid gap-3 text-text">
   <input autoFocus className="pm-field font-semibold" placeholder="Название списка" maxLength={100} value={title} onChange={e=>name(e.target.value)}/>
   {rows.map((row,i)=><div className="flex items-center gap-1" key={i}>
    <input className="pm-field" maxLength={180} placeholder={'Задача '+(i+1)} value={row} onChange={e=>set(rows.map((r,j)=>i===j?e.target.value:r))}/>
    <button aria-label="Удалить задачу" className="p-2" onClick={()=>set(rows.filter((_,j)=>i!==j))}><RiCloseLine size={18}/></button>
   </div>)}
   {rows.length<30&&<button className="flex items-center gap-1 p-2 text-primary" onClick={()=>set([...rows,''])}><RiAddLine/>Добавить задачу</button>}
   <small className="text-text-secondary">Все участники чата смогут отмечать выполненные задачи.</small>
   <button className="pm-submit" disabled={!items.length||!title.trim()||busy} onClick={submit}>Отправить список</button>
  </div>
 </Sheet>
}
export function TaskList({msg}:{msg:VibexMessageDto}){
 const [busy,wait]=useState(false)
 async function toggle(index:number,done:boolean){
  wait(true)
  try{
   await api.post('/api/vibex/chats/'+msg.conversationId+'/tasks/'+msg.id,{index,done})
   await queryClient.invalidateQueries({queryKey:vk.messages(msg.conversationId)})
  }catch{toast({title:'Не удалось обновить задачу',tone:'danger'})}finally{wait(false)}
 }
 const tasks=msg.tasks!,done=tasks.filter(t=>t.done).length
 return <div className="px-3 pb-2 pt-3 text-text [overflow-wrap:anywhere]" onClick={e=>e.stopPropagation()}>
  <div className="flex items-center gap-2"><Plan/><strong className="flex-1">{msg.text}</strong>
   <small className="task-count" aria-live="polite" key={done}>{done}/{tasks.length}</small></div>
  <div className="task-track"><i style={{width:100*done/tasks.length+'%'}}/></div>
  {tasks.map((t,i)=><button key={i} className="task-step" aria-pressed={t.done} disabled={busy} onClick={()=>toggle(i,!t.done)}>
   {t.done?<Tick/>:<i/>}<span className={t.done?'line-through':''}>{t.text}</span>
  </button>)}
  {done===tasks.length&&<small className="text-emerald-500">Все задачи выполнены</small>}
 </div>
}
