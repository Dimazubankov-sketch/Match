import type {InfiniteData} from "@tanstack/react-query"
import type {VibexPage,VibexMessageDto} from "@voidex/shared"
import {useChats,vk} from "./data"
import {ChatAvatar,chatTitle} from "./groups"
import {useEffect,useState} from "react"
import {queryClient} from "@/lib/query"
import {limitIndex,limits,mediaEntries,trimMedia} from "./media-cache"

const categories=[
  ["video","Видео","#438afc"],["audio","Аудио","#ee448a"],
  ["image","Фотографии","#20b4cd"],["other","Другие файлы","#ff9c34"]
]
const format=(n:number)=>n<1024?n+" Б":n<1048576?(n/1024).toFixed(1)+" КБ":(n/1048576).toFixed(1)+" МБ"
export function MemorySettings(){
  const chats=useChats()
  const [limit,setLimit]=useState(limitIndex)
  const [selected,choose]=useState(categories.map(c=>c[0]))
  const [entries,refresh]=useState(mediaEntries)
  const [notice,say]=useState("")
  useEffect(()=>{
    let frame=0
    const stop=queryClient.getQueryCache().subscribe(e=>{
      if(!["file","cover"].includes(String(e.query.queryKey[1])))return
      cancelAnimationFrame(frame)
      frame=requestAnimationFrame(()=>refresh(mediaEntries()))
    })
    return ()=>{stop();cancelAnimationFrame(frame)}
  },[])
  const kind=(type:string)=>categories.some(c=>c[0]===type)?type:"other"
  const total=entries.reduce((n,e)=>n+e.bytes,0)
  const removable=entries.filter(e=>e.available&&selected.includes(kind(e.type))).reduce((n,e)=>n+e.bytes,0)
  let angle=0
  const groups=categories.map(([id,title,color])=>{
    const bytes=entries.filter(e=>kind(e.type)===id).reduce((n,e)=>n+e.bytes,0)
    const start=angle
    angle+=360*bytes/(total||1)
    return {id,title,color,bytes,arc:color+" "+start+"deg "+angle+"deg"}
  })
  const byFile=new Map(entries.filter(e=>e.query.queryKey[1]==="file").map(e=>[e.query.queryKey[2],e.bytes]))
  const breakdown=(chats.data??[]).map(chat=>{
    const messages=queryClient.getQueryData<InfiniteData<VibexPage<VibexMessageDto>>>(vk.messages(chat.id))
    const files=new Set(messages?.pages.flatMap(p=>p.items.flatMap(m=>m.files.map(f=>f.id))))
    let bytes=0
    for(const id of files)bytes+=byFile.get(id)??0
    return {chat,bytes}
  }).filter(item=>item.bytes).sort((a,b)=>b.bytes-a.bytes)
  function clear(){
    let freed=0
    for(const e of mediaEntries())if(e.available&&selected.includes(kind(e.type))){
      queryClient.getQueryCache().remove(e.query)
      freed+=e.bytes
    }
    refresh(mediaEntries())
    say("Освобождено "+format(freed))
  }
  return <>
    <div className="mx-auto grid size-44 place-items-center rounded-full" style={{background:total?"conic-gradient("+groups.map(g=>g.arc).join(",")+")":"var(--border)"}}>
      <strong className="grid size-28 place-items-center rounded-full bg-surface text-lg">{format(total)}</strong>
    </div>
    <h3 className="text-center font-semibold">Использование памяти</h3>
    <section className="rounded-3xl bg-surface p-4">
      {groups.map(({id,title,color,bytes})=><label key={id} className="flex min-h-12 items-center gap-3">
        <input type="checkbox" className="size-5" style={{accentColor:color}} checked={selected.includes(id)}
          onChange={e=>choose(e.target.checked?[...selected,id]:selected.filter(k=>k!==id))}/>
        {title} <small style={{color}}>{Math.round(100*bytes/(total||1))}%</small>
        <span className="ml-auto text-sm text-text-secondary">{format(bytes)}</span>
      </label>)}
      <button className="mt-3 w-full rounded-full bg-primary py-3 font-semibold text-white disabled:opacity-40" disabled={!removable} onClick={clear}>Очистить {selected.length===4?"кэш":"выбранное"} · {format(removable)}</button>
      <div role="status" className="text-center text-sm">{notice}</div>
    </section>
    <p className="px-3 text-sm text-text-secondary">Здесь показаны временные копии медиа за этот сеанс Match. Открытые файлы останутся в памяти. Сообщения, оригиналы и черновики сохранятся.</p>
    <section className="rounded-3xl bg-surface p-4">
      <label className="font-semibold">Максимальный размер кэша
        <input className="my-3 block w-full accent-primary" type="range" min={0} max={3} value={limit} aria-valuetext={limit===3?"Без лимита":limits[limit]+" МБ"} onChange={e=>{
          const value=Number(e.target.value)
          try{localStorage.setItem("match.cacheLimit",String(value))}catch{say("Не удалось сохранить лимит");return}
          setLimit(value);trimMedia();refresh(mediaEntries())
        }}/>
      </label>
      <div className="flex justify-between text-sm">{limits.map((v,i)=><span key={i} className={limit===i?"font-semibold text-primary":"text-text-secondary"}>{i===3?"∞":v+" МБ"}</span>)}</div>
      <p className="mt-3 text-sm text-text-secondary">При превышении лимита Match сначала уберёт старые копии, которые сейчас не используются.</p>
    </section>
    {!!breakdown.length&&<section className="rounded-3xl bg-surface p-4">
      <h3 className="mb-3 font-semibold">Медиа в чатах</h3>
      {breakdown.map(({chat,bytes})=><div key={chat.id} className="flex items-center gap-3 py-2">
        <ChatAvatar chat={chat} size={36}/>
        <span className="flex-1 truncate">{chatTitle(chat)}</span>
        <small className="text-text-secondary">{format(bytes)}</small>
      </div>)}
      <p className="mt-2 text-sm text-text-secondary">Учитываются вложения из загруженных сообщений.</p>
    </section>}
  </>
}
