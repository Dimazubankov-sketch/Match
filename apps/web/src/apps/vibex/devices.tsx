import {useEffect,useRef,useState} from "react"
import {useQuery} from "@tanstack/react-query"
import {QrWithLogo} from "./qr"
import {RiRefreshLine} from "@remixicon/react"
import {RiQrScan2Line,RiComputerLine,RiSmartphoneLine,RiMacbookLine} from "@remixicon/react"
import {api} from "@/lib/api"
import {queryClient} from "@/lib/query"
import {toast} from "@/ui/overlays"
import {PROFILES_KEY,switchVibexProfile,useVibexSession} from "./vibex-session"

const prefix="match:login:"
const endpoint="/api/vibex/devices"
type Device={id:string;name:string;current:boolean;last:string|null}
export function useDevices(){
 return useQuery({queryKey:["vibex","devices"],queryFn:()=>api.get<Device[]>(endpoint),refetchInterval:10000})
}

export function DesktopLogin(){
 const [round,retry]=useState(0),[image,show]=useState(""),[error,warn]=useState("")
 useEffect(()=>{
  let stopped=false,timer=0
  async function start(){
   show("");warn("")
   try{
    const {code}=await api.post<{code:string}>("/api/vibex/auth/pair/start",{})
    if(stopped)return
    show(prefix+code)
    async function poll(){
     if(stopped)return
     try{
      const r=await api.post<{sessionId?:string}>("/api/vibex/auth/pair/claim",{code})
      if(stopped)return
      if(!r.sessionId){timer=window.setTimeout(poll,2300);return}
      await queryClient.invalidateQueries({queryKey:PROFILES_KEY})
      switchVibexProfile(r.sessionId)
      useVibexSession.getState().setAdding(false)
     }catch{show("");warn("Обновить QR-код")}
    }
    timer=window.setTimeout(poll,2200)
   }catch{warn("Загрузить QR-код")}
  }
  void start()
  return ()=>{stopped=true;clearTimeout(timer)}
 },[round])
 return <section>
  <h1>Войдите по QR-коду</h1>
  <p>Отсканируйте код в Match на другом устройстве через «Настройки» › «Устройства»</p>
  <div className="auth-qr">{image&&!error?<QrWithLogo text={image} size={246}/>:error||"Создаём код…"}</div>
  <button type="button" className="auth-primary" onClick={()=>retry(round+1)}><RiRefreshLine size={21}/>Обновить код</button>
 </section>
}

function Scanner({found,cancel}:{found:(code:string)=>void;cancel:()=>void}){
 const ref=useRef<HTMLVideoElement>(null)
 const [error,warn]=useState("")
 useEffect(()=>{
  let stream:MediaStream|undefined,done=false,timer=0
  const stop=()=>{stream?.getTracks().forEach(t=>t.stop());clearTimeout(timer)}
  async function open(){
   try{
    stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}},audio:false})
    if(done)return stop()
    const video=ref.current!
    video.srcObject=stream
    await video.play()
    const {default:read}=await import("jsqr")
    const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d",{willReadFrequently:true})!
    canvas.width=canvas.height=480
    function scan(){
     if(done)return
     const w=video.videoWidth,h=video.videoHeight,n=Math.min(w,h)
     if(n){
      ctx.drawImage(video,(w-n)/2,(h-n)/2,n,n,0,0,480,480)
      const qr=read(ctx.getImageData(0,0,480,480).data,480,480,{inversionAttempts:"dontInvert"})
      if(qr?.data.startsWith(prefix)&&/^[0-9a-f-]{36}$/.test(qr.data.slice(prefix.length))){
       stop();found(qr.data.slice(prefix.length));return
      }
      if(qr)warn("Нужен код с экрана входа в Match")
     }
     timer=window.setTimeout(scan,180)
    }
    scan()
   }catch{stop();if(!done)warn("Камера недоступна. Проверьте разрешение в браузере и попробуйте снова.")}
  }
  void open()
  return ()=>{done=true;stop()}
 },[])
 return <div><video muted playsInline ref={ref} className="mx-auto aspect-square w-full max-w-72 rounded-3xl bg-black object-cover"/>
 <p className="my-3">{error||"Наведите камеру на QR-код на другом устройстве"}</p>
 <button className="p-2 text-primary" onClick={cancel}>Отмена</button></div>
}

