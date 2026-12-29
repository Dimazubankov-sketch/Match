import {Wheel} from "./wheel"
import {useState,useMemo,useEffect} from "react"
import {RiImageLine,RiAddLine,RiCloseLine,RiArrowDownSLine,RiCheckLine} from "@remixicon/react"
import type {VibexFileDto,PollDraft,PollResult} from "@voidex/shared"
import {api} from "@/lib/api"
import {queryClient} from "@/lib/query"
import {Sheet,toast} from "@/ui/overlays"
import {filesApi,useFileUrl,vk} from "./data"
import {PollSettings} from "./poll-settings"
import {useVibexSelf} from "./vibex-session"
import {Lightbox,MediaGrid} from "./media"

export const newPoll=():PollDraft=>({minutes:1440,limited:true,changeable:true,options:[{label:""},{label:""}]})
export const ready=(p:PollDraft)=> (!p.limited||p.minutes>0&&p.minutes<=10080)&&(!p.countries||!!p.countries.length)&&(!p.quiz||p.options.some(o=>o.correct))&&p.options.every(o=>o.label.trim()&&!o.busy)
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
  <div className="grid grid-cols-1 gap-3 p-3">{options.map((o,i)=><div key={i} className="flex min-w-0 items-center gap-2">
   {value.quiz&&<button aria-label={"Правильный ответ "+(i+1)} aria-pressed={!!o.correct} className={"grid size-6 shrink-0 place-items-center rounded-full border border-border "+(o.correct?"bg-green-500 text-white":"")} onClick={()=>set({...value,options:options.map((x,n)=>({...x,correct:n===i?!x.correct:value.multiple&&x.correct}))})}>{o.correct&&<RiCheckLine size={16}/>}</button>}
   {o.photo?<button aria-label="Убрать фото" className="size-11 shrink-0" onClick={()=>patch(i,{photo:undefined})}><Photo file={o.photo}/></button>:
    <label className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-xl bg-surface-secondary">{o.busy?"…":<RiImageLine size={21}/>}<input aria-label={"Фото "+(i+1)} type="file" className="sr-only" accept="image/jpeg,image/png,image/webp,image/gif" disabled={locked} onChange={e=>{const file=e.target.files?.[0];if(file)void photo(i,file);e.target.value=""}}/></label>}
   <textarea rows={1} className="w-0 mx-poll-field min-h-11 max-h-32 py-2 min-w-0 flex-1 rounded-xl border border-border bg-transparent px-3 text-base" placeholder={"Вариант "+(i+1)} value={o.label} maxLength={100} onChange={e=>{const el=e.currentTarget;el.style.height="auto";el.style.height=el.scrollHeight+2+"px";patch(i,{label:el.value})}}/>
   {i===options.length-1&&options.length<12?<button aria-label="Добавить вариант" className="text-primary" disabled={locked} onClick={()=>set({...value,options:[...options,{label:""}]})}><RiAddLine/></button>:
    <button aria-label={options.length===2?"Убрать опрос":"Удалить вариант"} disabled={locked} onClick={()=>set(options.length===2?null:{...value,options:options.filter((_,j)=>j!==i)})}><RiCloseLine/></button>}
  </div>)}</div>
  <PollSettings p={value} set={set} timer={<>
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
  </>}/>
 </div>
}

export function ChatPoll({close,send}:{close:()=>void,send:(text:string,p:PollDraft)=>Promise<void>}){
 const [text,change]=useState(""),[value,set]=useState<PollDraft|null>(newPoll),[busy,wait]=useState(false)
 useEffect(()=>{if(!value)close()},[value])
 return <Sheet handleOnly open onClose={close} title="Новый опрос" width={480}>
  <textarea rows={2} autoFocus value={text} onChange={e=>change(e.target.value)} placeholder="Задать вопрос…" maxLength={500} className="mx-poll-field w-full bg-transparent py-3 text-lg"/>
  {value&&<PollEditor value={value} set={set}/>}
  <button className="w-full rounded-full bg-primary py-3 font-semibold text-white disabled:opacity-40" disabled={busy||!text.trim()||!value||!ready(value)} onClick={async()=>{
   if(!value)return
   wait(true)
   try{await send(text,value);close()}catch{problem();wait(false)}
  }}>Отправить</button>
 </Sheet>
}

