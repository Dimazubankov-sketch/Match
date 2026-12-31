import {Trash} from "./jelly"
import {useEffect,useLayoutEffect,useRef,useState} from "react"
import {motion} from "motion/react"
import {RiChat1Line,RiPriceTag3Line,RiShieldStarLine,RiCloseLine,RiCheckLine,RiUserLine} from "@remixicon/react"
import type {VibexChatDto,VibexPersonDto} from "@voidex/shared"
import {VibexAvatar as Avatar} from "@/brand/brand"
import {openDirect} from "./data"
import {useVibex} from "./store"

const rights={edit:"Изменение профиля группы",delete:"Удаление сообщений",ban:"Блокировка и ограничение участников",invite:"Приглашения и ссылки",tag:"Изменение тегов участников",pin:"Закрепление сообщений",promote:"Назначение администраторов"}
export type Target={id:string;bounds:DOMRect;promote?:boolean}

export function MemberRow({children,select,show}:{children:React.ReactNode;select:()=>void;show:(bounds:DOMRect)=>void}){
 const timer=useRef(0),start=useRef([0,0]),held=useRef(false)
 const stop=()=>window.clearTimeout(timer.current)
 useEffect(()=>stop,[])
 function reveal(row:HTMLButtonElement){
  stop()
  if(held.current)return
  held.current=true
  show(row.getBoundingClientRect())
 }
 return <button className="gp-row member-row" aria-haspopup="menu"
  onPointerDown={e=>{
   held.current=false
   if(!e.isPrimary||e.button!==0)return stop()
   const row=e.currentTarget
   start.current=[e.clientX,e.clientY]
   timer.current=window.setTimeout(()=>reveal(row),440)
  }}
  onPointerMove={e=>{if(Math.hypot(e.clientX-start.current[0],e.clientY-start.current[1])>9)stop()}}
  onPointerUp={stop} onPointerCancel={stop} onPointerLeave={stop}
  onContextMenu={e=>{e.preventDefault();reveal(e.currentTarget)}}
  onClick={e=>{if(!held.current||!e.detail)select();held.current=false}}
 >{children}</button>
}

type Props={target:Target;p:VibexPersonDto;group:NonNullable<VibexChatDto["group"]>;me:string;close:()=>void;exit:()=>void;
 profile:()=>void;save:(action:string,payload:Record<string,unknown>)=>Promise<boolean|undefined>}
