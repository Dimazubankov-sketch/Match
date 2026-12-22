import {useState,useEffect} from 'react'
import {api} from '@/lib/api'
import {queryClient} from '@/lib/query'
import {filesApi,useFileUrl,vk} from './data'
import {toast} from '@/ui/overlays'
import {RiImageLine,RiTimerLine,RiPaintBrushLine,RiEyeOffLine,RiArrowRightSLine,RiCloseLine} from '@remixicon/react'

const themes = {plain:'Без темы',orbit:'Орбита',ice:'Лёд',dusk:'Закат',mint:'Аврора',photo:'Фото'}
type Theme = {id:keyof typeof themes;file?:string}
type Appearance = {id:string;theme?:Theme;ttl?:number;privacy?:boolean}
async function update(id:string,body:object){
 try{
  const chat=await api.post('/api/vibex/chats/'+id+'/appearance',body)
  queryClient.setQueryData(vk.chat(id),chat)
  await Promise.all([vk.messages(id),vk.chats].map(queryKey=>queryClient.invalidateQueries({queryKey})))
  return true
 }catch{toast({title:'Не удалось обновить чат',tone:'danger'});return false}
}
export function useWallpaper(chat:Appearance){
 const src=useFileUrl(chat.theme?.file||null).data
 useEffect(()=>{
  if(!chat.privacy)return
  const hide=()=>document.body.classList.add('match-hidden')
  const show=()=>document.body.classList.remove('match-hidden')
  const check=()=>document.hidden?hide():show()
  check()
  window.addEventListener('blur',hide)
  window.addEventListener('focus',show)
  document.addEventListener('visibilitychange',check)
  window.addEventListener('beforeprint',hide)
  window.addEventListener('afterprint',show)
  return ()=>{show();window.removeEventListener('blur',hide);window.removeEventListener('focus',show);document.removeEventListener('visibilitychange',check);window.removeEventListener('beforeprint',hide);window.removeEventListener('afterprint',show)}
 },[chat.privacy])
 return {'data-wall':chat.theme?.id||'plain',style:src?{backgroundImage:'url('+src+')',backgroundSize:'cover',backgroundPosition:'center'}:undefined}
}
export function ChatEvent({m}:any){
 return <div className="mx-auto my-2 max-w-[90%] rounded-2xl bg-surface/90 px-4 py-2 text-center text-[13px] text-text">
 {m.offer?(m.mine?'Вы изменили фон':m.text)+' · '+themes[m.offer.id as keyof typeof themes]:m.acceptedOffer&&m.mine?'Вы установили обои собеседника':m.text}
 {m.offer&&!m.mine&&!m.accepted&&<button className="mx-auto mt-1 block font-semibold text-primary" onClick={()=>update(m.conversationId,{accept:m.id})}>Установить такие же</button>}
 </div>
}
export function Options({chat,gallery,close}:{chat:Appearance;gallery:()=>void;close:()=>void}){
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
 <label><RiEyeOffLine/>Скрывать при сворачивании<input type="checkbox" role="switch" checked={!!chat.privacy} onChange={e=>update(chat.id,{privacy:e.target.checked})}/></label>
 <p className="ml-10 text-xs text-text-secondary">Скрывает чат при потере фокуса и печати. Системные скриншоты остаются возможны.</p>
 <button onClick={()=>set(true)}><RiPaintBrushLine/>Фон<span className="ml-auto text-text-secondary">{themes[chat.theme?.id||'plain']}</span><RiArrowRightSLine/></button>
 {open&&<div className="absolute inset-0 z-20 flex items-end bg-black/30" onClick={()=>set(false)}>
 <section className="w-full min-w-0 rounded-t-[32px] bg-[#19181e] p-5 pb-10 text-white" onClick={e=>e.stopPropagation()}>
 <button aria-label="Закрыть" className="float-left" onClick={()=>set(false)}><RiCloseLine/></button><h3 className="text-center font-semibold">Выбрать тему</h3>
 <div className="flex gap-3 overflow-auto py-5 px-1">
 {(Object.keys(themes) as Theme['id'][]).filter(id=>id!=='photo').map(id=><button key={id} disabled={busy} data-wall={id} aria-pressed={id===(chat.theme?.id||'plain')} onClick={()=>choose({id})} className="match-preview"><i/><i/>{themes[id]}</button>)}
 </div>
 <label className="block rounded-full bg-white/10 p-3 text-center font-semibold text-[#c9a6ff]">{busy?'Сохранение…':'Выбрать обои из галереи'}<input type="file" accept="image/*" hidden disabled={busy} onChange={e=>{const f=e.target.files?.[0];if(f)choose({id:'photo'},f)}}/></label>
 </section></div>}
 </div>
}
