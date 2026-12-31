import {Trash} from "./jelly"
import {useState} from 'react'
import {createPortal} from 'react-dom'
import {RiRobot2Line,RiAddLine,RiArrowLeftSLine,RiCloseLine,RiChatSmile2Line} from '@remixicon/react'
import {useQuery} from '@tanstack/react-query'
import {api} from '@/lib/api'
import {queryClient} from '@/lib/query'
import {toast} from '@/ui/overlays'
import {useVibex} from './store'
import {openDirect} from './data'
import {useVibexSelf} from './vibex-session'
import './extra.css'

const base='/api/vibex/bots'
const initial={id:'',kind:'public',name:'',handle:'',description:'',enabled:true,ai:false,apiKey:'',connected:false,model:'',prompt:'',fallback:'Спасибо за сообщение! Чем могу помочь?',rules:[] as {trigger:string;reply:string}[]}
type Bot=typeof initial
type PublicBot={id:string;name:string;address:string;description:string}
function useStartBot(){
 const open=useVibex(s=>s.openChat),close=useVibex(s=>s.showBots)
 return async (id:string)=>{
  try{
   const c=await openDirect(id)
   await queryClient.invalidateQueries({queryKey:['vibex','chats']})
   close(false);open(c.id)
  }catch{toast({title:'Бот недоступен',tone:'danger'})}
 }
}
export function BotResults({items}:{items:PublicBot[]}){
 const start=useStartBot()
 if(!items.length)return null
 return <section className="px-3 py-2"><b className="text-sm text-text-secondary">Боты</b>
 {items.map(x=><button key={x.id} onClick={()=>start(x.id)} className="flex w-full items-center gap-3 py-3 text-left">
 <span className="grid size-12 shrink-0 place-items-center rounded-full bg-surface-secondary text-primary"><RiRobot2Line/></span>
 <span className="min-w-0"><b className="block truncate">{x.name}</b><small className="block truncate text-text-secondary">{x.address} · Бот</small>{x.description&&<span className="line-clamp-2 text-sm">{x.description}</span>}</span></button>)}</section>
}
export function FindBots({q,only=false}:{q:string;only?:boolean}){
 const {data,isError}=useQuery({queryKey:['vibex','find-bots',q],queryFn:()=>api.get<PublicBot[]>(base+'/search?q='+encodeURIComponent(q))})
 if(only&&isError)return <p className="p-4">Не удалось найти ботов</p>
 if(only&&data&&!data.length&&!'match'.includes(q.replace(/^@/,'').toLowerCase()))return <p className="p-4 text-center text-text-secondary">Ничего не найдено</p>
 return <BotResults items={data||[]}/>
}
export function MyBots(){
 const active=useVibex(s=>s.bots)
 return active?createPortal(<Manager/>,document.body):null
}
function Manager(){
 const self=useVibexSelf(),close=useVibex(s=>s.showBots),start=useStartBot()
 const {data,isError,refetch}=useQuery({queryKey:['vibex','my-bots',self?.id],queryFn:()=>api.get<Bot[]>(base)})
 const [draft,set]=useState<Bot|null>(null),[busy,lock]=useState(false),[error,warn]=useState('')
 const change=(patch:Partial<Bot>)=>set(d=>d&&({...d,...patch}))
 const assistant=draft?.kind==='assistant'
 async function save(remove=false){
  if(!draft||busy)return
  if(remove&&!confirm('Удалить бота? Переписки сохранятся, бот перестанет отвечать.'))return
  lock(true);warn('')
  const url=base+(draft.id?'/'+draft.id:'')
  try{
   if(remove)await api.delete(url)
   else await api.post(url,draft)
   await refetch()
   void queryClient.invalidateQueries({queryKey:['vibex','chats']})
   set(null)
  }catch(e:any){warn(e.status===409?'Этот ник уже занят':'Не удалось сохранить. Проверьте поля и подключение.')}
  finally{lock(false)}
 }
 return <div className="bot-screen bg-surface-secondary text-text" role="dialog" aria-label="Мои боты" data-gesture-owner>
 <main key={draft?.id||String(!!draft)}>
 <header><button aria-label="Назад" disabled={busy} onClick={()=>{warn('');draft?set(null):close(false)}}>{draft?<RiArrowLeftSLine/>:<RiCloseLine/>}</button>
 <strong>{draft?draft.id?'Настройки бота':'Создать бота':'Мои боты'}</strong><span/></header>
 {!draft?<><section>
 {['assistant','public'].map((kind,i)=><button className="bot-option" key={kind} onClick={()=>set({...initial,kind})}>
 <i>{i?<RiRobot2Line/>:<RiChatSmile2Line/>}</i><span><b>{i?'Отдельный бот':'Помощник профиля'}</b><small>{i?'Свой @ник, поиск и отдельный чат':'Отвечает за вас в личных сообщениях'}</small></span><RiAddLine/></button>)}</section>
 <h3>Ваши боты</h3>
 {isError?<button onClick={()=>refetch()}>Повторить загрузку</button>:!data?'Загрузка…':!data.length?<p>Выберите, где бот будет отвечать, затем задайте первую фразу.</p>:<section>{data.map(bot=><div key={bot.id} className="bot-option">
 <button className="min-w-0 flex-1 text-left" onClick={()=>set({...initial,...bot})}><b className="block truncate">{bot.name}</b><small>{bot.handle?'@'+bot.handle:'Помощник'} · {bot.enabled?'Включён':'Выключен'}</small></button>
 {bot.handle&&bot.enabled&&<button className="text-primary" onClick={()=>start(bot.id)}>В чат</button>}</div>)}</section>}</>:
 <form onSubmit={e=>{e.preventDefault();save()}}>
 <section>
 <label>{assistant?'Название для вас':'Имя бота'}<input required maxLength={48} value={draft.name} placeholder="Студия дизайна" onChange={e=>change({name:e.target.value})}/></label>
 {!assistant&&<><label>Короткое имя<input required maxLength={33} placeholder="@studio" value={draft.handle} onChange={e=>change({handle:e.target.value})}/></label>
 <label>Описание<input maxLength={200} value={draft.description} placeholder="Чем поможет бот" onChange={e=>change({description:e.target.value})}/></label></>}
 <label className="switchline">Включить бота<input type="checkbox" checked={draft.enabled} onChange={e=>change({enabled:e.target.checked})}/></label>
 <small>{assistant?'Активен один помощник. Ответы в личке будут отмечены как автоматические.':'Включённого бота можно найти по имени или @нику.'}</small></section>
 <h3>Быстрые ответы</h3>
 {draft.rules.map((r,i)=><section key={i}>
 <label>Если сообщение содержит<input placeholder="Цена | стоимость" required value={r.trigger} maxLength={100} onChange={e=>change({rules:draft.rules.map((v,j)=>j===i?{...v,trigger:e.target.value}:v)})}/></label>
 <textarea required placeholder="Ответ бота" value={r.reply} maxLength={1500} onChange={e=>change({rules:draft.rules.map((v,j)=>j===i?{...v,reply:e.target.value}:v)})}/>
 <button type="button" className="text-red-500" onClick={()=>change({rules:draft.rules.filter((_,j)=>j!==i)})}>Удалить фразу</button></section>)}
 {draft.rules.length<30&&<button className="w-full p-3 text-primary" type="button" onClick={()=>change({rules:[...draft.rules,{trigger:'',reply:''}]})}>＋ Добавить фразу</button>}
 <section><label className="switchline">ИИ через OpenRouter<input type="checkbox" checked={!!draft.ai} onChange={e=>change({ai:e.target.checked})}/></label>
 {draft.ai&&<><small>Если фраза не подошла, текст входящего сообщения и инструкция уйдут в OpenRouter. Ключ хранится на сервере. Расходы оплачиваются с вашего аккаунта OpenRouter.</small>
 <label>API-ключ<input type="password" autoComplete="new-password" placeholder={draft.connected?'Ключ сохранён':'sk-or-…'} required={!draft.connected} value={draft.apiKey} onChange={e=>change({apiKey:e.target.value})}/></label>
 <label>Модель<input required placeholder="провайдер/модель" value={draft.model} onChange={e=>change({model:e.target.value})}/></label>
 <label>Инструкция<textarea required maxLength={2000} value={draft.prompt} onChange={e=>change({prompt:e.target.value})}/></label></>}
 <label>Запасной ответ<textarea required maxLength={1500} value={draft.fallback} onChange={e=>change({fallback:e.target.value})}/></label></section>
 {error&&<p role="alert" className="text-red-500">{error}</p>}
 <button disabled={busy} className="w-full rounded-full bg-primary p-3 font-semibold text-white">{busy?'Сохраняем…':'Сохранить'}</button>
 {draft.id&&<button className="flex w-full items-center justify-center gap-2 p-4 text-red-500" type="button" onClick={()=>save(true)}><Trash size={18}/>Удалить бота</button>}
 </form>}</main></div>
}
