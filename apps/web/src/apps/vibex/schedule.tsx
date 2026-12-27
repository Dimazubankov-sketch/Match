import {useState} from "react"
import {RiArrowLeftSLine,RiArrowRightSLine} from "@remixicon/react"
import {Sheet} from "@/ui/overlays"

export function Schedule({initial,close,save}:{initial:number|null,close:()=>void,save:(value:number|null)=>void}){
 const initialDate=new Date(initial??Date.now()+3600000)
 const [date,select]=useState(initialDate),[month,move]=useState(new Date(initialDate.getFullYear(),initialDate.getMonth(),1))
 const [time,setTime]=useState(initialDate.toTimeString().slice(0,5)),[next,step]=useState(false)
 const today=new Date().setHours(0,0,0,0),y=month.getFullYear(),m=month.getMonth()
 const at=new Date(date).setHours(Number(time.slice(0,2)),Number(time.slice(3)),0,0)
 const valid=time&&at>Date.now()
 return <Sheet top open title="Запланировать публикацию" width={460} onClose={close}>
  {!next?<><div className="my-3 flex items-center">
   <strong className="flex-1 first-letter:uppercase">{month.toLocaleString("ru",{year:"numeric",month:"long"})}</strong>
   <button aria-label="Предыдущий месяц" disabled={month.getTime()<=today} className="p-2 disabled:opacity-25" onClick={()=>move(new Date(y,m-1,1))}><RiArrowLeftSLine/></button>
   <button aria-label="Следующий месяц" className="p-2" onClick={()=>move(new Date(y,m+1,1))}><RiArrowRightSLine/></button>
  </div><div className="grid grid-cols-7 place-items-center gap-y-2">
   {"ВС ПН ВТ СР ЧТ ПТ СБ".split(" ").map(day=><small key={day} className="text-text-secondary">{day}</small>)}
   {Array.from({length:new Date(y,m+1,0).getDate()},(_,i)=>{
    const d=new Date(y,m,i+1),active=date.toDateString()===d.toDateString()
    return <button key={i} style={{gridColumnStart:i?undefined:month.getDay()+1}} disabled={d.getTime()<today} aria-pressed={active} onClick={()=>select(d)} className={"aspect-square w-full max-w-11 rounded-full disabled:opacity-20 "+(active?"bg-text font-semibold text-surface":"")}>{i+1}</button>
   })}
  </div></>:<div className="grid justify-items-center gap-5 py-4">
   <button className="flex items-center" onClick={()=>step(false)}><RiArrowLeftSLine/>{date.toLocaleDateString("ru",{dateStyle:"long"})}</button>
   <input aria-label="Время публикации" className="rounded-xl bg-surface-secondary p-3 text-2xl" type="time" value={time} onChange={e=>setTime(e.target.value)}/>
   <small>{valid?Intl.DateTimeFormat().resolvedOptions().timeZone:"Выберите время в будущем"}</small>
  </div>}
  <button className="mt-6 w-full rounded-full bg-text py-3 font-semibold text-surface disabled:opacity-30" disabled={next&&!valid} onClick={()=>next?save(at):step(true)}>{next?"Готово":"Далее"}</button>
  {initial&&<button className="mt-3 w-full py-2 text-danger" onClick={()=>save(null)}>Убрать расписание</button>}
 </Sheet>
}
