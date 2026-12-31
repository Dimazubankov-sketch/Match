import {useEffect,useState} from 'react'
import {createPortal} from 'react-dom'
import {RiMapPin2Fill,RiTimeFill,RiReplyFill,RiShieldKeyholeFill,RiCheckboxMultipleFill,RiFlashlightFill,RiEyeFill,RiMegaphoneFill,RiCloseLine,RiCheckLine,RiVipCrownFill,RiStarFill,RiLinksFill,RiUploadCloud2Fill} from '@remixicon/react'
import {useVibex} from './store'
import {useVibexMe} from './data'
import {queryClient} from '@/lib/query'
import {api} from '@/lib/api'
import './premium.css'

export const perks=[
 [RiVipCrownFill,'#8956ed','Платный профиль','Установите цену доступа к публикациям. Ваш доход — 90% от подписок'],
 [RiStarFill,'#b358f0','Иконка приложения','Фирменный значок с короной'],
 [RiMapPin2Fill,'#f68642','Местоположение','Адрес и точка на карте в профиле'],
 [RiTimeFill,'#ef6353','Часы работы','Расписание по дням недели и статус «Открыто»'],
 [RiReplyFill,'#e94e74','Быстрые ответы','Введите / в чате, чтобы создать или вставить ответ'],
 [RiCheckboxMultipleFill,'#c453bd','Списки задач','Создавайте списки через «+» в чате и отмечайте выполненное вместе'],
 [RiFlashlightFill,'#9460f5','Всегда в сети','Постоянный онлайн в настройках конфиденциальности'],
 [RiShieldKeyholeFill,'#675df2','Защита переписки','Запрет копирования и пересылки. Чат скрывается при сворачивании и печати. Системные снимки экрана возможны'],
 [RiStarFill,'#447ef3','Истории в начале очереди','Приоритетный показ и срок от 6 до 48 часов вместо 24'],
 [RiEyeFill,'#3498df','Архив и галерея','Сохраняйте истории и смотрите список зрителей в архиве'],
 [RiLinksFill,'#29b595','Ссылки в историях','Переходы на сайт прямо из истории'],
 [RiMegaphoneFill,'#e6873d','Творческая студия','Аналитика профиля и рекламные кампании с выбором аудитории. Ваша лента и истории без рекламы']
] as const
export const limits=[['Закреплённые чаты и беседы','5','10'],['Знаков в посте или статье','3 000','6 000'],['Знаков в «О себе»','180','360'],['Аккаунты на устройстве','2','4'],['Файлы за раз','1 ГБ','4 ГБ']]

export function PremiumPage(){
 const open=useVibex(s=>s.premium)
 return open?createPortal(<Subscription/>,document.body):null
}
function Subscription(){
 const me=useVibexMe().data
 const active=me?.subscription
 const show=useVibex(s=>s.showPremium)
 const close=()=>show(false)
 const [plan,select]=useState(active?.plan||'year')
 const [busy,wait]=useState(false),[error,report]=useState('')
 useEffect(()=>{
  function key(e:KeyboardEvent){if(e.key==='Escape')close()}
  document.addEventListener('keydown',key)
  return ()=>document.removeEventListener('keydown',key)
 },[])
 async function apply(){
  wait(true);report('')
  try{
   await api.post('/api/vibex/premium',{plan:active?'cancel':plan})
   await queryClient.invalidateQueries({queryKey:['vibex']})
   await queryClient.invalidateQueries({queryKey:['vibex-auth','profiles']})
   document.querySelector('.premium')?.scrollTo({top:0,behavior:'smooth'})
  }catch{report('Не удалось изменить подписку. Попробуйте ещё раз.')}
  finally{wait(false)}
 }
 return <div role="dialog" aria-modal="true" aria-label="Подписки" className="premium" data-gesture-owner="premium">
  <button aria-label="Закрыть подписки" className="pm-close" onClick={close}><RiCloseLine/></button>
  <main>
   <section className="pm-art"><div role="img" aria-label="Match Premium. Расширенные возможности, больше свободы"/></section>
   <section className="pm-body">
    {active?<div className="pm-card pm-active"><RiVipCrownFill/><div><b>Premium подключён</b><small>{active.plan==='year'?'На год':'На месяц'} · до {new Date(active.until).toLocaleDateString('ru-RU')}</small></div></div>:
    <div className="pm-card" role="radiogroup" aria-label="Период подписки">
     {(['year','month'] as const).map(k=><button key={k} role="radio" aria-checked={plan===k} onClick={()=>select(k)}>
      <i>{plan===k&&<RiCheckLine size={15}/>}</i>
      <span>{k==='year'?<>Ежегодно <em>−16%</em><small>12 месяцев · 2 999 ₽</small></>:<>Ежемесячно<small>1 месяц · 299 ₽</small></>}</span>
      <span>{k==='year'?'249,92':'299'} ₽/мес.</span>
     </button>)}
    </div>}
    <h2>Возможности Premium</h2>
    <div className="pm-card">{perks.map(([Icon,color,title,desc])=><div className="pm-row" key={title}>
     <i style={{backgroundColor:color}}><Icon size={21}/></i><div>{title}<small>{desc}</small></div>
    </div>)}</div>
    <h2><RiUploadCloud2Fill size={21}/> Лимиты</h2>
    <div className="pm-card pm-limits"><div><span></span><small>Базовый</small><strong>Premium</strong></div>
     {limits.map(row=><div key={row[0]}><span>{row[0]}</span><span>{row[1]}</span><strong>{row[2]}</strong></div>)}</div>
    <footer>
     {error&&<p role="alert">{error}</p>}
     <button className={active?"":"pm-join"} disabled={!me||busy} onClick={apply}>{busy?'Обновляем…':active?'Отказаться от подписки':plan==='year'?'Подключить за 2 999 ₽ на год':'Подключить за 299 ₽ на месяц'}</button>
     <small>Демо без списаний · {active?'Отключение сразу':'Отмена в любой момент'}</small>
    </footer>
   </section>
  </main>
 </div>
}
