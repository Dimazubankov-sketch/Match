import botLogo from "./bot-avatar.webp?inline"
import {useQuery} from "@tanstack/react-query"
import {useState,useEffect,useRef} from "react"
import {createPortal} from "react-dom"
import {AnimatePresence,motion} from "motion/react"
import {RiVerifiedBadgeFill,RiArrowLeftSLine} from "@remixicon/react"
import {api} from "@/lib/api"
import {useVibexSession} from "./vibex-session"
import {toast} from "@/ui/overlays"
type Request={id:string;device:string;mode:"bot"|"confirm";digits?:string;until:number}
export function useInbox(){
 const active=useVibexSession(s=>s.active)
 return useQuery({queryKey:["vibex","inbox",active],queryFn:()=>api.get<Request[]>("/api/vibex/account/inbox"),enabled:!!active,refetchInterval:3500,refetchOnWindowFocus:"always",retry:false})
}
function Name(){return <span className="inline-flex items-center gap-1 font-semibold">Match<RiVerifiedBadgeFill className="size-5 text-primary" aria-label="Официальный бот"/></span>}
function Logo(){return <span className="bot-avatar" aria-hidden><img src={botLogo} alt="" draggable={false} loading="eager"/></span>}
export function Approval(){
 const inbox=useInbox(),req=inbox.data?.find(r=>r.mode==="confirm"&&r.until>Date.now())
 const [busy,wait]=useState(false)
 const shown=useRef("")
 const code=inbox.data?.find(r=>r.mode==="bot")
 useEffect(()=>{
  if(code&&shown.current!==code.id){
   shown.current=code.id
   toast({title:"Код для входа отправлен в чат с ботом Match"})
  }
 },[code?.id])
 if(!req)return null
 async function decide(approve:boolean){
  wait(true)
  try{await api.post("/api/vibex/account/decide",{id:req!.id,approve})}
  catch{toast({title:"Запрос уже недоступен",tone:"danger"})}
  finally{await inbox.refetch();wait(false)}
 }
 return createPortal(<div className="fixed inset-0 z-[900] grid place-items-center bg-black/30 p-5 backdrop-blur-sm">
  <section role="alertdialog" aria-modal="true" aria-label="Подтверждение входа" className="w-full max-w-sm rounded-[32px] bg-white p-6 text-center shadow-xl">
   <Name/><h2 className="my-4 text-xl font-semibold">В ваш аккаунт пытаются войти</h2>
   <p className="text-text-secondary">{req.device}</p><p className="my-4 text-sm">Если это вы, подтвердите вход. Устройство получит доступ к вашим перепискам.</p>
   <div className="flex gap-2"><button disabled={busy} className="auth-secondary" onClick={()=>decide(false)}>Отклонить</button><button disabled={busy} className="auth-primary" onClick={()=>decide(true)}>Подтвердить</button></div>
  </section>
 </div>,document.body)
}
export function BotRow(){
 const inbox=useInbox(),req=inbox.data?.find(r=>r.mode==="bot"&&r.until>Date.now())
 const [open,show]=useState(false)
 return <>
 <button className="flex w-full items-center gap-3 pl-2.5 pr-3 py-1.5 text-left active:bg-surface-secondary" onClick={()=>show(true)}>
 <Logo/><div className="min-w-0 flex-1"><Name/><p className="truncate text-sm text-text-secondary">{req?"Новый код подтверждения":"Коды для входа в аккаунт"}</p></div>
 {req&&<span className="rounded-full bg-primary px-2 text-sm text-white">1</span>}
 </button>
 {createPortal(<AnimatePresence>{open&&<motion.div className="fixed inset-0 z-[600] flex flex-col bg-[#f6f3fc] pb-6" style={{paddingTop:"var(--safe-top)"}} initial={{x:"100%"}} animate={{x:0}} exit={{x:"100%"}} transition={{duration:.29,ease:[.22,1,.36,1]}} drag="x" dragConstraints={{left:0,right:0}} dragElastic={{left:0,right:.8}} onDragEnd={(_,i)=>{if(i.offset.x>80)show(false)}}>
 <header className="mx-auto flex w-full max-w-xl items-center justify-between p-4"><button aria-label="Назад" className="grid size-11 place-items-center rounded-full bg-white" onClick={()=>show(false)}><RiArrowLeftSLine/></button><div className="flex rounded-full bg-white px-8 py-3"><Name/></div><Logo/></header>
 <div className="mx-auto mt-auto w-full max-w-xl px-4">
 <div className="mr-7 rounded-3xl rounded-bl-md bg-white p-4 shadow-sm">
 {req?<><p>Код подтверждения <strong className="select-text text-xl tracking-widest text-primary">{req.digits}</strong></p>
 <p className="my-3">Вход с устройства {req.device}. Никому не сообщайте код, даже сотрудникам Match.</p>
 <p className="text-sm text-text-secondary">Действует до {new Date(req.until).toLocaleTimeString("ru-RU")}</p>
 <button className="mt-3 text-red-500" onClick={async()=>{try{await api.post("/api/vibex/account/decide",{id:req.id,approve:false})}catch{toast({title:"Запрос уже недоступен"})}finally{void inbox.refetch()}}}>Это не я</button></>:<>Здесь появится одноразовый код, когда вы выберете вход через бота Match на другом устройстве.</>}
 </div><p className="my-4 text-center text-sm text-text-secondary">Служебные сообщения Match</p></div>
 </motion.div>}</AnimatePresence>,document.body)}
 </>
}
