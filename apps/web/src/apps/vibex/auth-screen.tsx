import {Legal} from "./legal"
import {DesktopLogin} from "./devices"
import {useEffect,useState} from 'react'
import {api} from '@/lib/api'
import {queryClient} from '@/lib/query'
import {PROFILES_KEY,switchVibexProfile} from './vibex-session'

export function HandleForm({profile}: {profile?:{name:string;handle:string;changeAfter?:number}}){
 const [name,setName]=useState(profile?.name||''),[busy,wait]=useState(false),[error,report]=useState('')
 const [handle,set]=useState(profile?.handle||'')
 const locked=(profile?.changeAfter||0)>Date.now()
 const valid=/^[\p{L}\p{N}_.+!-]{1,32}$/u.test(handle)
 useEffect(()=>{
  report('')
  if(!valid||profile?.handle.toLowerCase()===handle.toLowerCase())return
  const ac=new AbortController()
  const t=setTimeout(async()=>{
   try{
    const res=await fetch('/api/vibex/auth/available?handle='+encodeURIComponent(handle),{signal:ac.signal})
    if(!(await res.json()).available&&!ac.signal.aborted)report('Это имя занято')
   }catch{}
  },240)
  return ()=>{clearTimeout(t);ac.abort()}
 },[handle,profile?.handle,valid])
 async function enter(){
  if(busy||!name.trim()||name.includes("@")||!valid||error)return
  wait(true)
  try{
   if(profile){
    const [firstName,...rest]=name.trim().split(/\s+/)
    await api.patch('/api/vibex/profile',{...(handle!==profile.handle?{handle}:{}),firstName,lastName:rest.join(' ')})
    await Promise.all([PROFILES_KEY,['vibex']].map(queryKey=>queryClient.invalidateQueries({queryKey})))
   }
  }catch(e:any){report(e.status===409?'Это имя занято':e.status===429?'Имя можно менять раз в 30 дней':'Проверь имя и попробуй ещё раз')}finally{wait(false)}
 }
 const warning=handle&&!valid?'До 32 знаков. Буквы, цифры и _ . + ! -':error
 return <form onSubmit={e=>{e.preventDefault();void enter()}}>
 <label>Имя<input required className="w-full rounded-2xl bg-surface-secondary p-4" maxLength={64} placeholder="Имя или имя и фамилия" value={name} onChange={e=>{setName(e.target.value);report("")}}/></label>Короткое имя
 <label className="my-2 flex items-center rounded-2xl bg-surface-secondary p-4 text-primary" style={{boxShadow:warning?'inset 0 0 0 2px #ed374b':undefined}}>@<input required autoCapitalize="none" autoCorrect="off" spellCheck={false} disabled={locked} className="w-full text-text outline-none" placeholder="Короткое имя" aria-invalid={!!warning} value={handle} onChange={e=>set(e.target.value.normalize('NFKC').replace(/^@/,''))}/></label>
 {warning&&<p role="alert" className="text-sm text-red-500">{warning}</p>}
 {profile&&<p className="text-sm text-text-secondary">{locked?'Следующая смена с '+new Date(profile.changeAfter!).toLocaleString('ru-RU'):'Менять короткое имя можно раз в 30 дней'}</p>}
 {<button disabled={busy||!!warning||!valid||!name.trim()||name.includes("@")||(handle===profile?.handle&&name.trim()===profile?.name)} className="my-3 w-full rounded-2xl bg-primary p-4 font-semibold text-white disabled:opacity-50">{busy?'Сохраняем…':profile?'Сохранить':'Создать профиль'}</button>}
 </form>
}
import {useRef,useLayoutEffect} from "react"
import {getCountries,getCountryCallingCode,parsePhoneNumberFromString,type CountryCode} from "libphonenumber-js"
import {RiArrowLeftSLine,RiArrowDownSLine,RiLockLine} from "@remixicon/react"
import {useVibexSession} from "./vibex-session"
const names=new Intl.DisplayNames(["ru"],{type:"region"})
const countries=getCountries().sort((a,b)=>names.of(a)!.localeCompare(names.of(b)!,"ru"))
const flag=(c:string)=>Array.from(c,x=>String.fromCodePoint(127397+x.charCodeAt(0))).join("")
const months="Января Февраля Марта Апреля Мая Июня Июля Августа Сентября Октября Ноября Декабря".split(" ")
function Wheel({value,min,max,change,month,label}:any){
 const ref=useRef<HTMLDivElement>(null)
 const last=useRef(value)
 useLayoutEffect(()=>{
  if(last.current!==value||!ref.current!.dataset.ready){
   ref.current!.scrollTop=(value-min)*40
   ref.current!.dataset.ready="1";last.current=value
  }
 },[value,min,max])
 return <div ref={ref} role="listbox" aria-label={label} className="match-wheel" onScroll={e=>{
  const n=Math.max(min,Math.min(max,min+Math.round(e.currentTarget.scrollTop/40)))
  if(n!==last.current){last.current=n;change(n)}
 }}>
 {Array.from({length:max-min+1},(_,i)=>i+min).map(n=><button type="button" role="option" key={n} aria-selected={value===n} onClick={()=>ref.current?.scrollTo({top:(n-min)*40,behavior:"smooth"})}>{month?months[n-1]:n}</button>)}
 </div>
}
function Pin({value,set}:{value:string;set:(s:string)=>void}){
 return <label className="relative my-5 flex gap-2">
  {Array.from({length:6},(_,i)=><span key={i} className={'grid h-14 flex-1 place-items-center rounded-2xl bg-surface-secondary text-2xl font-semibold '+(i===value.length?'ring-2 ring-primary':'')}>{value[i]}</span>)}
  <input aria-label="Код из шести цифр" autoFocus inputMode="numeric" autoComplete="one-time-code" className="absolute inset-0 w-full opacity-0" value={value} onChange={e=>set(e.target.value.replace(/\D/g,"").slice(0,6))}/>
 </label>
}
async function signed(sessionId:string){
 await queryClient.invalidateQueries({queryKey:PROFILES_KEY})
 switchVibexProfile(sessionId)
 useVibexSession.getState().setAdding(false)
}
const reasons=(e:any)=>({403:"Неверный номер телефона или пароль",404:"Нет другого активного устройства. Войдите по паролю.",409:"Номер или короткое имя уже заняты",429:"Слишком много запросов. Попробуйте позже.",410:"Время входа истекло. Запросите вход снова.",400:"Проверьте введённые данные"} as any)[e.status]||"Не удалось подключиться. Попробуйте ещё раз."
export function VibexAuthScreen({onCancel,bind=false}:any){
 const [step,go]=useState("register")
 const [region,country]=useState<CountryCode>("RU"),[number,write]=useState("")
 const recheck=useRef(()=>{})
 const [sentTo,remember]=useState("")
 const [digits,pin]=useState(""),[demo,issue]=useState(""),[delay,tick]=useState(0)
 const [name,setName]=useState(""),[handle,setHandle]=useState("")
 const [day,D]=useState(1),[month,M]=useState(1),[year,Y]=useState(2005)
 const [password,pass]=useState(""),[ticket,save]=useState("")
 const [error,warn]=useState(""),[busy,wait]=useState(false)
 const prefix="+"+getCountryCallingCode(region)
 const parsed=parsePhoneNumberFromString(number,region)
 const phone=parsed?.number
 const birthday=[year,month,day].map(x=>String(x).padStart(2,"0")).join("-")
 const days=new Date(year,month,0).getDate()
 useEffect(()=>{if(day>days)D(days)},[days,day])
 useEffect(()=>{if(delay){const t=setTimeout(()=>tick(delay-1),1000);return()=>clearTimeout(t)}},[delay])
 useEffect(()=>{if(step==="sms"){const t=setTimeout(()=>pin(demo),800);return()=>clearTimeout(t)}},[demo,step])
 useEffect(()=>{
  if(step!=="waiting")return
  let stopped=false,t=0
  let pending=false
  async function check(){
   if(pending||stopped)return
   pending=true;clearTimeout(t)
   try{
    const result=await api.post<any>("/api/vibex/auth/login/claim",{ticket})
    if(stopped)return
    if(result.sessionId)await signed(result.sessionId)
    else {pending=false;t=window.setTimeout(check,2000)}
   }catch(e:any){if(!stopped){go("choices");warn(e.status===403?"Вход отклонён":reasons(e))}}
  }
  recheck.current=check
  void check()
  return()=>{stopped=true;clearTimeout(t)}
 },[step,ticket])
 const next=(s:string)=>{warn("");pass("");pin("");go(s)}
 function sms(){
  warn("")
  const code=String(100000+Math.floor(Math.random()*900000))
  remember(phone||"");issue(code);tick(30);pin("");go("sms")
 }
 async function submit(){
  if(busy||["qr","choices","welcome","waiting"].includes(step))return
  warn("");wait(true)
  try{
   if(["register","bot","confirm","password"].includes(step)&&(!parsed?.isPossible()||!phone?.startsWith(prefix)))return warn("Проверьте номер и код страны")
   if(step==="register"){if(delay&&demo&&phone===sentTo)next("sms");else sms();return}
   if(step==="sms"){if(digits!==demo)return warn("Неверный код");return next(bind?"date":"identity")}
   if(step==="identity"){
    if(!name.trim()||name.includes("@")||!/^[\p{L}\p{N}_.+!-]{1,32}$/u.test(handle))return warn("Проверьте имя и короткое имя")
    if(!(await api.get<any>("/api/vibex/auth/available?handle="+encodeURIComponent(handle))).available)return warn("Короткое имя занято")
    return next("date")
   }
   if(step==="date"){
    if(birthday>new Date().toISOString().slice(0,10))return warn("Дата рождения в будущем")
    return next("create")
   }
   if(step==="create"){
    const result=await api.post<any>(bind?"/api/vibex/account/bind":"/api/vibex/auth/register",{name,handle,birthday,phone,password})
    if(bind){await queryClient.invalidateQueries({queryKey:["vibex","me"]});onCancel()}
    else await signed(result.sessionId)
    return
   }
   const res=await api.post<any>("/api/vibex/auth/login/"+(step==="code"?"claim":step),step==="code"?{ticket,digits}:{phone,password})
   if(res.sessionId)return await signed(res.sessionId)
   save(res.ticket);next(step==="bot"?"code":"waiting")
  }catch(e:any){warn(step==="code"&&e.status===400?"Неверный код":reasons(e))}
  finally{wait(false)}
 }
 const back:any={register:"welcome",sms:"register",identity:"sms",date:bind?"sms":"identity",create:"date",qr:"choices",choices:"register",password:"choices",confirm:"choices",bot:"choices",code:"choices",waiting:"choices"}
 const titles:any={register:bind?"Привязать номер":"Регистрация",sms:"Код из SMS",identity:"Как вас зовут?",date:"Когда у вас день рождения?",create:"Создайте пароль",choices:"Способ входа",bot:"Код от бота Match",confirm:"Подтвердите вход",password:"С возвращением",code:"Код из Match",waiting:"Подтвердите вход"}
 const choice=(s:string,text:string,primary=false)=><button type="button" className={primary?"auth-primary":"auth-secondary"} onClick={()=>next(s)}>{text}</button>
 const start=step==="register"&&!bind

 return <div className={'match-auth '+(bind?'absolute inset-0 z-50 bg-surface':'')} data-step={start?"start":step}>
  <div aria-hidden className="auth-waves"/>
  <form key={step} className="match-auth-card" onSubmit={e=>{e.preventDefault();void submit()}}>
   {(step!=="register"||onCancel)&&<button type="button" aria-label="Назад" className="auth-back" onClick={()=>step==="register"?onCancel():next(back[step])}><RiArrowLeftSLine/></button>}
   <div className="auth-brand"><div><img src={start?"/icon.jpeg":"/loop.png"} alt=""/></div>Match</div>
   {start&&<><h1>Найди своих людей</h1><p className="auth-intro">Знакомства и общение<br/>с интересными людьми</p><div className="auth-dash"/></>}
   <div className="auth-body">
   {step==="qr"?<><DesktopLogin/>{choice("choices","Выбрать другой способ ›")}</>:
   <><h1>{titles[step]}</h1>
   {step==="password"&&<p>Рады снова видеть тебя в Match 💜</p>}
   {step==="choices"&&<>{choice("qr","Войти по QR-коду",true)}{choice("confirm","Подтвердить на другом устройстве")}{choice("bot","Получить код от бота Match")}{choice("password","Номер телефона и пароль")}</>}
   {["register","password","confirm","bot"].includes(step)&&<div className="phone-line">
    <label className="auth-field relative"><span>{flag(region)}</span><strong>{prefix}</strong><RiArrowDownSLine size={18}/>
     <select aria-label="Страна" className="absolute inset-0 w-full opacity-0" value={region} onChange={e=>{country(e.target.value as CountryCode);write("")}}>
      {countries.map(c=><option value={c} key={c}>{flag(c)} {names.of(c)} +{getCountryCallingCode(c)}</option>)}
     </select>
    </label>
    <label className="auth-field"><input type="tel" autoComplete="tel-national" placeholder={start?"Введите номер телефона":"Номер телефона"} required value={number} onChange={e=>write(e.target.value.replace(/[^\d+ ()-]/g,"").slice(0,24))}/></label>
   </div>}
   {step==="sms"&&<><p>{phone} · Демо-код</p><p>SMS не отправляется. Используйте тестовый номер. После привязки изменить его нельзя.</p><Pin value={digits} set={pin}/><button type="button" className="text-sm text-primary disabled:text-text-secondary" disabled={delay>0} onClick={sms}>Запросить код повторно{delay?' через '+delay+' с':''}</button></>}
   {step==="identity"&&<><label className="auth-field"><input required placeholder="Имя или имя и фамилия" maxLength={64} value={name} onChange={e=>setName(e.target.value)}/></label><label className="auth-field"><strong className="text-primary">@</strong><input required placeholder="Короткое имя" autoCapitalize="none" maxLength={32} value={handle} onChange={e=>setHandle(e.target.value.replace(/^@/,""))}/></label></>}
   {step==="date"&&<><p>Дата рождения не отображается в публичном профиле.</p><div className="match-wheels"><Wheel label="День" min={1} max={days} value={day} change={D}/><Wheel label="Месяц" min={1} max={12} month value={month} change={M}/><Wheel label="Год" min={1900} max={new Date().getFullYear()} value={year} change={Y}/></div></>}
   {["create","password"].includes(step)&&<><label className="auth-field"><RiLockLine size={20}/><input type="password" autoComplete={step==="create"?"new-password":"current-password"} required minLength={step==="create"?8:1} maxLength={128} placeholder="Пароль" value={password} onChange={e=>pass(e.target.value)}/></label>{step==="create"&&<p>От 8 символов. Для демо используйте отдельный пароль.</p>}</>}
   {step==="code"&&<><p>Откройте чат с ботом Match на основном устройстве и введите шесть цифр.</p><Pin value={digits} set={pin}/></>}
   {step==="waiting"&&<><p>Откройте Match на другом устройстве<br/>и подтвердите вход</p><div className="devices-art"/><button type="button" className="auth-primary" onClick={()=>{recheck.current();warn("Ждём подтверждения на другом устройстве")}}>Я подтвердил вход</button>{choice("choices","Выбрать другой способ")}</>}
   {!["choices","waiting"].includes(step)&&<button className="auth-primary" type="submit" disabled={busy||(["sms","code"].includes(step)&&digits.length!==6)}>{busy?"Проверяем…":step==="password"?"Войти":step==="create"?bind?"Привязать номер":"Создать профиль":"Продолжить"}</button>}</>}
   {start&&<>{choice("password","У меня уже есть аккаунт")}<Legal/></>}
   {step==="password"&&<><button type="button" className="other-method" onClick={()=>next("choices")}>Забыли пароль? Другой способ входа</button><div className="auth-foot"><img src="/loop.png" alt=""/></div>Нет аккаунта? <button type="button" className="text-primary font-semibold" onClick={()=>next("register")}>Зарегистрироваться</button></>}
   {error&&<div role="alert" className="mt-4 text-sm text-red-500">{error}</div>}
  </div></form>
 </div>
}