export function Devices(){
 const q=useDevices()
 const [scan,start]=useState(false),[waiting,busy]=useState(false)
 const [pair,set]=useState<{code:string;device:string}|null>(null)
 async function found(code:string){
  start(false);busy(true)
  try{const {device}=await api.post<{device:string}>(endpoint+"/inspect",{code});set({device,code})}
  catch{toast({title:"Код недействителен. Обновите его на другом устройстве.",tone:"danger"})}
  finally{busy(false)}
 }
 async function approve(){
  if(!pair)return
  busy(true)
  try{
   await api.post(endpoint+"/approve",{code:pair.code})
   toast({title:"Вход разрешён",tone:"success"})
   window.setTimeout(()=>void queryClient.invalidateQueries({queryKey:["vibex","devices"]}),3000)
  }catch{toast({title:"Код истёк. Отсканируйте новый.",tone:"danger"})}
  finally{set(null);busy(false)}
 }
 async function revoke(id:string){
  if(!window.confirm(id==="others"?"Завершить все другие сеансы?":"Завершить этот сеанс?"))return
  try{await api.delete(endpoint+"/"+id);await q.refetch()}
  catch{toast({title:"Не удалось завершить сеанс",tone:"danger"})}
 }
 const others=q.data?.filter(d=>!d.current)??[]
 const row=(d:Device)=>{
  const Icon=/Android|iPhone|iPad/.test(d.name)?RiSmartphoneLine:RiComputerLine
  return <div key={d.id} className="flex items-center gap-3 px-4 py-3">
   <Icon className="size-9 shrink-0 rounded-xl bg-primary p-2 text-white"/>
   <div className="min-w-0 flex-1"><strong>{d.name}</strong>
    <p className="text-sm text-text-secondary">{d.current?<><i className="online-dot"/>В сети</>:d.last?new Date(d.last).toLocaleString("ru-RU"):"Время активности неизвестно"}</p></div>
   {d.current&&<span className="device-here">Текущее ✓</span>}
   {!d.current&&<button className="py-3 text-sm text-red-500" onClick={()=>revoke(d.id)}>Завершить</button>}
  </div>
 }
 return <>
 <div className="px-2 text-center">
 {scan?<Scanner found={found} cancel={()=>start(false)}/>:pair?<div className="rounded-3xl bg-surface p-5">
  <h3 className="font-semibold">Разрешить вход в Match?</h3>
  <p className="my-3">{pair.device}</p><p className="mb-4 text-sm">Подтверждайте вход только на своём устройстве. Браузер получит доступ к перепискам.</p>
  <button className="mr-6 p-2" onClick={()=>set(null)}>Отмена</button><button disabled={waiting} onClick={approve} className="font-semibold text-primary">Разрешить</button>
 </div>:<>
 <div className="devices-hero"/><h2 className="device-title">Подключи <span>другое устройство</span></h2>
 <p className="mx-auto mt-2 mb-6 max-w-sm text-text-secondary">Откройте Match на другом устройстве и отсканируйте QR-код с экрана входа.</p>
 <button disabled={waiting} className="flex w-full items-center justify-center gap-2 rounded-full bg-primary py-3 font-semibold text-white" onClick={()=>start(true)}><RiQrScan2Line/>{waiting?"Проверяем…":"Подключить устройство"}</button></>}
 </div>
 {q.isError&&<button onClick={()=>q.refetch()}>Повторить загрузку устройств</button>}
 {q.data&&<><h3 className="ml-4 mt-3 text-sm uppercase text-text-secondary">Это устройство</h3>
 <section className="device-list divide-y divide-border rounded-3xl bg-surface">{q.data.filter(d=>d.current).map(row)}
 {!!others.length&&<button className="w-full p-4 text-left text-red-500" onClick={()=>revoke("others")}>Завершить другие сеансы</button>}</section>
 {!!others.length&&<><h3 className="ml-4 mt-3 text-sm uppercase text-text-secondary">Активные сеансы</h3>
 <section className="device-list divide-y divide-border rounded-3xl bg-surface">{others.map(row)}</section></>}</>}
 </>
}
