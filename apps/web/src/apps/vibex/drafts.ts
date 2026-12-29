import {create} from "zustand"
const cache=new Map<string,string>()
const useDrafts=create<{items:Record<string,string>;}>(()=>({items:{}}))
function read(key:string){
 try{return localStorage.getItem(key)||""}catch{return cache.get(key)||""}
}
export function useDraft(owner:string,id:string){
 const key="match.draft."+owner+"."+id
 const text=useDrafts(s=>s.items[key]??read(key))
 function save(value:string){
  if(value)cache.set(key,value);else cache.delete(key)
  try{if(value)localStorage.setItem(key,value);else localStorage.removeItem(key)}catch{}
  useDrafts.setState(s=>({items:{...s.items,[key]:value}}))
 }
 return [text,save] as const
}
