import {queryClient} from "@/lib/query"

const sizes=new Map<string,{bytes:number,type:string}>()
export function cacheMedia(blob:Blob){
  const url=URL.createObjectURL(blob)
  sizes.set(url,{bytes:blob.size,type:blob.type.split("/")[0]})
  return url
}
export const limits=[32,128,512,Infinity]
export function limitIndex(){
  try{
    const value=Number(localStorage.getItem("match.cacheLimit")??3)
    return limits[value]===undefined?3:value
  }catch{return 3}
}
export function mediaEntries(){
  return queryClient.getQueryCache().findAll({queryKey:["vibex"]}).flatMap(query=>{
    const entry=sizes.get(query.state.data as string)
    if(!entry)return []
    return [{...entry,query,available:!query.getObserversCount()&&query.state.fetchStatus==="idle"}]
  })
}
export function trimMedia(){
  const limit=limits[limitIndex()]*1048576
  if(!Number.isFinite(limit))return
  const entries=mediaEntries()
  let total=entries.reduce((n,e)=>n+e.bytes,0)
  for(const e of entries.sort((a,b)=>a.query.state.dataUpdatedAt-b.query.state.dataUpdatedAt)){
    if(total<=limit)break
    if(!e.available)continue
    queryClient.getQueryCache().remove(e.query)
    total-=e.bytes
  }
}
queryClient.getQueryCache().subscribe(e=>{
  const url=e.query.state.data
  if(typeof url!=="string"||!sizes.has(url))return
  if(e.type==="removed")sizes.delete(url)
  else if(e.type==="observerRemoved"||e.type==="updated")queueMicrotask(trimMedia)
})
