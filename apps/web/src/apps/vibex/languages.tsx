import {useState} from "react"
import {useI18n,useT} from "@/lib/i18n"
import {regional} from "@/lib/i18n/regional"
import {getCountries} from "libphonenumber-js"
const first="RU BY KZ KG UZ TJ TM AZ AM MD UA GE US GB DE ES CN TR FR PT JP KR".split(" ")
const all=[...new Set([...first,...getCountries(),..."AQ BV GS HM PN TF UM".split(" ")])]
const flag=(c:string)=>Array.from(c,x=>String.fromCodePoint(127397+x.charCodeAt(0))).join("")
export function words(){return regional[useI18n(s=>s.language)]||regional.ru}
export function Languages(){
 const {language,setLanguage}=useI18n()
 const t=useT()
 const [query,search]=useState("")
 const [region,choose]=useState(()=>localStorage.getItem("match.region")||"RU")
 const names=new Intl.DisplayNames([language],{type:"region"})
 const ru=new Intl.DisplayNames(["ru"],{type:"region"})
 const langs=new Intl.DisplayNames([language],{type:"language"})
 const rows=all.map(code=>{
  const locale=new Intl.Locale("und-"+code).maximize().language
  const lang=Object.hasOwn(regional,locale)?locale:"en"
  const name=names.of(code)||code
  const native=new Intl.DisplayNames([lang],{type:"language"}).of(lang)
  return {code,lang,name,native,keywords:[code,name,ru.of(code),langs.of(lang),native].join(" ").toLowerCase()}
 }).filter(r=>r.keywords.includes(query.trim().toLowerCase())).sort((a,b)=>Number(first.includes(b.code))-Number(first.includes(a.code))||a.name.localeCompare(b.name,language))
 return <><input className="rounded-2xl p-4 bg-surface" type="search" placeholder={t("common.search")} value={query} onChange={e=>search(e.target.value)}/>
 <section className="rounded-3xl overflow-hidden bg-surface divide-y divide-border">
 {rows.map(({code,lang,name,native})=><button key={code} className="flex w-full items-center gap-4 p-3 text-left" onClick={()=>{
  choose(code);setLanguage(lang as any);localStorage.setItem("match.region",code);search("")
 }}><span className="text-2xl">{flag(code)}</span><span className="flex-1">{name}<small className="block text-text-secondary capitalize">{native}</small></span>{code===region&&<span className="text-primary">✓</span>}</button>)}
 </section></>
}
