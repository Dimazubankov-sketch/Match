import {useEffect,useRef} from 'react'
import type {StoryTransform,StoryLayer} from '@voidex/shared'
import {useFileUrl} from './data'
export const origin:StoryTransform={x:540,y:960,w:1080,h:1920,angle:0,brightness:100,contrast:100,saturation:100}
export function place(p?:StoryTransform){
 if(!p)return
 return {
  left:p.x/10.8+'%',top:p.y/19.2+'%',width:p.w/10.8+'%',height:p.h/19.2+'%',
  transform:'translate(-50%, -50%) rotate('+p.angle+'deg)',
  filter:'brightness('+p.brightness+'%) contrast('+p.contrast+'%) saturate('+p.saturation+'%)'
 }
}
export function Layer({item,paused}:{item:StoryLayer;paused:boolean}){
 const {data}=useFileUrl(item.file.id)
 const video=useRef<HTMLVideoElement>(null)
 useEffect(()=>{
  const el=video.current
  if(!el)return
  if(paused)el.pause()
  else void el.play().catch(()=>{})
 },[data,paused])
 if(!data)return null
 return <div style={place(item)} className="st-media-layer">{item.file.kind==='video'?
 <video ref={video} className="size-full" src={data} loop muted playsInline/>:
 <img alt="" src={data} className="size-full"/>}</div>
}