export function MemberMenu({target,p,group:g,me,close,exit,profile,save}:Props){
 const dialog=useRef<HTMLDialogElement>(null)
 const open=useVibex(s=>s.openChat)
 const [mode,set]=useState(target.promote?"rights":"main"),[busy,wait]=useState(false),[error,warn]=useState("")
 const owner=g.role==="owner",staff=g.admins[p.id],self=p.id===me,creator=g.members[0].id===p.id
 const can=(k:string)=>owner||g.admins[me]?.includes(k)
 const manage=!self&&!creator&&(owner||!staff)
 const limited=g.restricted?.includes(p.id)
 const [tag,change]=useState(g.tags?.[p.id]||"")
 const [selected,choose]=useState(staff||Object.keys(rights).filter(k=>k!=="promote"&&can(k)))
 useLayoutEffect(()=>{
  const el=dialog.current!
  el.showModal()
  return ()=>el.close()
 },[])
 useLayoutEffect(()=>{
  const el=dialog.current!
  if(mode!=="main"){el.style.removeProperty("top");return}
  const place=()=>{
   const h=el.offsetHeight, r=target.bounds, end=window.innerHeight-h-15
   el.style.top=Math.max(12,Math.min(end,r.bottom+7<=end?r.bottom+7:r.top-h-7))+"px"
  }
  place()
  window.addEventListener("resize",place)
  return ()=>window.removeEventListener("resize",place)
 },[mode,error])
 async function commit(action:string,data:Record<string,unknown>){
  if(busy)return
  wait(true)
  if(await save(action,{userId:p.id,...data}))close()
  else{wait(false);warn("Не удалось сохранить. Проверьте права и подключение.")}
 }
 async function write(){
  wait(true)
  try{const c=await openDirect(p.id);exit();open(c.id)}
  catch{wait(false);warn("Не удалось открыть личный чат.")}
 }
 const back=()=>{if(!busy)close()}
 return <dialog ref={dialog} className={"member-dialog "+(mode==="main"?"member-pop":"member-sheet")} aria-label={p.name}
  onTouchStart={e=>e.stopPropagation()} onTouchEnd={e=>e.stopPropagation()} onCancel={e=>{e.preventDefault();back()}}
  onClick={e=>{if(e.target===dialog.current)back()}}>
 {mode==="main"?<motion.div role="menu" initial={{scale:.89,opacity:0}} animate={{scale:1,opacity:1}} transition={{duration:.16}}>
  {!self&&<button disabled={busy} onClick={write}><RiChat1Line/>Написать</button>}
  {self&&<button onClick={profile}><RiUserLine/>Профиль</button>}
  {can("tag")&&(!creator||owner)&&<button onClick={()=>set("tag")}><RiPriceTag3Line/>{g.tags?.[p.id]?"Изменить":"Добавить"} тег участника</button>}
  {can("promote")&&manage&&<button onClick={()=>set("rights")}><RiShieldStarLine/>{staff?"Изменить права":"Повысить"}</button>}
  {can("ban")&&manage&&!staff&&<button disabled={busy} onClick={()=>limited?commit("restrict",{value:false}):set("restrict")}>
   <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M5 12V6a1.6 1.6 0 0 1 3.2 0v5-7a1.6 1.6 0 0 1 3.2 0v7-8a1.6 1.6 0 0 1 3.2 0v8-6a1.6 1.6 0 0 1 3.2 0v9l1.9-3c1-1.4 3-.3 2.4 1.2L19 19c-3 5-11 4-13-1z"/></svg>{limited?"Снять ограничение":"Ограничить"}</button>}
  {can("ban")&&manage&&<button disabled={busy} className="text-danger" onClick={()=>set("remove")}><Trash/>Исключить</button>}
  {error&&<p role="alert">{error}</p>}
 </motion.div>:<motion.div initial={{y:80,opacity:.6}} animate={{y:0,opacity:1}} transition={{type:"spring",stiffness:380,damping:34}}>
  <div className="member-title"><button onClick={back} aria-label="Закрыть"><RiCloseLine/></button>{mode==="rights"?staff?"Права администратора":"Добавить администратора":mode==="tag"?"Тег участника":mode==="remove"?"Исключить участника":"Ограничить участника"}</div>
  <section><div className="gp-row"><Avatar name={p.name} userId={p.id} version={p.avatarVersion} size={56}/><span className="min-w-0 truncate">{p.name}<small className="block">{p.address}</small></span></div></section>
  {mode==="rights"?<>
   <p>Возможности администратора</p>
   <section>{Object.entries(rights).map(([k,label])=>{
    const enabled=selected.includes(k)
    return <button className="gp-row" role="switch" aria-checked={enabled} key={k} disabled={!can(k)||busy} onClick={()=>choose(enabled?selected.filter(x=>x!==k):[...selected,k])}>
     {label}<span className="member-switch">{enabled?<RiCheckLine/>:<RiCloseLine/>}</span>
    </button>
   })}</section>
   <p>{!selected.length?"Без прав участник не будет администратором.":selected.includes("promote")?"Можно назначать новых администраторов и передавать им свои права.":"Этот администратор не сможет добавлять новых администраторов."}</p>
  </>:mode==="tag"?<section><input maxLength={20} value={tag} placeholder="Тег участника" aria-label="Тег участника" onChange={e=>change(e.target.value)}/></section>
  :<p>{mode==="remove"?"Участник выйдет из беседы и сможет вернуться по приглашению или ссылке.":"Участник сможет читать беседу, но не сможет писать, пока ограничение не снято."}</p>}
  {error&&<p role="alert">{error}</p>}
  <footer><button disabled={busy||mode==="rights"&&!staff&&!selected.length} className={mode==="remove"?"bg-danger":"bg-primary"}
   onClick={()=>commit(mode,mode==="rights"?{rights:selected}:mode==="tag"?{value:tag.trim()}:{value:true})}>
    {mode==="rights"?staff?selected.length?"Сохранить":"Снять администратора":"Добавить":mode==="tag"?"Сохранить":mode==="remove"?"Исключить":"Ограничить"}
  </button></footer>
 </motion.div>}
 </dialog>
}
