import {useEffect,useState} from 'react'
import {createPortal} from 'react-dom'
import {useQuery} from '@tanstack/react-query'
import {RiArrowLeftSLine,RiArrowRightSLine,RiLineChartLine,RiMegaphoneLine,RiLockLine,RiWallet3Line} from '@remixicon/react'
import {api} from '@/lib/api'
import {queryClient} from '@/lib/query'
import {useVibexMe,vk} from './data'
import {useVibex} from './store'
import './creator-studio.css'

type Template={price:number;topic:string;hours:number}
type Wallet={balance:number;topics:string[];template:Template}
const states={active:'Идёт показ',paused:'На паузе',empty:'Недостаточно средств',ended:'Завершена',scheduled:'Запланирована'}
type Campaign=Template&{id:string;title:string;status:keyof typeof states;kind:'story'|'post';start:number;end:number;spent:number;views:number}
const metrics={posts:'Просмотры публикаций',profile:'Просмотры профиля',stories:'Просмотры историй',likes:'Мэтчи',comments:'Комментарии',reposts:'Репосты',bookmarks:'В закладки',follows:'Новые подписки'}
type Metric=keyof typeof metrics
type Data=Wallet&{today:string;metrics:Record<string,Partial<Record<Metric,number>>>;followers:number;content:{id:string;title:string;views:number;created:string;story:boolean}[];campaigns:Campaign[]}
const url='/api/vibex/studio'
const rub=(value:number)=>(value/100).toLocaleString('ru-RU',{maximumFractionDigits:2})+' ₽'
const stamp=(date:number|string)=>new Date(date).toLocaleString('ru-RU',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})
export function useAdWallet(enabled:boolean){
 const {data}=useQuery({queryKey:['vibex','wallet'],queryFn:()=>api.get<Wallet>(url+'/wallet'),enabled,staleTime:0,refetchInterval:15000})
 const ready=!!data&&data.balance>=data.template.price
 const hint=!data?'Проверяем баланс…':ready?rub(data.template.price)+' за показ · '+data.template.hours+' ч · '+(data.template.topic||'Все интересы'):'Пополните баланс в разделе «Творческая студия → Реклама»'
 return {ready,hint}
}

export function Interests(){
 const [busy,set]=useState(false),[error,report]=useState(false)
 const key=['vibex','interests']
 const {data}=useQuery({queryKey:key,queryFn:()=>api.get<{topics:string[];chosen:string[]}>('/api/vibex/interests')})
 async function toggle(t:string){
  if(!data||busy)return
  set(true);report(false)
  const topics=data.chosen.includes(t)?data.chosen.filter(x=>x!==t):[...data.chosen,t]
  try{
   queryClient.setQueryData(key,await api.post('/api/vibex/interests',{topics}))
   for(const queryKey of [vk.feed,vk.stories])void queryClient.invalidateQueries({queryKey})
  }catch{report(true)}finally{set(false)}
 }
 return <details className="py-3"><summary className="cursor-pointer">Мои интересы</summary>
  <p className="my-2 text-sm text-text-secondary">Выберите темы для рекламных рекомендаций. Без выбора показываем только рекламу для всех.</p>
  <div className="cs-pills flex-wrap">{data?.topics.map(t=><button key={t} disabled={busy} aria-pressed={data.chosen.includes(t)} onClick={()=>toggle(t)}>{t}</button>)}</div>
  {error&&<p role="alert">Не удалось сохранить интересы</p>}</details>
}

