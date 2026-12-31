import {useState} from 'react'
import {createPortal} from 'react-dom'
import {RiCloseLine,RiVipCrownLine,RiLockLine} from '@remixicon/react'
import {api} from '@/lib/api'
import {queryClient} from '@/lib/query'
import {toast} from '@/ui/overlays'
import {useVibex} from './store'
import {vk} from './data'
import {Gift} from './jelly'
import type {VibexProfileDto} from '@voidex/shared'

const rub=(amount=0)=>(amount/100).toLocaleString('ru-RU')+' ₽'
const date=(until:number)=>new Date(until).toLocaleDateString('ru-RU')
export function GiftHost(){
 const gift=useVibex(s=>s.gift)
 return gift?<GiftSheet key={gift.id} {...gift}/>:null
}
function GiftSheet({id,name}:{id:string;name:string}){
 const close=useVibex(s=>s.showGift)
 const [plan,choose]=useState<'month'|'year'>('month')
 const [busy,wait]=useState(false),[error,warn]=useState(false)
 const [key]=useState(()=>crypto.randomUUID())
 async function send(){
  wait(true);warn(false)
  try{
   const result=await api.post<{until:number}>('/api/vibex/gift/'+id,{plan,key})
   void queryClient.invalidateQueries({queryKey:vk.all})
   close(null)
   toast({title:'Подарок отправлен. Premium до '+date(result.until)})
  }catch{warn(true)}finally{wait(false)}
 }
 return createPortal(<div className="mx-mask" data-gesture-owner onClick={()=>!busy&&close(null)}>
  <section className="mx-panel text-center" role="dialog" aria-label="Подарить Premium" aria-modal="true" onClick={e=>e.stopPropagation()}>
   <button className="mx-x" disabled={busy} aria-label="Закрыть" onClick={()=>close(null)}><RiCloseLine/></button>
   <div className="mx-scroll">
    <span className="text-primary"><Gift repeat={5000} size={72}/></span>
    <h2 className="my-3 text-2xl font-bold">Подарить Premium</h2>
    <strong className="block truncate">{name}</strong>
    <p className="my-4 text-sm text-text-secondary">Подарок появится в чате. Если Premium уже есть, срок подписки продлится.</p>
    <div className="mx-chips justify-center">{(['month','year'] as const).map(p=>
     <button key={p} disabled={busy} onClick={()=>choose(p)} aria-pressed={p===plan}>{p==='month'?'Месяц · 299 ₽':'Год · 2 999 ₽'}</button>)}</div>
   </div>
   <footer>
    <p className="mb-3 text-sm text-text-secondary">Демо без списания денег и автопродления</p>
    {error&&<p role="alert">Не удалось отправить подарок</p>}
    <button className="mx-main" disabled={busy} onClick={send}>{busy?'Отправляем…':'Подарить за '+(plan==='month'?'299':'2 999')+' ₽'}</button>
   </footer>
  </section>
 </div>,document.body)
}

export function Membership({profile:p}:{profile:VibexProfileDto}){
 const [price,edit]=useState(String((p.price||29900)/100))
 const [busy,wait]=useState(false),[error,warn]=useState(false)
 const premium=useVibex(s=>s.showPremium)
 if(!p.me&&(!p.price||!p.visible))return null
 const amount=Number(price)*100
 const valid=/^[1-9]\d{0,4}$/.test(price)&&amount<=1000000
 async function apply(price:number){
  wait(true);warn(false)
  try{
   await api.post('/api/vibex/membership'+(p.me?'':'/'+p.person.id),{price})
   await queryClient.invalidateQueries({queryKey:vk.all})
   toast({title:p.me?price?'Цена сохранена':'Публикации открыты':'Подписка оформлена'})
  }catch{
   warn(true)
   void queryClient.invalidateQueries({queryKey:vk.profile(p.person.id)})
  }finally{wait(false)}
 }
 const alert=error&&<p role="alert">Не удалось обновить подписку. Проверьте цену и доступность профиля.</p>
 if(!p.me)return <section className="mx-payment">
  <strong><RiLockLine size={20}/>{p.locked?'Публикации по подписке':'Подписка до '+date(p.until!)}</strong>
  {p.locked&&(p.person.premium?<><p>Доступ ко всем обычным постам и статьям на месяц. Демо без списаний и автопродления.</p>
   <button className="mx-main" disabled={busy} onClick={()=>apply(p.price!)}>Подписаться за {rub(p.price)}</button>
  </>:<p>Автор приостановил продажу подписок.</p>)}
  {alert}
 </section>
 return <details open className="mx-payment">
  <summary><RiVipCrownLine size={21} className="text-primary"/>Платный профиль <small>{p.price?rub(p.price)+'/мес.':'Настроить'}</small></summary>
  <p>Подписка закрывает все обычные посты и статьи, включая опубликованные ранее. Истории и рекламные посты остаются открытыми. Демо без реальных платежей.</p>
  {p.person.premium?<><label>Цена за месяц, ₽
   <input value={price} inputMode="numeric" maxLength={5} onChange={e=>edit(e.target.value)}/></label>
   <p>{valid?'Комиссия Match 10% — '+rub(amount/10)+'. Вам — '+rub(amount*9/10)+' за подписку.':'Введите от 1 до 10 000 ₽ без копеек.'}</p>
   <button className="mx-main" disabled={!valid||busy||amount===p.price} onClick={()=>apply(amount)}>{p.price?'Изменить цену':'Включить платный профиль'}</button>
  </>:<>
   <p>{p.price?'Новые продажи приостановлены. Оплаченный доступ сохранится до конца срока.':'Включить платный профиль могут только авторы с Premium.'}</p>
   <button className="mx-main" onClick={()=>premium(true)}>Перейти на Premium</button>
  </>}
  {!!p.price&&<button className="mt-3 w-full p-2 font-medium text-primary" disabled={busy} onClick={()=>{if(confirm('Открыть все публикации и отключить продажу подписок?'))void apply(0)}}>Сделать профиль бесплатным</button>}
  {(!!p.price||!!p.earnings)&&<p>Активных подписчиков — {p.members}. Доход за всё время — {rub(p.earnings)}. Комиссия — {rub(p.commission)}.</p>}
  {alert}
 </details>
}
