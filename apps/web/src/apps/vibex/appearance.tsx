import {IconChoice} from "./icon-choice"
import {useState,useEffect} from 'react'
import {api} from '@/lib/api'
import {queryClient} from '@/lib/query'
import {useVibexMe,filesApi,useFileUrl,vk} from './data'
import {toast} from '@/ui/overlays'
import {RiImageLine,RiTimerLine,RiPaintBrushLine,RiEyeOffLine,RiArrowRightSLine,RiCloseLine} from '@remixicon/react'

const themes = {plain:'Без темы',orbit:'Молоко',ice:'Лаванда',dusk:'Фиалка',mint:'Сливки и лаванда',photo:'Фото'}
type Theme = {id:keyof typeof themes;file?:string}
type Appearance = {id:string;theme?:Theme;ttl?:number;privacy?:boolean;myShield?:boolean}
async function update(id:string,body:object){
 try{
  const chat=await api.post('/api/vibex/chats/'+id+'/appearance',body)
  queryClient.setQueryData(vk.chat(id),chat)
  await Promise.all([vk.messages(id),vk.chats].map(queryKey=>queryClient.invalidateQueries({queryKey})))
  return true
 }catch{toast({title:'Не удалось обновить чат',tone:'danger'});return false}
}
export function useWallpaper(chat:Appearance){
 const wall=useLook(s=>s.wall)
 const src=useFileUrl(chat.theme?.file||null).data
 useEffect(()=>{
  if(!chat.privacy)return
  const hide=()=>document.body.classList.add('match-hidden')
  const show=()=>document.body.classList.remove('match-hidden')
  const check=()=>document.hidden?hide():show()
  let timer=0
  const key=(e:KeyboardEvent)=>{
   if(e.key==="PrintScreen"||((e.metaKey||e.ctrlKey)&&e.shiftKey&&["3","4","5","s","S"].includes(e.key))){
    hide();clearTimeout(timer);timer=window.setTimeout(()=>{if(document.hasFocus())check()},1800)
   }
  }
  window.addEventListener('keydown',key,true)
  document.body.classList.add('shielded')
  check()
  window.addEventListener('blur',hide)
  window.addEventListener('focus',show)
  document.addEventListener('visibilitychange',check)
  window.addEventListener('beforeprint',hide)
  window.addEventListener('afterprint',show)
  return ()=>{clearTimeout(timer);window.removeEventListener("keydown",key,true);document.body.classList.remove("shielded");show();window.removeEventListener('blur',hide);window.removeEventListener('focus',show);document.removeEventListener('visibilitychange',check);window.removeEventListener('beforeprint',hide);window.removeEventListener('afterprint',show)}
 },[chat.privacy])
 return {'data-wall':chat.theme?.id||wall,style:src?{backgroundImage:'url('+src+')',backgroundSize:'cover',backgroundPosition:'center'}:undefined}
}
export function ChatEvent({m}:any){
 return <div className="mx-auto my-2 max-w-[90%] rounded-2xl bg-surface/90 px-4 py-2 text-center text-[13px] text-text">
 {m.offer?(m.mine?'Вы изменили фон':m.text)+' · '+themes[m.offer.id as keyof typeof themes]:m.acceptedOffer&&m.mine?'Вы установили обои собеседника':m.text}
 {m.offer&&!m.mine&&!m.accepted&&<button className="mx-auto mt-1 block font-semibold text-primary" onClick={()=>update(m.conversationId,{accept:m.id})}>Установить такие же</button>}
 </div>
}
export function Options({chat,gallery,close}:{chat:Appearance;gallery:()=>void;close:()=>void}){
 const wall=useLook(s=>s.wall) as Theme["id"]
 const pro=useVibexMe().data?.person.premium
 const [open,set]=useState(false),[busy,wait]=useState(false)
 async function choose(theme:Theme,file?:File){
  if(busy)return
  wait(true)
  try{
   if(file)theme.file=(await filesApi.upload(file,'post')).id
   if(await update(chat.id,{theme}))close()
  }catch{toast({title:'Не удалось загрузить фото',tone:'danger'})}finally{wait(false)}
 }
 return <div className="match-options">
 <button onClick={gallery}><RiImageLine/>Медиафайлы, ссылки, документы<RiArrowRightSLine className="ml-auto opacity-40"/></button>
 <label><RiTimerLine/>Исчезающие сообщения<select aria-label="Срок хранения новых сообщений" value={chat.ttl||0} onChange={e=>update(chat.id,{ttl:+e.target.value})}>
 {['Выкл.','10 сек','1 мин','1 час','1 день','7 дней'].map((l,i)=><option key={l} value={[0,10,60,3600,86400,604800][i]}>{l}</option>)}</select></label>
 {pro&&<><label><RiEyeOffLine/>Защита переписки<input type="checkbox" role="switch" checked={!!chat.myShield} onChange={e=>update(chat.id,{privacy:e.target.checked})}/></label>
 <p className="ml-10 text-xs text-text-secondary">Для обоих участников. Скрывает чат в превью, при сворачивании и печати. Снимки экрана в браузере возможны.</p></>}
 {chat.privacy&&!chat.myShield&&<p className='text-xs text-text-secondary'>Собеседник включил защиту переписки</p>}
 <button onClick={()=>set(true)}><RiPaintBrushLine/>Фон<span className="ml-auto text-text-secondary">{themes[chat.theme?.id||wall]}</span><RiArrowRightSLine/></button>
 {open&&<div data-gesture-owner="themes" onPointerDown={e=>e.stopPropagation()} onTouchStart={e=>e.stopPropagation()} className="absolute inset-0 z-20 flex items-end bg-black/30" onClick={()=>set(false)}>
 <section className="w-full min-w-0 rounded-t-[32px] bg-surface p-5 pb-10 text-text" onClick={e=>e.stopPropagation()}>
 <button aria-label="Закрыть" className="float-left" onClick={()=>set(false)}><RiCloseLine/></button><h3 className="text-center font-semibold">Выбрать тему</h3>
 <div className="wall-strip">
 {(Object.keys(themes) as Theme['id'][]).filter(id=>id!=='photo').map(id=><button key={id} disabled={busy} data-wall={id} aria-pressed={id===(chat.theme?.id||wall)} onClick={()=>choose({id})} className="match-preview"><i/><i/>{themes[id]}</button>)}
 </div>
 <label className="block rounded-full bg-primary/10 p-3 text-center font-semibold text-primary">{busy?'Сохранение…':'Выбрать обои из галереи'}<input type="file" accept="image/*" hidden disabled={busy} onChange={e=>{const f=e.target.files?.[0];if(f)choose({id:'photo'},f)}}/></label>
 </section></div>}
 </div>
}

import {useLook} from './preferences'
import {words} from './languages'
export function AppearanceSettings(){
 const {mode,wall,change}=useLook()
 const w=words()
 return <>
 <section className="overflow-hidden rounded-3xl bg-surface">
 <div className="sample-chat" data-wall={wall}>
 <div className="match-received"><div className="sample-quote">Match<br/>{w[6]} 👋</div>{w[7]} <small>21:20</small></div>
 <div className="match-sent">{w[8]} 😎 <small>21:20 ✓✓</small></div>
 </div>
 <div className="wall-strip" data-gesture-owner="themes">
 {(Object.keys(themes) as Theme['id'][]).filter(id=>id!=='photo').map(id=><button key={id} data-wall={id} aria-pressed={wall===id} onClick={()=>change('wall',id)} className="match-preview"><i/><i/>{themes[id]}</button>)}
 </div>
 </section>
 <section className="overflow-hidden rounded-3xl bg-surface divide-y divide-border">
 {['light','dark','system'].map((m,i)=><button key={m} className="flex items-center justify-between w-full px-5 py-4" aria-pressed={mode===m} onClick={()=>change('mode',m)}>{w[i+3]}{mode===m&&<span className="text-primary">✓</span>}</button>)}
 </section><IconChoice/></>
}