type Page='menu'|'analytics'|'ads'
export function CreatorStudio(){
 const open=useVibex(s=>s.studio)
 return open?createPortal(<Studio/>,document.body):null
}
function Studio(){
 const [page,go]=useState<Page>('menu')
 const pro=!!useVibexMe().data?.person.premium
 const show=useVibex(s=>s.showStudio),subscribe=useVibex(s=>s.showPremium)
 const back=()=>page==='menu'?show(false):go('menu')
 useEffect(()=>{
  function key(e:KeyboardEvent){if(e.key==='Escape')back()}
  document.addEventListener('keydown',key)
  return ()=>document.removeEventListener('keydown',key)
 },[page])
 const query=useQuery({queryKey:['vibex','studio'],queryFn:()=>api.get<Data>(url),enabled:pro&&page!=='menu',refetchInterval:15000})
 const titles={menu:'Творческая студия',analytics:'Аналитика',ads:'Реклама'}
 return <div role="dialog" aria-modal="true" aria-label={titles[page]} className="cs" data-gesture-owner="studio">
  <header><button onClick={back} aria-label="Назад"><RiArrowLeftSLine size={28}/></button><h1>{titles[page]}</h1></header>
  <main key={page}>
   {page==='menu'||!pro?<><section>{(['analytics','ads'] as const).map((key,i)=>
    <button className="cs-nav" key={key} onClick={()=>pro?go(key):(show(false),subscribe(true))}>
     <i>{i?<RiMegaphoneLine/>:<RiLineChartLine/>}</i><span>{titles[key]}<small>{i?'Баланс, аудитория и кампании':'Просмотры, реакции и подписки'}</small></span>
     {pro?<RiArrowRightSLine/>:<RiLockLine size={18}/>}</button>)}</section>
    {!pro&&<p>Аналитика и продвижение доступны с Match Premium.</p>}</>:
    query.isError?<button onClick={()=>query.refetch()}>Не удалось загрузить. Повторить</button>:
    !query.data?<p>Загрузка…</p>:page==='analytics'?<Analytics data={query.data}/>:<Ads data={query.data} reload={async()=>{await query.refetch()}}/>}
  </main>
 </div>
}

function Analytics({data:d}:{data:Data}){
 const [days,range]=useState(28),[tab,change]=useState(0),[metric,select]=useState<Metric>('posts')
 const groups:Metric[][]=[Object.keys(metrics) as Metric[],['posts','stories','likes','comments','reposts','bookmarks'],['profile','stories','posts'],['follows']]
 const keys=groups[tab]
 const dates=Array.from({length:days*2},(_,i)=>new Date(Date.parse(d.today)-(days*2-i-1)*86400000).toISOString().slice(0,10))
 const label=(date:string)=>new Date(date).toLocaleDateString('ru-RU',{day:'numeric',month:'short',timeZone:'UTC'})
 const series=(key:Metric)=>dates.map(date=>d.metrics[date]?.[key]||0)
 const sum=(a:number[])=>a.reduce((n,x)=>n+x,0)
 const values=series(metric).slice(days)
 const max=Math.max(...values,1)
 const points=values.map((x,i)=>[i*300/(days-1),115-x/max*103].join(',')).join(' ')
 const [hover,point]=useState<number|null>(null)
 const idx=Math.min(hover??days-1,days-1)
 return <>
  <div className="cs-tabs">{['Обзор','Контент','Зрители','Подписчики'].map((x,i)=><button key={x} aria-pressed={tab===i} onClick={()=>{change(i);select(groups[i][0])}}>{x}</button>)}</div>
  <div className="cs-pills">{[7,28,60,365].map(n=><button key={n} aria-pressed={days===n} onClick={()=>{range(n);point(null)}}>{n} дней</button>)}</div>
  <section>
   <h2>{tab===3?'Подписчиков сейчас · '+d.followers:'Основные метрики'}</h2>
   <small>{label(dates[days])} — {label(d.today)} · к предыдущему периоду</small>
   <div className="cs-grid">{keys.map(key=>{
    const a=series(key),n=sum(a.slice(days)),before=sum(a.slice(0,days)),diff=n-before
    return <button key={key} aria-pressed={metric===key} onClick={()=>select(key)}>
     {metrics[key]}<strong>{n.toLocaleString('ru')}</strong><span>{diff>0?'↑ +':diff<0?'↓ ':''}{diff}{before?' ('+Math.round(100*diff/before)+'%)':''}</span>
    </button>
   })}</div>
   <b>{metrics[metric]}</b><small>{label(dates[days+idx])} · {values[idx]}</small>
   <svg viewBox="0 0 300 120" className="cs-graph" role="img" aria-label={metrics[metric]} onPointerMove={e=>{
    const r=e.currentTarget.getBoundingClientRect()
    point(Math.max(0,Math.round((e.clientX-r.left)/r.width*(days-1))))
   }}>
    <defs><linearGradient id="cs-fill" x2="0" y2="1"><stop stopColor="currentColor" stopOpacity=".23"/><stop offset="1" stopColor="currentColor" stopOpacity=".01"/></linearGradient></defs>
    {[12,46,80,115].map(y=><path key={y} d={'M0 '+y+'h300'} stroke="currentColor" opacity=".16" strokeDasharray="3 3"/>)}
    <polygon points={'0,115 '+points+' 300,115'} fill="url(#cs-fill)"/>
    <polyline points={points} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"/>
    <circle cx={idx*300/(days-1)} cy={115-values[idx]/max*103} r="3" fill="currentColor"/>
   </svg>
   <small className="flex justify-between"><span>{label(dates[days])}</span><span>{label(d.today)}</span></small>
  </section>
  {tab===1&&<section><h2>Публикации за период</h2><small>Уникальные зрители за всё время</small>
   {d.content.filter(x=>Date.parse(x.created)+10800000>=Date.parse(dates[days])).sort((a,b)=>b.views-a.views).map(x=><div className="cs-entry" key={x.id}><b>{x.title}</b><small>{stamp(x.created)} · {x.views} зрителей</small></div>)}
  </section>}
  <p>Данные с момента запуска студии, по московскому времени. Свои просмотры не учитываются.</p>
 </>
}

