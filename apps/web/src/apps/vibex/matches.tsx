import {useState} from 'react'
import {createPortal} from 'react-dom'
import {useQuery} from '@tanstack/react-query'
import {RiCheckLine,RiCloseLine,RiEqualizerLine,RiChat1Line,RiUserAddLine,RiNewspaperLine,RiBasketballLine,RiMusic2Line,RiCodeSSlashLine,RiGamepadLine,RiCameraLine,RiMovieLine,RiPlaneLine,RiBookOpenLine,RiCpuLine,RiPaletteLine,RiBankLine,RiTShirtLine,RiRestaurantLine,RiCarLine,RiHeartPulseLine,RiFootballLine,RiEmojiStickerLine,RiRocketLine,RiVideoLine,RiGraduationCapLine,RiScissorsLine,RiBearSmileLine,RiFlaskLine,RiBrushLine,RiRobotLine,RiBriefcaseLine,RiLayoutLine} from '@remixicon/react'
import {api} from '@/lib/api'
import {queryClient} from '@/lib/query'
import {toast} from '@/ui/overlays'
import {VibexAvatar as Avatar} from '@/brand/brand'
import {openDirect,useFollow,useVibexMe,vk} from './data'
import {useVibex} from './store'
import type {VibexChatDto,VibexPersonDto} from '@voidex/shared'
import './matches.css'

