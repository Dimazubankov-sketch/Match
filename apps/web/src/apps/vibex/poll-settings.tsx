import {getCountries} from "libphonenumber-js/min"
import {useState} from "react"
import type {PollDraft} from "@voidex/shared"
import {RiCheckboxMultipleLine,RiRefreshLine,RiShuffleLine,RiCheckboxCircleLine,RiTimerLine,RiUserLine,RiFlagLine} from "@remixicon/react"

const names=new Intl.DisplayNames(["ru"],{type:"region"})
const countries=getCountries().map(code=>({code,name:names.of(code)||code})).sort((a,b)=>a.name.localeCompare(b.name,"ru"))
const settings=[
 ["multiple","Несколько ответов","Участники могут выбрать более одного варианта",RiCheckboxMultipleLine,"#f4ae39"],
 ["changeable","Изменение ответа","Участники могут отменить голос и выбрать заново",RiRefreshLine,"#716af2"],
 ["shuffle","Случайный порядок","У каждого участника свой порядок ответов",RiShuffleLine,"#b461e9"],
 ["quiz","Правильный ответ","Отметьте правильные варианты галочкой рядом с ответом",RiCheckboxCircleLine,"#68cd6e"],
 ["limited","Ограничение срока","Опрос завершится через заданное время",RiTimerLine,"#ee5a48"],
 ["followers","Только подписчики","Только те, кто подписан на автора не менее 24 часов",RiUserLine,"#418cff"],
 ["countries","Ограничение географии","По стране подключения, если она доступна",RiFlagLine,"#f4ae39"]
] as const

export function PollSettings({p,set,timer}:{p:PollDraft,set:React.Dispatch<React.SetStateAction<PollDraft|null>>,timer:React.ReactNode}){
 const [query,search]=useState("")
 return <div className="bg-surface-secondary pt-4">
  <div className="px-3 pb-2 text-xs uppercase text-text-secondary">Настройки</div>
  <div className="rounded-2xl bg-surface px-3">{settings.map(([key,label,summary,Icon,color])=>{
   const active=!!p[key]
   return <div key={key} className="border-b border-border last:border-0">
    <button className="flex w-full items-center gap-2 py-3 text-left" role="switch" aria-checked={active} aria-label={label} onClick={()=>{
     const options=key==="multiple"&&active?p.options.map(o=>({...o,correct:false})):p.options
     set({...p,options,[key]:key==="countries"?(active?undefined:[]):!active})
    }}>
     <span style={{background:color}} className="grid size-7 shrink-0 place-items-center rounded-lg text-white"><Icon size={20}/></span>
     <span className="min-w-0 flex-1 text-[15px] leading-tight">{label}<span className="mt-1 block text-[12px] text-text-secondary">{summary}</span></span>
     <span className={"w-12 shrink-0 rounded-full p-[3px] transition-colors "+(active?"bg-[#54c767]":"bg-neutral-400/50")}><span className={"block size-5 rounded-full bg-white shadow-sm transition-transform "+(active?"translate-x-[22px]":"")}/></span>
    </button>
    {key==="limited"&&active&&timer}
    {key==="countries"&&p.countries&&<div className="pb-3 text-sm">
     <p>{p.countries.map(c=>names.of(c)).join(", ")||"Выберите хотя бы одну страну"}</p>
     <input placeholder="Поиск страны" className="my-2 w-full rounded-xl bg-surface-secondary p-2 text-base" value={query} onChange={e=>search(e.target.value)}/>
     <div className="max-h-40 overflow-auto overscroll-contain">{countries.filter(c=>c.name.toLowerCase().includes(query.trim().toLowerCase())).map(({name,code})=>
      <label className="flex items-center gap-2 py-2" key={code}><input type="checkbox" checked={p.countries!.includes(code)} onChange={e=>set({...p,countries:e.target.checked?[...p.countries!,code]:p.countries!.filter(c=>c!==code)})}/>{name}</label>)}</div>
    </div>}
   </div>
  })}</div>
 </div>
}
