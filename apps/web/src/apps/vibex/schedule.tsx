import {useState} from "react"
import {RiArrowLeftSLine,RiArrowRightSLine,RiArrowDownSLine} from "@remixicon/react"
import {Sheet} from "@/ui/overlays"
import {Wheel} from "./wheel"

const months="Январь Февраль Март Апрель Май Июнь Июль Август Сентябрь Октябрь Ноябрь Декабрь".split(" ")
const two=(n:number)=>String(n).padStart(2,"0")
export function Schedule({initial,close,save}:{initial:number|null,close:()=>void,save:(value:number|null)=>void}){
 const [date,select]=useState(()=>new Date(initial??Date.now()+3600000))
 const [mode,step]=useState<"date"|"month"|"time">("date")
 const today=new Date().setHours(0,0,0,0),y=date.getFullYear(),m=date.getMonth()
 const month=new Date(y,m,1),baseYear=new Date().getFullYear()-4
 const [hour,hours]=useState(date.getHours()),[minute,minutes]=useState(date.getMinutes())
 const at=new Date(y,m,date.getDate(),hour,minute)
 const valid=at.getTime()>Date.now()&&at.getHours()===hour&&at.getMinutes()===minute
 function move(year:number,index:number){
  select(old=>new Date(year,index,Math.min(old.getDate(),new Date(year,index+1,0).getDate())))
 }
 const time=mode==="time",rolling=mode==="month"
 return <Sheet top open title={time?<div className="flex items-center"><button aria-label="Назад к дате" onClick={()=>step("date")}><RiArrowLeftSLine/></button><span className="flex-1 text-center">Выберите время</span></div>:"Запланировать публикацию"} width={460} onClose={close} testId="schedule-picker">
  <div className="mx-picker" data-gesture-owner="picker">
   {time?<><p className="text-center text-sm text-text-secondary">{valid?"Ваш пост будет опубликован "+at.toLocaleString("ru",{dateStyle:"medium",timeStyle:"short"}):"Выберите время в будущем"}</p>
    <div className="mx-rollers">
     <Wheel label="Часы" count={24} value={hour} change={hours} format={two} loop/>
     <Wheel label="Минуты" count={60} value={minute} change={minutes} format={two} loop/>
    </div></>:<>
    <div className="mb-3 flex items-center">
     <button className="mr-auto flex items-center py-2 font-semibold" onClick={()=>step(rolling?"date":"month")} aria-expanded={rolling}>{months[m]} {y} г.{rolling?<RiArrowDownSLine size={18}/>:<RiArrowRightSLine size={18}/>}</button>
     {!rolling&&<><button aria-label="Предыдущий месяц" disabled={month.getTime()<=today} className="p-2 disabled:opacity-25" onClick={()=>move(y,m-1)}><RiArrowLeftSLine/></button>
     <button aria-label="Следующий месяц" className="p-2" onClick={()=>move(y,m+1)}><RiArrowRightSLine/></button></>}
    </div>
    {rolling?<div className="mx-rollers mx-month">
      <Wheel label="Месяц" count={12} value={m} change={n=>move(y,n)} format={n=>months[n]!} loop/>
      <Wheel label="Год" count={Math.max(105,y-baseYear+2)} value={y-baseYear} change={n=>move(baseYear+n,m)} format={n=>String(baseYear+n)}/>
    </div>:<div className="grid grid-cols-7 place-items-center gap-y-2">
     {"ВС ПН ВТ СР ЧТ ПТ СБ".split(" ").map(day=><small key={day} className="text-text-secondary">{day}</small>)}
     {Array.from({length:new Date(y,m+1,0).getDate()},(_,i)=>{
      const d=new Date(y,m,i+1),active=date.getDate()===i+1
      return <button key={i} style={{gridColumnStart:i?undefined:month.getDay()+1}} disabled={d.getTime()<today} aria-pressed={active} onClick={()=>select(d)} className={"aspect-square w-full max-w-11 rounded-full disabled:opacity-20 "+(active?"bg-primary font-semibold text-white":"")}>{i+1}</button>
     })}
    </div>}
   </>}
   <button className="mx-confirm" style={{background:"var(--primary)",color:"white"}} disabled={time?!valid:!rolling&&date.getTime()<today} onClick={()=>time?save(at.getTime()):step(rolling?"date":"time")}>{time?"Запланировать":"Далее"}</button>
   {initial&&<button className="mt-3 w-full py-2 text-danger" onClick={()=>save(null)}>Убрать расписание</button>}
  </div>
 </Sheet>
}