export function Poll({poll,url,chat=false,actions}:{poll:PollResult,url:string,chat?:boolean,actions?:React.ReactNode}){
 const [current,show]=useState(poll),[pending,pick]=useState<number[]>([]),[busy,wait]=useState(false)
 const [menu,open]=useState(false),[photo,view]=useState<number|null>(null),[now,tick]=useState(Date.now)
 const user=useVibexSelf()?.id
 const order=useMemo(()=>{
  const ids=poll.options.map((_,i)=>i)
  if(poll.shuffle){
   let seed=7
   for(const c of poll.id+user)seed=Math.imul(seed^c.charCodeAt(0),16777619)
   for(let i=ids.length-1;i>0;i--){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    const j=Math.floor(seed/4294967296*(i+1))
    ;[ids[i],ids[j]]=[ids[j]!,ids[i]!]
   }
  }
  return ids
 },[user,poll.id,poll.shuffle,poll.options.length])
 useEffect(()=>{show(poll)},[poll])
 useEffect(()=>{
  if(!poll.endsAt||poll.endsAt<=now)return
  const timer=window.setTimeout(()=>{tick(Date.now());if(!chat)void queryClient.invalidateQueries({queryKey:vk.posts});void queryClient.invalidateQueries({queryKey:chat?vk.messages(url.split("/")[4]!):vk.feed})},poll.endsAt-Date.now()+20)
  return()=>clearTimeout(timer)
 },[poll.endsAt])
 const total=current.total,closed=!!current.endsAt&&now>=current.endsAt,chosen=current.choices,results=closed||!!chosen.length
 const photos=order.flatMap(i=>current.options[i]?.photo||[])
 async function vote(choice:number[]|null){
  if(busy||closed)return
  wait(true)
  try{
   show(await api.post<PollResult>(url,{choice}))
   pick([]);open(false)
   void queryClient.invalidateQueries({queryKey:chat?vk.messages(url.split("/")[4]!):vk.feed})
   if(!chat)void queryClient.invalidateQueries({queryKey:vk.posts})
  }catch{problem()}finally{wait(false)}
 }
 const plural=total%100>=11&&total%100<=14?"голосов":total%10===1?"голос":total%10>=2&&total%10<=4?"голоса":"голосов"
 return <div className={chat?"min-w-0 px-2.5 text-text":"my-3 min-w-0 px-4 text-text"} onClick={e=>e.stopPropagation()} onContextMenu={e=>{e.stopPropagation();e.preventDefault()}}>
  <div className="mb-1 text-[13px] text-text-secondary">{current.quiz?"Анонимная викторина":"Анонимный опрос"}</div>
  {order.map(i=>{
   const o=current.options[i]!,percent=total?Math.round(current.counts[i]!*100/total):0,selected=(results?chosen:pending).includes(i)
   return <div key={i} className={chat?"flex min-h-[51px] items-center gap-2":"my-3 min-w-0"}>
    {!chat&&o.photo&&<MediaGrid media={[o.photo]} actions={actions} className="mb-2"/>}
    <button className={"relative flex w-full min-w-0 items-center gap-3 overflow-hidden text-left "+(chat?"min-h-[51px] flex-1 text-[16px]":"min-h-12 rounded-xl border border-border px-3 text-[15px]")} aria-pressed={selected}
     disabled={busy||closed||(!chosen.length&&!!current.reason)||!!chosen.length&&(!selected||current.changeable===false)}
     onContextMenu={()=>{if(selected&&results&&current.changeable!==false)open(true)}}
     onClick={()=>{if(chosen.length)open(true);else pick(selected?pending.filter(n=>n!==i):current.multiple?[...pending,i]:[i])}}>
     {results&&<span className="absolute inset-y-1 left-0 rounded-lg bg-primary/10 transition-all" style={{width:percent+"%"}}/>}
     <span className={"relative grid size-5 shrink-0 place-items-center rounded-md border border-neutral-400/60 "+(o.correct?"bg-green-500 text-white":selected?o.correct===false?"bg-red-500 text-white":"bg-primary text-white":"")}>{o.correct||selected?<RiCheckLine size={15}/>:null}</span>
     <span className={"relative flex min-w-0 flex-1 items-center gap-2 py-2 "+(chat?"min-h-[51px] border-b border-border":"")}><span className="min-w-0 flex-1 whitespace-pre-wrap [overflow-wrap:anywhere]">{o.label}</span>{results&&<b className="text-sm">{percent}%</b>}</span>
    </button>
    {chat&&o.photo&&<button aria-label="Открыть фото" className="size-8 shrink-0" onClick={()=>view(photos.indexOf(o.photo!))}><Photo file={o.photo}/></button>}
   </div>
  })}
  {!results&&current.reason&&<p className="text-center text-xs text-text-secondary">{current.reason}</p>}
  {!results&&!!pending.length&&<button disabled={busy} onClick={()=>vote(pending)} className="w-full py-2 font-semibold text-primary">Проголосовать</button>}
  <div className="pt-2 text-center text-[13px] text-text-secondary">{total?total+" "+plural:"Нет голосов"}</div>
  {chat&&<Lightbox files={photos} index={photo} onIndex={view}/>}
  {menu&&!closed&&<Sheet open onClose={()=>open(false)} title="Опрос" width={400}>
   <button disabled={busy} className="w-full rounded-2xl bg-surface-secondary py-4 font-medium text-primary" onClick={()=>vote(null)}>Отменить голос</button>
  </Sheet>}
 </div>
}
