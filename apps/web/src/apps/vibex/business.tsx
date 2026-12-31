import {WorldMap,mapsUrl} from './maps'
import {useEffect,useState} from 'react'
import {RiMapPin2Line,RiTimeLine,RiArrowDownSLine} from '@remixicon/react'
import type {Business} from '@voidex/shared'
type Point={lat:number;lon:number}
type Place=NonNullable<Business['location']>
const cities:Record<string,Point>={
 'Тула':{lat:54.193,lon:37.617},'Москва':{lat:55.753,lon:37.62},'Санкт-Петербург':{lat:59.938,lon:30.315},'Казань':{lat:55.796,lon:49.106},'Екатеринбург':{lat:56.838,lon:60.605},'Сочи':{lat:43.585,lon:39.724},'Новосибирск':{lat:55.03,lon:82.92},'Минск':{lat:53.9,lon:27.56},'Лондон':{lat:51.507,lon:-0.127},'Нью-Йорк':{lat:40.713,lon:-74.006},'Дубай':{lat:25.2,lon:55.27}
}
const days=['Понедельник','Вторник','Среда','Четверг','Пятница','Суббота','Воскресенье']
const localZone=Intl.DateTimeFormat().resolvedOptions().timeZone||'Europe/Moscow'
const coords=(p:Point)=>p.lat.toFixed(5)+', '+p.lon.toFixed(5)
const clamp=(n:number)=>Math.max(-85.05112,Math.min(85.05112,n))
function Location({place,save}:{place?:Place|null;save:(v:Place|null)=>void}){
 const [address,write]=useState(place?.address||''),[results,list]=useState<Place[]>([]),[note,info]=useState('')
 const [point,move]=useState<Point>(place||cities['Москва']!)
 useEffect(()=>{if(place){move(place);write(place.address)}},[place?.lat,place?.lon])
 function pick(p:Point,label=address){move(p);write(label);save({...p,address:label});list([]);info('')}
 async function search(){
  const value=address.trim()
  if(!value||note==='Ищем…')return
  const pair=value.split(/[,; ]+/).map(Number)
  if(pair.length===2&&Math.abs(pair[0])<=85.05112&&Math.abs(pair[1])<=180)return pick({lat:pair[0],lon:pair[1]},'')
  info('Ищем…');list([])
  const options=Object.entries(cities).filter(([k])=>value.toLowerCase().includes(k.toLowerCase())).map(([address,p])=>({...p,address}))
  try{
   const res=await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=4&accept-language=ru&q='+encodeURIComponent(value),{signal:AbortSignal.timeout(6500)})
   if(!res.ok)throw Error()
   const hits=(await res.json()).map((p:any)=>({address:String(p.display_name).slice(0,250),lat:clamp(+p.lat),lon:+p.lon}))
   if(hits.length){list(hits);info('Выберите адрес');return}
  }catch{}
  list(options);info(options.length?'Есть центр города. Уточните точку вручную.':'Не удалось найти адрес. Поставьте метку или введите координаты.')
 }
 return <div className="grid gap-2 pb-4">
  <div className="flex gap-2"><input value={address} maxLength={250} placeholder="Адрес или широта, долгота" onChange={e=>{write(e.target.value);if(place)save({...place,address:e.target.value})}} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();void search()}}}/>
  <button type="button" className="text-primary" onClick={search}>Найти</button></div>
  {note&&<small>{note}</small>}
  {results.map((p,i)=><button type="button" key={i} className="text-left text-sm text-primary" onClick={()=>pick(p,p.address)}>{p.address}</button>)}
  <WorldMap point={point} select={p=>pick(p)}/>
  <small>Нажмите на карту, чтобы указать точку. Поиск адреса выполняет OpenStreetMap.</small>
  {place&&<div className="flex items-center justify-between text-sm"><span>{coords(place)}</span><button type="button" className="text-red-500" onClick={()=>{save(null);write('')}}>Удалить адрес</button></div>}
 </div>
}
export function BusinessEditor({value:v,onChange:set}:{value:Business;onChange:(b:Business)=>void}){
 const week=v.hours
 return <div className="business">
 <details><summary><RiMapPin2Line/>Местоположение<RiArrowDownSLine/></summary><Location place={v.location} save={location=>set({...v,location})}/></details>
 <details><summary><RiTimeLine/>Часы работы<RiArrowDownSLine/></summary>
  <label className="flex items-center gap-2 py-2"><input type="checkbox" checked={!!week} onChange={e=>set({...v,zone:localZone,hours:e.target.checked?days.map((_,i)=>i<5?['09:00','18:00']:null):null})}/>Показывать расписание</label>
  {week&&<><small>{v.zone} · одинаковое время означает круглосуточно</small>
  {days.map((day,i)=>{
   const slot=week[i]
   const update=(row:[string,string]|null)=>set({...v,hours:week.map((d,j)=>i===j?row:d)})
   return <div className="flex flex-wrap items-center gap-1 py-2" key={day}><label className="mr-auto flex gap-1"><input type="checkbox" checked={!!slot} onChange={e=>update(e.target.checked?['09:00','18:00']:null)}/>{day}</label>
    {slot?<><input aria-label={day+' с'} type="time" value={slot[0]} onChange={e=>update([e.target.value||slot[0],slot[1]])}/>–<input type="time" aria-label={day+' до'} value={slot[1]} onChange={e=>update([slot[0],e.target.value||slot[1]])}/></>:<small>Выходной</small>}</div>
  })}</>}
 </details>
 </div>
}
// Keep the full search result for editing and navigation.
function shortAddress(address:string){
 const parts=address.split(',').map(s=>s.trim()).filter(Boolean)
 if(parts.length<=3)return address
 const house=parts.find(s=>/^\d{1,4}([а-яa-z]|\s?[к/]\s?\d+)?$/i.test(s))
 const road=parts.find(s=>/(?:улица|ул\.|переулок|площадь|шоссе|проспект|проезд|бульвар|набережная|street|road|avenue)/i.test(s))
 const city=parts.find(s=>s!==road&&s!==house&&parts.includes("городской округ "+s))
 const rest=parts.filter(s=>s!==house&&s!==road&&!/округ|район|область|муниципал|республика|^\d+$|россия|области/i.test(s))
 return [road||rest.shift(),house,city||rest[0]].filter(Boolean).join(', ')||parts.slice(0,2).join(', ')
}
export function BusinessCard({value:v}:{value:Business}){
 const [time,tick]=useState(new Date())
 useEffect(()=>{const timer=setInterval(()=>tick(new Date()),30000);return ()=>clearInterval(timer)},[])
 const p=v.location
 const parts=new Intl.DateTimeFormat('en-GB',{timeZone:v.zone||localZone,weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(time)
 const part=(type:string)=>parts.find(p=>p.type===type)?.value||''
 const day=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].indexOf(part('weekday')),t=part('hour')+':'+part('minute')
 const today=v.hours?.[day],prev=v.hours?.[(day+6)%7]
 const open=(today&&(today[0]===today[1]||t>=today[0]&&(today[0]>today[1]||t<today[1])))||(prev&&prev[0]>prev[1]&&t<prev[1])
 return <div className="business text-left">
 {v.hours&&<details><summary><RiTimeLine/>Часы работы <span className={open?'text-green-500':'text-text-secondary'}>{open?'Открыто':'Закрыто'}</span><RiArrowDownSLine/></summary>
 {v.hours.map((d,i)=><div className={'flex justify-between py-1 '+(i===day?'font-bold':'')} key={i}>{days[i]}<span>{!d?'Выходной':d[0]===d[1]?'Круглосуточно':d.join(' – ')}</span></div>)}<small>{v.zone}</small></details>}
 {p&&<details open><summary><RiMapPin2Line/><span className="min-w-0 flex-1 line-clamp-2 break-words" title={p.address}>{shortAddress(p.address)||coords(p)}</span><RiArrowDownSLine/></summary><WorldMap point={p}/><a className="block py-3 text-primary" href={mapsUrl(p,shortAddress(p.address))} target="_blank" rel="noreferrer">Открыть в Voidex Maps ↗</a></details>}
 </div>
}
