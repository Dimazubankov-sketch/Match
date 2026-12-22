import {useEffect,useState} from 'react'
import {api} from '@/lib/api'
import {queryClient} from '@/lib/query'
import {PROFILES_KEY,switchVibexProfile} from './vibex-session'

export function HandleForm({profile}: {profile?:{handle:string;changeAfter?:number}}){
 const [name,setName]=useState(''),[busy,wait]=useState(false),[error,report]=useState('')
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
  wait(true)
  try{
   if(profile){
    await api.patch('/api/vibex/profile',{handle})
    await Promise.all([PROFILES_KEY,['vibex']].map(queryKey=>queryClient.invalidateQueries({queryKey})))
   }else{
    const p=await api.post<{sessionId:string}>('/api/vibex/auth/demo',{name:name.trim(),handle})
    await queryClient.invalidateQueries({queryKey:PROFILES_KEY})
    switchVibexProfile(p.sessionId)
   }
  }catch(e:any){report(e.status===409?'Это имя занято':e.status===429?'Имя можно менять раз в 30 дней':'Проверь имя и попробуй ещё раз')}finally{wait(false)}
 }
 const warning=handle&&!valid?'До 32 знаков. Буквы, цифры и _ . + ! -':error
 return <form onSubmit={e=>{e.preventDefault();void enter()}}>
 {!profile&&<input required className="w-full rounded-2xl bg-surface-secondary p-4" maxLength={64} placeholder="Имя или имя и фамилия" value={name} onChange={e=>setName(e.target.value)}/>}
 <label className="my-2 flex items-center rounded-2xl bg-surface-secondary p-4 text-primary" style={{boxShadow:warning?'inset 0 0 0 2px #ed374b':undefined}}>@<input required autoCapitalize="none" autoCorrect="off" spellCheck={false} disabled={locked} className="w-full text-text outline-none" placeholder="Короткое имя" aria-invalid={!!warning} value={handle} onChange={e=>set(e.target.value.normalize('NFKC').replace(/^@/,''))}/></label>
 {warning&&<p role="alert" className="text-sm text-red-500">{warning}</p>}
 {profile&&<p className="text-sm text-text-secondary">{locked?'Следующая смена с '+new Date(profile.changeAfter!).toLocaleString('ru-RU'):'Менять короткое имя можно раз в 30 дней'}</p>}
 {!locked&&<button disabled={busy||!!warning||!valid||(profile?handle===profile.handle:!name.trim())} className="my-3 w-full rounded-2xl bg-primary p-4 font-semibold text-white disabled:opacity-50">{busy?'Сохраняем…':profile?'Сохранить':'Создать профиль'}</button>}
 </form>
}
export function VibexAuthScreen({onCancel}:any){
 return <div className="m-auto w-full max-w-sm px-7 text-center">
 <img className="mx-auto w-36" src="/mark.png" alt=""/><h1 className="text-4xl font-bold tracking-tight">Match</h1>
 <p className="my-6 text-sm text-text-secondary">Личное демо без пароля. Профили доступны в этом браузере и видят общую ленту.</p>
 <HandleForm/>{onCancel&&<button onClick={onCancel}>Назад</button>}</div>
}
