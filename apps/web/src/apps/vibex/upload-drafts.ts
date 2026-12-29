import {useEffect,useSyncExternalStore} from "react"
import {toast} from "@/ui/overlays"
import {useVibexSession} from "./vibex-session"
import {queryClient} from "@/lib/query"
import {filesApi,uploadWithProgress,vk} from "./data"
import type {Attachment} from "./draft-media"

let database:Promise<IDBDatabase>|undefined
function db(){
 return database??=new Promise<IDBDatabase>((resolve,reject)=>{
  const req=indexedDB.open("match-composer",1)
  req.onupgradeneeded=()=>req.result.createObjectStore("attachments",{keyPath:"key"}).createIndex("room","room")
  req.onsuccess=()=>resolve(req.result)
  req.onerror=()=>reject(req.error)
 })
}
let warned=false
function warn(){
 if(!warned)toast({title:"Мало места или отключено хранилище. Вложения сохранятся только до закрытия вкладки.",tone:"danger"})
 warned=true
}
async function persist(room:string,a:Attachment,remove=false){
 try{
  const tx=(await db()).transaction("attachments","readwrite")
  tx.onabort=warn
  const store=tx.objectStore("attachments")
  if(remove)store.delete(a.key)
  else store.put({room,key:a.key,file:a.file,name:a.file.name,order:a.order,kind:a.kind})
 }catch{warn()}
}
const cache=new Map<string,UploadDraft>()
type State={items:Attachment[];loading:boolean;stage:"idle"|"waiting"|"sending"}
class UploadDraft{
 state:State={items:[],loading:true,stage:"idle"}
 listeners=new Set<()=>void>()
 constructor(readonly room:string,readonly session:string|null){}
 subscribe=(fn:()=>void)=>{this.listeners.add(fn);return ()=>{this.listeners.delete(fn)}}
 read=()=>this.state
 update(p:Partial<State>){
  const previous=this.state
  this.state={...this.state,...p}
  if(!this.state.loading&&(previous.loading||this.state.items.length!==previous.items.length))try{
   const key="match.count."+this.room
   if(this.state.items.length)localStorage.setItem(key,String(this.state.items.length))
   else localStorage.removeItem(key)
  }catch{}
  for(const l of this.listeners)l()
 }
 patch(a:Attachment,fields:Partial<Attachment>){
  this.update({items:this.state.items.map(x=>x.key===a.key?{...x,...fields}:x)})
 }
 restoring=false
 async restore(){
  if(this.restoring)return
  this.restoring=true
  try{
   const request=(await db()).transaction("attachments").objectStore("attachments").index("room").getAll(this.room)
   const rows=await new Promise<(Attachment & {name?:string})[]>((yes,no)=>{request.onsuccess=()=>yes(request.result);request.onerror=()=>no(request.error)})
   const items=rows.sort((a,b)=>a.order-b.order).map(x=>{
    let dto=null
    try{dto=JSON.parse(localStorage.getItem("match.upload."+x.key)||"null")}catch{}
    const file=x.file.name?x.file:new File([x.file],x.name||"file",{type:x.file.type})
    return {...x,file,dto,ctl:new AbortController(),url:x.kind==="file"?null:URL.createObjectURL(x.file),progress:dto?1:0}
   })
   this.update({items,loading:false})
   this.pump()
  }catch{warn();this.update({loading:false})}
 }
 add(file:File,kind:Attachment["kind"]){
  if(this.state.loading||this.state.stage!=="idle")return
  const a:Attachment={key:crypto.randomUUID(),order:Math.max(Date.now(),(this.state.items.at(-1)?.order||0)+1),file,kind,url:kind==="file"?null:URL.createObjectURL(file),ctl:new AbortController(),dto:null,progress:0}
  this.update({items:[...this.state.items,a]})
  void persist(this.room,a)
  this.pump()
 }
 release(a:Attachment,discard:boolean){
  if(discard){
   a.ctl.abort()
   if(a.dto)void filesApi.discard(a.dto.id).catch(()=>{})
  }
  if(a.url)setTimeout(()=>URL.revokeObjectURL(a.url!),500)
  try{localStorage.removeItem("match.upload."+a.key)}catch{}
  void persist(this.room,a,true)
 }
 remove=(key:string)=>{
  const a=this.state.items.find(x=>x.key===key)
  if(!a||this.state.stage==="sending")return
  this.cancel()
  this.update({items:this.state.items.filter(x=>x.key!==key)})
  this.release(a,true)
 }
 jobs=new Set<string>()
 pump(){
  if(this.session!==useVibexSession.getState().active)return
  for(const a of this.state.items){
   if(this.jobs.size>=3)break
   if(a.dto||a.failed||this.jobs.has(a.key))continue
   this.jobs.add(a.key)
   void uploadWithProgress(a.file,"message",{signal:a.ctl.signal,onProgress:p=>this.patch(a,{progress:p})}).then(dto=>{
    if(a.ctl.signal.aborted){void filesApi.discard(dto.id).catch(()=>{});return}
    try{localStorage.setItem("match.upload."+a.key,JSON.stringify(dto))}catch{}
    this.patch(a,{progress:1,dto})
   }).catch(()=>{
    if(a.ctl.signal.aborted)return
    this.patch(a,{failed:true})
    this.cancel()
    toast({title:"Не удалось загрузить файл. Нажмите на повтор.",body:a.file.name,tone:"danger"})
   }).finally(()=>{this.jobs.delete(a.key);this.pump()})
  }
  if(this.state.stage==="waiting"&&this.state.items.every(a=>a.dto))void this.deliver()
 }
 retry=(key:string)=>{
  const a=this.state.items.find(x=>x.key===key)
  if(!a?.failed)return
  this.patch(a,{failed:false,progress:0})
  this.pump()
 }
 task?: (ids:string[])=>Promise<void>
 cancel=()=>{
  if(this.state.stage!=="waiting")return
  this.task=undefined
  this.update({stage:"idle"})
 }
 queue(fn:(ids:string[])=>Promise<void>){
  if(this.state.stage!=="idle")return
  this.task=fn
  this.update({stage:"waiting"})
  this.pump()
 }
 async deliver(){
  if(!this.task||this.session!==useVibexSession.getState().active)return
  this.update({stage:"sending"})
  try{
   // Open a just-sent photo or clip immediately, without first downloading it again.
   for(const a of this.state.items){
    const key=vk.file(a.dto!.id)
    if(a.url&&!queryClient.getQueryData(key))queryClient.setQueryData(key,URL.createObjectURL(a.file))
   }
   await this.task(this.state.items.map(a=>a.dto!.id))
   this.state.items.forEach(a=>this.release(a,false))
   this.update({items:[]})
  }catch{toast({title:"Сообщение не отправлено. Черновик сохранён.",tone:"danger"})}
  finally{this.task=undefined;this.update({stage:"idle"})}
 }
}
export function useUploads(owner:string,id:string){
 const room=owner+"."+id
 const session=useVibexSession(s=>s.active)
 let draft=cache.get(room)
 if(!draft||draft.session!==session){
  draft=new UploadDraft(room,session)
  cache.set(room,draft)
 }
 const state=useSyncExternalStore(draft.subscribe,draft.read)
 useEffect(()=>{void draft.restore();draft.pump()},[draft])
 return {draft,...state}
}
const none=()=>()=>{}
export function useUploadCount(owner:string,id:string){
 const room=owner+"."+id
 const d=cache.get(room)
 return useSyncExternalStore(d?.subscribe??none,()=>{
  if(d&&!d.state.loading)return d.state.items.length
  try{return Number(localStorage.getItem("match.count."+room))}catch{return 0}
 })
}
