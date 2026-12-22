import {useState} from 'react'
import {queryClient} from '@/lib/query'
import {PROFILES_KEY,switchVibexProfile} from './vibex-session'
export function VibexAuthScreen({onCancel}:any){
 const [name,setName]=useState(''),[busy,wait]=useState(false),[error,report]=useState('')
 async function enter(){
 wait(true)
 try{
 const r=await fetch('/api/vibex/auth/demo',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:name.trim()})})
 if(!r.ok)throw Error()
 const p=await r.json()
 await queryClient.invalidateQueries({queryKey:PROFILES_KEY})
 switchVibexProfile(p.sessionId)
 }catch{report('Не удалось открыть профиль. Попробуй ещё раз.')}finally{wait(false)}
 }
 return <div className="m-auto w-full max-w-sm px-7 text-center">
 <img className="mx-auto w-36" src="/mark.png" alt=""/><h1 className="text-4xl font-bold tracking-tight">Match</h1>
 <p className="my-6 text-sm text-text-secondary">Демоверсия без телефона и пароля. Используй вымышленное имя. Публикации видны другим участникам.</p>
 <form onSubmit={e=>{e.preventDefault();void enter()}}>
 <input className="w-full rounded-2xl bg-surface-secondary p-4" maxLength={32} placeholder="Имя для нового профиля" value={name} onChange={e=>setName(e.target.value)}/>
 <button disabled={busy} className="my-3 w-full rounded-2xl bg-primary p-4 font-semibold text-white">{busy?'Открываем…':name.trim()?'Создать демопрофиль':'Войти как гость'}</button>
 </form>{error}{onCancel&&<button onClick={onCancel}>Назад</button>}</div>
}
