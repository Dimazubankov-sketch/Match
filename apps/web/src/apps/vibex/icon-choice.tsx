import {perks,limits} from './premium'
import {Unlock} from './jelly'
import {useState,useEffect,useRef} from 'react'
import {createPortal} from 'react-dom'
import {RiLockFill,RiCheckLine,RiCloseLine,RiLink} from '@remixicon/react'
import {useVibexMe} from './data'
import {useVibex} from './store'

function useIcon(){
 const me=useVibexMe().data?.person
 const key='match:icon:'+me?.id
 const [choice,choose]=useState(()=>localStorage.getItem(key))
 useEffect(()=>{
  const sync=()=>choose(localStorage.getItem(key))
  sync();window.addEventListener('match-icon',sync)
  return ()=>window.removeEventListener('match-icon',sync)
 },[key])
 return {active:!!me?.premium&&choice==='premium',pro:!!me?.premium,pick:(premium:boolean)=>{
  localStorage.setItem(key,premium?'premium':'main');window.dispatchEvent(new Event('match-icon'))
 }}
}
export function ApplyIcon(){
 const {active}=useIcon()
 useEffect(()=>{
  document.querySelectorAll<HTMLLinkElement>('link[rel="icon"],link[rel="apple-touch-icon"]').forEach(el=>el.href=active?'/premium-icon.png':'/match-full.jpg')
  const manifest=document.querySelector<HTMLLinkElement>('link[rel="manifest"]')
  if(manifest)manifest.href=active?'/premium.webmanifest':'/manifest.webmanifest'
 },[active])
 return null
}
export function PremiumOffer({close,link=false}:{close:()=>void;link?:boolean}){
 const [expanded,expand]=useState(false)
 const drag=useRef<number|null>(null)
 const open=useVibex(s=>s.showPremium)
 return createPortal(<div className="perk-shade" data-gesture-owner onClick={close}>
 <section data-expanded={expanded} role="dialog" aria-modal="true" className="bg-surface text-text" onClick={e=>e.stopPropagation()}>
 <div className="perk-art">
 <button className="perk-grip" aria-label="Все возможности Premium" aria-expanded={expanded}
  onPointerDown={e=>{drag.current=e.clientY;e.currentTarget.setPointerCapture(e.pointerId)}}
  onPointerCancel={()=>drag.current=null}
  onPointerUp={e=>{
   if(drag.current===null)return
   const delta=drag.current-e.clientY
   drag.current=null
   expand(Math.abs(delta)<10?!expanded:delta>0)
  }} onClick={e=>{if(!e.detail)expand(!expanded)}}><i/></button><button aria-label="Закрыть" onClick={close}><RiCloseLine/></button>
 <img src="/premium-icon.png" alt="Match Premium"/>{link&&<RiLink size={44} color="white"/>}</div>
 <div className="p-6"><b>{link?'Ссылки в историях':'Эксклюзивная иконка'}</b>
 <p className="mt-2 mb-5 text-sm text-text-secondary">{link?'Добавляйте в истории ссылки на свой сайт, товары и проекты с Match Premium.':'Оформите Match Premium, чтобы установить фирменную иконку с короной.'}</p>
 {expanded&&<div className="perk-details">
 {perks.map(([Icon,color,title,body])=><div key={title} className="mb-4 flex gap-3">
  <Icon color={color} className="shrink-0"/><div><b>{title}</b><p className="text-sm text-text-secondary">{body}</p></div>
 </div>)}
 {limits.map(([name,,limit])=><div key={name} className="mb-2 flex justify-between gap-2 text-sm"><span>{name}</span><b>{limit}</b></div>)}
 </div>}
 <button className="perk-cta" onClick={()=>{close();open(true)}}>Перейти на Premium <Unlock/></button></div>
 </section></div>,document.body)
}
export function IconChoice(){
 const {active,pro,pick}=useIcon()
 const [offer,show]=useState(false)
 return <section><div className="mb-2 px-4 text-xs uppercase text-text-secondary">Иконка приложения</div>
 <div className="flex gap-6 rounded-3xl bg-surface p-5">
 {['Основная','Premium'].map((title,i)=><button key={title} aria-pressed={active===!!i} onClick={()=>i&&!pro?show(true):pick(!!i)} className="relative text-sm aria-pressed:text-primary">
 <img src={i?'/premium-icon.png':'/match-full.jpg'} className="mx-auto mb-2 size-[68px] rounded-[24%]" alt=""/>
 {(active===!!i||i===1&&!pro)&&<span className="absolute -right-1 -top-1 rounded-full border-2 border-surface bg-primary p-1 text-white">{i&&!pro?<RiLockFill size={14}/>:<RiCheckLine size={14}/>}</span>}{title}
 </button>)}</div>
 <p className="mt-2 px-4 text-xs text-text-secondary">На iPhone для смены иконки добавьте Match на экран «Домой» заново.</p>
 {offer&&<PremiumOffer close={()=>show(false)}/>}</section>
}
