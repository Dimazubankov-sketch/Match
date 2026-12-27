import {Wheel} from "./wheel"
import {useState,useRef,useEffect} from "react"
import {RiImageLine,RiAddLine,RiCloseLine,RiArrowDownSLine,RiCheckLine} from "@remixicon/react"
import type {VibexFileDto,PollDraft,PollResult} from "@voidex/shared"
import {api} from "@/lib/api"
import {queryClient} from "@/lib/query"
import {Sheet,toast} from "@/ui/overlays"
import {filesApi,useFileUrl,vk} from "./data"
import {Lightbox} from "./media"

export const newPoll=():PollDraft=>({minutes:1440,options:[{label:""},{label:""}]})
export const ready=(p:PollDraft)=>p.minutes>0&&p.minutes<=10080&&p.options.every(o=>o.label.trim()&&!o.busy)
function Photo({file}:{file:VibexFileDto}){
 const {data}=useFileUrl(file.id)
 return <img className="size-full rounded-xl object-cover" src={data||undefined} alt="Фото варианта"/>
}
const problem=()=>toast({title:"Не удалось сохранить. Проверьте подключение и повторите.",tone:"danger"})
export function PollEditor({value,set}:{value:PollDraft,set:React.Dispatch<React.SetStateAction<PollDraft|null>>}){
 const [expanded,expand]=useState(false)
 const {options,minutes}=value
 const parts=[Math.floor(minutes/1440),Math.floor(minutes/60)%24,minutes%60]
 const locked=options.some(o=>o.busy)
 function patch(i:number,changes:Partial<PollDraft["options"][number]>){
  set(p=>p&&({...p,options:p.options.map((o,n)=>n===i?{...o,...changes}:o)}))
 }
 async function photo(i:number,file:File){
  if(!/^image\/(jpeg|png|webp|gif)$/.test(file.type)||file.size>50000000)return toast({title:"Выберите JPG, PNG, GIF или WebP до 50 МБ"})
  patch(i,{busy:true})
  try{patch(i,{photo:await filesApi.upload(file,"post")})}catch{problem()}finally{patch(i,{busy:false})}
 }
 return <div className="my-3 rounded-2xl border border-border text-text">
  <div className="grid gap-3 p-3">{options.map((o,i)=><div key={i} className="flex items-center gap-2">
   {o.photo?<button aria-label="Убрать фото" className="size-11 shrink-0" onClick={()=>patch(i,{photo:undefined})}><Photo file={o.photo}/></button>:
    <label className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-xl bg-surface-secondary">{o.busy?"…":<RiImageLine size={21}/>}<input aria-label={"Фото "+(i+1)} type="file" className="sr-only" accept="image/jpeg,image/png,image/webp,image/gif" disabled={locked} onChange={e=>{const file=e.target.files?.[0];if(file)void photo(i,file);e.target.value=""}}/></label>}
   <textarea rows={1} className="mx-poll-field min-h-11 max-h-32 py-2 min-w-0 flex-1 rounded-xl border border-border bg-transparent px-3 text-base" placeholder={"Вариант "+(i+1)} value={o.label} maxLength={100} onChange={e=>{const el=e.currentTarget;el.style.height="auto";el.style.height=el.scrollHeight+2+"px";patch(i,{label:el.value})}}/>
   {i===options.length-1&&options.length<10?<button aria-label="Добавить вариант" className="text-primary" disabled={locked} onClick={()=>set({...value,options:[...options,{label:""}]})}><RiAddLine/></button>:
    <button aria-label={options.length===2?"Убрать опрос":"Удалить вариант"} disabled={locked} onClick={()=>set(options.length===2?null:{...value,options:options.filter((_,j)=>j!==i)})}><RiCloseLine/></button>}
  </div>)}</div>
  <button className="flex w-full items-center gap-1 border-t border-border p-3 text-sm" onClick={()=>expand(!expanded)} aria-expanded={expanded}><b className="mr-auto">Длительность опроса</b>{[parts[0]?parts[0]+" "+(parts[0]===1?"день":parts[0]!<5?"дня":"дней"):"",parts[1]?parts[1]+" ч":"",parts[2]||!minutes?parts[2]+" мин":""].filter(Boolean).join(" ")}<RiArrowDownSLine size={18} className={expanded?"rotate-180":""}/></button>
  {expanded&&<div className="mx-rollers mx-duration" data-gesture-owner="picker">
   {["дн","ч","мин"].map((unit,i)=><Wheel key={unit} label={["Дни","Часы","Минуты"][i]!} unit={" "+unit} count={i&&parts[0]===7?1:[8,24,60][i]!} value={parts[i]!} change={n=>{
    set(old=>{
     if(!old)return null
     const m=old.minutes,t=[Math.floor(m/1440),Math.floor(m/60)%24,m%60]
     t[i]=n
     return {...old,minutes:Math.min(10080,t[0]!*1440+t[1]!*60+t[2]!)}
    })
   }}/>)}
  </div>}
  {!minutes&&<p className="pb-3 text-center text-sm text-danger">Минимум 1 минута</p>}
 </div>
}

export function ChatPoll({close,send}:{close:()=>void,send:(text:string,p:PollDraft)=>Promise<void>}){
 const [text,change]=useState(""),[value,set]=useState<PollDraft|null>(newPoll),[busy,wait]=useState(false)
 useEffect(()=>{if(!value)close()},[value])
 return <Sheet open onClose={close} title="Опрос" width={480}>
  <textarea rows={2} autoFocus value={text} onChange={e=>change(e.target.value)} placeholder="Задать вопрос…" maxLength={500} className="mx-poll-field w-full bg-transparent py-3 text-lg"/>
  {value&&<PollEditor value={value} set={set}/>}
  <button className="w-full rounded-full bg-primary py-3 font-semibold text-white disabled:opacity-40" disabled={busy||!text.trim()||!value||!ready(value)} onClick={async()=>{
   if(!value)return
   wait(true)
   try{await send(text,value);close()}catch{problem();wait(false)}
  }}>Отправить</button>
 </Sheet>
}

export function Poll({poll,url,chat=false}:{poll:PollResult,url:string,chat?:boolean}){
 const [current,show]=useState(poll),[pending,pick]=useState<number|null>(null),[busy,wait]=useState(false)
 const [menu,open]=useState(false),[photo,view]=useState<number|null>(null),[now,tick]=useState(Date.now)
 const hold=useRef<number>(0)
 useEffect(()=>{show(poll)},[poll])
 useEffect(()=>{const timer=window.setTimeout(()=>tick(Date.now()),Math.max(0,poll.endsAt-Date.now()+10));return()=>{clearTimeout(timer);clearTimeout(hold.current)}},[poll.endsAt])
 const total=current.counts.reduce((a,b)=>a+b,0),closed=now>=current.endsAt,chosen=current.choice,results=closed||chosen!==null
 const photos=current.options.flatMap(o=>o.photo?[o.photo]:[])
 async function vote(choice:number|null){
  if(busy||closed)return
  wait(true)
  try{
   show(await api.post<PollResult>(url,{choice}))
   pick(null);open(false)
   void queryClient.invalidateQueries({queryKey:chat?vk.messages(url.split("/")[4]!):vk.feed})
   if(!chat)void queryClient.invalidateQueries({queryKey:vk.posts})
  }catch{problem()}finally{wait(false)}
 }
 return <div className={chat?"m-1 w-[min(66vw,290px)] rounded-2xl bg-surface p-3 text-text":"my-3 text-text"} onPointerDown={e=>e.stopPropagation()} onClick={e=>e.stopPropagation()} onContextMenu={e=>{e.stopPropagation();e.preventDefault()}}>
  <div className="mb-2 text-xs text-text-secondary">Анонимный опрос</div>
  {current.options.map((o,i)=>{
   const percent=total?Math.round(current.counts[i]!*100/total):0,selected=(chosen??pending)===i
   return <div className="my-2 flex items-center gap-2" key={i}>
    <button className="relative flex min-h-11 min-w-0 flex-1 items-center gap-2 overflow-hidden rounded-xl border border-border p-2 text-left text-sm" aria-pressed={selected} disabled={busy||closed}
     onPointerDown={()=>{if(chosen===i)hold.current=window.setTimeout(()=>open(true),450)}}
     onPointerUp={()=>clearTimeout(hold.current)} onPointerCancel={()=>clearTimeout(hold.current)} onPointerLeave={()=>clearTimeout(hold.current)}
     onContextMenu={()=>{if(chosen===i)open(true)}} onClick={()=>{if(chosen===i)open(true);else if(!results)pick(pending===i?null:i)}}>
     {results&&<span className="absolute inset-y-0 left-0 bg-primary/15 transition-all" style={{width:percent+"%"}}/>}
     <span className={"relative grid size-5 shrink-0 place-items-center rounded-md border border-border "+(selected?"bg-primary text-white":"")}>{selected&&<RiCheckLine size={15}/>}</span>
     <span className="relative flex-1 whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{o.label}</span>{results&&<b className="relative">{percent}%</b>}
    </button>
    {o.photo&&<button className="size-11 shrink-0" onClick={()=>view(photos.indexOf(o.photo!))}><Photo file={o.photo}/></button>}
   </div>
  })}
  {!results&&pending!==null&&<button disabled={busy} onClick={()=>vote(pending)} className="w-full py-2 font-semibold text-primary">Проголосовать</button>}
  <div className="text-center text-xs text-text-secondary">Голосов · {total} · {closed?"Завершён":"до "+new Date(current.endsAt).toLocaleString("ru",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})}</div>
  <Lightbox files={photos} index={photo} onIndex={view}/>
  {menu&&!closed&&<Sheet open onClose={()=>open(false)} title={current.options[chosen!]?.label||"Опрос"} width={400}>
   <button disabled={busy} className="w-full rounded-2xl bg-surface-secondary py-4 font-medium text-primary" onClick={()=>vote(null)}>Отменить голос</button>
  </Sheet>}
 </div>
}