function Ads({data:d,reload}:{data:Data;reload:()=>Promise<void>}){
 const [amount,fund]=useState('100'),[price,rate]=useState(String(d.template.price/100)),[hours,duration]=useState(String(d.template.hours)),[topic,target]=useState(d.template.topic)
 const [busy,wait]=useState(false),[notice,say]=useState('')
 async function send(action:string,body:unknown,message:string){
  if(busy)return
  wait(true);say('')
  try{
   await api.post(url+'/'+action,body)
   await reload()
   void queryClient.invalidateQueries({queryKey:['vibex','wallet']})
   say(message)
  }catch{say('Не удалось сохранить изменения. Проверьте данные и повторите.')}
  finally{wait(false)}
 }
 return <>
  <section className="cs-wallet">
   <div className="flex items-center gap-2"><RiWallet3Line/>Биллинг</div>
   <strong>{rub(d.balance)}</strong>
   <form onSubmit={e=>{e.preventDefault();void send('deposit',{amount:Math.round(Number(amount)*100)},'Баланс пополнен')}}>
    <input type="number" aria-label="Сумма пополнения в рублях" min=".01" step=".01" max="100000" required value={amount} onChange={e=>fund(e.target.value)}/>
    <button disabled={busy}>Пополнить ₽</button>
   </form>
   <small>Демо-кошелёк. Реальные деньги не списываются.</small>
  </section>
  {notice&&<div role="status">{notice}</div>}
  <section><h2>Новые кампании</h2>
   <small>Сохраните настройки и включите «Реклама» при создании поста или истории.</small>
   <form onSubmit={e=>{e.preventDefault();void send('settings',{topic,hours:Number(hours),price:Math.round(Number(price)*100)},'Настройки сохранены')}}>
    <div className="cs-grid">
     <label>₽ за показ<input type="number" min=".01" step=".01" max="10000" required value={price} onChange={e=>rate(e.target.value)}/></label>
     <label>Часов<input type="number" min="1" max="720" required value={hours} onChange={e=>duration(e.target.value)}/></label>
    </div>
    <label>Аудитория<select value={topic} onChange={e=>target(e.target.value)}><option value="">Все без Premium</option>{d.topics.map(t=><option key={t}>{t}</option>)}</select></label>
    <small>Темы выбирают зрители в настройках конфиденциальности. Показ истории заканчивается вместе с ней.</small>
    <button className="cs-primary" disabled={busy}>Сохранить настройки</button>
   </form>
  </section>
  <section><h2>Кампании · {d.campaigns.length}</h2><small>При нехватке средств показы приостановятся до пополнения. Срок кампании при этом не изменится.</small>
   {d.campaigns.map(c=><div className="cs-entry" key={c.id}>
    <div className="flex items-center justify-between gap-2 text-sm"><span>{c.kind==='story'?'История':'Пост'}</span><b className="text-primary">{states[c.status]}</b></div>
    <b>{c.title}</b>
    <small>{c.topic||'Все интересы'} · {rub(c.price)} за показ · до {stamp(c.end)}</small>
    <p>Показов · {c.views}　Расход · {rub(c.spent)}</p>
    {c.status!=='ended'&&<button className="cs-primary" disabled={busy} onClick={()=>send('pause/'+c.id,{paused:c.status!=='paused'},'Кампания обновлена')}>{c.status==='paused'?'Возобновить':'Остановить'}</button>}
   </div>)}
  </section>
 </>
}