export function AccountAccess({phone,birthday}:{phone?:string;birthday?:string}){
 const [binding,bind]=useState(false),[message,say]=useState(""),[change,open]=useState(false)
 if(!phone)return binding?<VibexAuthScreen bind onCancel={()=>bind(false)}/>:<button className="auth-secondary" onClick={()=>bind(true)}>Привязать номер и создать пароль</button>
 return <section className="profile-private">
 <div className="flex justify-between"><span>Дата рождения</span><span className="text-text-secondary">{birthday?new Date(birthday+"T12:00:00").toLocaleDateString("ru-RU",{dateStyle:"long"}):"Не указана"}</span></div>
 <div className="flex justify-between"><span>Номер телефона</span><span className="text-text-secondary">{phone}</span></div>
 <button className="auth-secondary" onClick={()=>{open(!change);say("")}}>{change?"Отмена":"Сменить пароль"}</button>
 {change&&<form onSubmit={async e=>{
  e.preventDefault()
  const data=Object.fromEntries(new FormData(e.currentTarget))
  try{await api.post("/api/vibex/account/password",data);open(false);say("Пароль изменён")}
  catch(e:any){say(e.status===403?"Неверный текущий пароль":reasons(e))}
 }}>
 <label className="auth-field"><input name="current" required type="password" placeholder="Текущий пароль" autoComplete="current-password"/></label>
 <label className="auth-field"><input name="password" required minLength={8} maxLength={128} type="password" placeholder="Новый пароль от 8 символов" autoComplete="new-password"/></label>
 <button className="auth-primary">Сохранить пароль</button>
 </form>}
 <p role="status" className="mt-2 text-center text-sm">{message}</p>
 </section>
}