const icons:Record<string,typeof RiMusic2Line>={
 Новости:RiNewspaperLine,Спорт:RiBasketballLine,Музыка:RiMusic2Line,Разработка:RiCodeSSlashLine,
 Игры:RiGamepadLine,Фотография:RiCameraLine,Кино:RiMovieLine,Путешествия:RiPlaneLine,Книги:RiBookOpenLine,
 Технологии:RiCpuLine,Дизайн:RiPaletteLine,Финансы:RiBankLine,Мода:RiTShirtLine,Еда:RiRestaurantLine,
 Авто:RiCarLine,Здоровье:RiHeartPulseLine,Футбол:RiFootballLine,Мемы:RiEmojiStickerLine,Стартапы:RiRocketLine,
 Видео:RiVideoLine,Образование:RiGraduationCapLine,Монтаж:RiScissorsLine,Животные:RiBearSmileLine,
 Наука:RiFlaskLine,Искусство:RiBrushLine,ИИ:RiRobotLine,Бизнес:RiBriefcaseLine,'UI/UX':RiLayoutLine
}
type Choices={topics:string[];chosen:string[];goals:string[];goal:string;enabled:boolean}
export function InterestHost(){
 const me=useVibexMe().data
 const editing=useVibex(s=>s.interests)
 const close=useVibex(s=>s.showInterests)
 const first=!!me?.chooseInterests
 const prefs=useQuery({queryKey:['vibex','interests',me?.person.id],queryFn:()=>api.get<Choices>('/api/vibex/interests'),enabled:!!me&&(editing||first)})
 if(!me||(!first&&!editing))return null
 return createPortal(<div className="mx-mask" data-gesture-owner onClick={()=>!first&&close(false)}>
  <section className="mx-panel" role="dialog" aria-modal="true" aria-label="Интересы и мэтчи" onClick={e=>e.stopPropagation()}>
  {!first&&<button aria-label="Закрыть" className="mx-x" onClick={()=>close(false)}><RiCloseLine/></button>}
  {prefs.data?<InterestForm key={me.person.id} prefs={prefs.data} first={first} close={()=>close(false)}/>:
   <button className="p-8" onClick={()=>prefs.refetch()}>{prefs.isError?'Не удалось загрузить темы. Повторить':'Загружаем темы…'}</button>}
  </section>
 </div>,document.body)
}
function InterestForm({prefs,first,close}:{prefs:Choices;first:boolean;close:()=>void}){
 const [topics,choose]=useState(prefs.chosen)
 const [goal,select]=useState(prefs.goal)
 const [enabled,set]=useState(prefs.enabled)
 const [busy,wait]=useState(false),[error,warn]=useState(false)
 async function save(){
  wait(true);warn(false)
  try{
   const updated=await api.post<Choices>('/api/vibex/interests',{topics,goal,enabled,complete:true})
   queryClient.setQueriesData({queryKey:['vibex','interests']},updated)
   queryClient.setQueryData(vk.me,(old:ReturnType<typeof useVibexMe>['data'])=>old&&{...old,chooseInterests:false})
   close()
   for(const k of ['feed','stories','follows','suggested','matches'])void queryClient.invalidateQueries({queryKey:['vibex',k]})
  }catch{warn(true)}finally{wait(false)}
 }
 return <>
  <div className="mx-scroll">
   <h1>{first?<>Укажите свои<br/>интересы</>:'Интересы и мэтчи'}</h1>
   <p className="mb-6 mt-4 text-text-secondary">Выберите минимум 3 темы для ленты</p>
   <div className="mx-chips">{prefs.topics.map(name=>{
    const active=topics.includes(name),Icon=active?RiCheckLine:icons[name]||RiPaletteLine
    return <button key={name} aria-pressed={active} onClick={()=>choose(active?topics.filter(t=>t!==name):[...topics,name])}><Icon size={19}/>{name}</button>
   })}</div>
   <h3>Кого хотите найти?</h3>
   <div className="mx-chips">{prefs.goals.map(name=><button key={name} aria-pressed={goal===name} onClick={()=>select(goal===name?'':name)}>{name}</button>)}</div>
   <label className="mt-7 flex items-center justify-between font-semibold">Участвовать в мэтчах<input type="checkbox" role="switch" checked={enabled} onChange={()=>set(!enabled)}/></label>
   <p className="mt-2 text-sm text-text-secondary">В рекомендациях другим людям видны общие темы и подходящая цель. Переписка не учитывается. Отключите мэтчи, чтобы оставить только подбор контента.</p>
  </div>
  <footer>{error&&<p role="alert">Не удалось сохранить. Попробуйте ещё раз.</p>}
   <button className="mx-main" onClick={save} disabled={busy||topics.length<3}>{busy?'Сохраняем…':first?'Продолжить':'Сохранить'}{topics.length>0&&topics.length<3?' · '+topics.length+'/3':''}</button>
  </footer>
 </>
}
export type Detail={tags:string[];reason:string;percent:number}
type Candidate={author:boolean;person:VibexPersonDto;detail:Detail;canMessage:boolean}
export function Why({detail:d}:{detail:Detail}){
 return <div className="mx-why"><b>Мэтч {d.percent}%</b><span>{d.reason}</span>
  {d.tags.length>0&&<div>{d.tags.map(t=><em key={t}>{t}</em>)}</div>}
 </div>
}
function Card({item:{person:p,detail,canMessage}}:{item:Candidate}){
 const push=useVibex(s=>s.push),open=useVibex(s=>s.openChat),follow=useFollow(p.id)
 const [busy,wait]=useState(false)
 async function greet(){
  wait(true)
  try{open((await openDirect(p.id)).id)}catch{toast({title:'Сейчас нельзя начать чат',tone:'danger'})}finally{wait(false)}
 }
 return <article className="mx-person">
  <button className="flex w-full items-start gap-3 text-left" onClick={()=>push({kind:'person',id:p.id})}>
   <Avatar name={p.name} userId={p.id} version={p.avatarVersion} size={58}/>
   <div className="min-w-0 flex-1"><strong className="block truncate">{p.name}</strong><small className="block truncate text-text-secondary">{p.address}</small>
    <Why detail={detail}/></div>
  </button>
  <div className="mx-actions">
   {canMessage&&<button disabled={busy} onClick={greet}><RiChat1Line size={16}/>Познакомиться</button>}
   <button disabled={follow.isPending} onClick={()=>follow.mutate(true,{onError:()=>toast({title:'Не удалось подписаться'})})}><RiUserAddLine size={16}/>Подписаться</button>
  </div>
 </article>
}
type Discovery={id:string;title:string;tags:string[];author?:string;count?:number}
function Result({row}:{row:Discovery}){
 const push=useVibex(s=>s.push),open=useVibex(s=>s.openChat)
 const [busy,wait]=useState(false)
 async function join(){
  wait(true)
  try{
   const chat=await api.post<VibexChatDto|{pending:true}>('/api/vibex/groups/join',{id:row.id})
   if('pending' in chat)return toast({title:'Заявка на вступление отправлена'})
   queryClient.setQueryData(vk.chat(chat.id),chat)
   void queryClient.invalidateQueries({queryKey:vk.chats})
   void queryClient.invalidateQueries({queryKey:['vibex','follows','matches']})
   open(chat.id)
  }catch{toast({title:'Не удалось вступить в беседу',tone:'danger'})}finally{wait(false)}
 }
 return <article className="mx-person">
  <small className="text-primary">{row.tags.join(' · ')}</small>
  <strong className="my-2 block">{row.title}</strong>
  <div className="flex items-center justify-between gap-2">
   <small className="truncate text-text-secondary">{row.author||'Участников — '+row.count}</small>
   <button className="rounded-full bg-primary px-4 py-2 font-medium text-white" disabled={busy} onClick={()=>row.author?push({kind:'post',id:row.id}):join()}>{row.author?'Открыть пост':'Вступить'}</button>
  </div>
 </article>
}
export function MatchList({feed=false,q=''}:{feed?:boolean;q?:string}){
 const edit=useVibex(s=>s.showInterests)
 const [more,set]=useState(false)
 const [category,select]=useState('Люди')
 const {data,isError,refetch}=useQuery({queryKey:['vibex','follows','matches'],queryFn:()=>api.get<{enabled:boolean;items:Candidate[];projects:Discovery[];groups:Discovery[]}>('/api/vibex/matches'),staleTime:15000})
 const found=category==='Проекты'?data?.projects:category==='Сообщества'?data?.groups:null
 const other=found?.filter(row=>[row.title,row.author,...row.tags].join(' ').toLowerCase().includes(q.toLowerCase()))
 const items=(data?.items||[]).filter(c=>category!=='Авторы'||c.author).filter(({person:p,detail:d})=>[p.name,p.address,...d.tags,d.reason].join(' ').toLowerCase().includes(q.toLowerCase()))
 if(feed&&!items.length)return null
 return <section className="mx-list" data-feed={feed}>
  <div className="flex items-center justify-between gap-2">
   <strong>Мэтчи по интересам</strong>
   {!feed&&<button className="flex min-h-10 items-center gap-1 text-sm font-medium text-primary" onClick={()=>edit(true)}><RiEqualizerLine size={17}/>Интересы</button>}
  </div>
  {!feed&&<div className="mx-filter">{['Люди','Авторы','Проекты','Сообщества'].map(t=>
    <button key={t} aria-pressed={category===t} onClick={()=>select(t)}>{t}</button>
  )}</div>}
  {found&&<small className="text-text-secondary">{category==='Проекты'?'Посты о проектах и поиске команды по вашим темам':'Открытые беседы по вашим интересам'}</small>}
  {!feed&&!found&&<details><summary>Как считаются совпадения?</summary>Сравниваем выбранные темы, учитываем подходящие цели, тематику публикаций, ваши подписки, реакции и сохранения. Процент показывает сходство интересов. «Познакомиться» открывает чат без отправки сообщения.</details>}
  {(!feed||items.length>0)&&<div className="mx-results" data-gesture-owner>
   {isError?<button onClick={()=>refetch()}>Повторить загрузку</button>:!data?'Ищем совпадения…':!data.enabled?'Мэтчи отключены. Включите их в интересах.':other?other.length?other.map(row=><Result key={row.id} row={row}/>):'По этим темам пока ничего нет.':!items.length?'Пока нет совпадений. Попробуйте другие темы или измените запрос.':
    items.slice(0,feed&&!more?1:items.length).map(item=><Card key={item.person.id} item={item}/>)}
  </div>}
  {feed&&items.length>1&&<button className="mt-2 w-full py-1 text-sm font-medium text-primary" onClick={()=>set(!more)}>{more?'Свернуть':'Ещё мэтчи · '+(items.length-1)}</button>}
 </section>
}
