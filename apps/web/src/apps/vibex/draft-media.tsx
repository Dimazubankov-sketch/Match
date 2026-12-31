import {Trash} from "./jelly"
import {useLayoutEffect,useRef,useState} from "react"
import {AnimatePresence,motion,useReducedMotion} from "motion/react"
import {RiCloseLine,RiFileLine} from "@remixicon/react"
import type {VibexFileDto} from "@voidex/shared"

export type Attachment={order:number;failed?:boolean;key:string;file:File;url:string|null;kind:"image"|"video"|"file";progress:number;ctl:AbortController;dto:VibexFileDto|null}

function Clip({url}:{url:string}){
 const [duration,set]=useState(0)
 return <><video playsInline muted preload="metadata" src={url+"#t=0.01"} onLoadedMetadata={e=>{if(Number.isFinite(e.currentTarget.duration))set(Math.ceil(e.currentTarget.duration))}}/>
 <small>{Math.floor(duration/60)}:{String(duration%60).padStart(2,"0")}</small></>
}

function MediaPreview({item,close,remove}:{item:Attachment;close:()=>void;remove:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null)
 const reduce=useReducedMotion()
 useLayoutEffect(()=>{
  const d=dialog.current!
  d.showModal()
  return ()=>d.close()
 },[])
 return <dialog ref={dialog} data-gesture-owner className="draft-view" aria-label="Просмотр вложения" onCancel={close}>
  <motion.div drag="y" dragConstraints={{top:0,bottom:0}} dragElastic={.8} onDragEnd={(_,i)=>{if(i.offset.y>95||i.velocity.y>600)close()}}
   initial={reduce?false:{scale:.75,opacity:0}} animate={{scale:1,opacity:1}} transition={{duration:.22}}>
   {item.kind==="video"?<video src={item.url!} controls playsInline/>:<img src={item.url!} alt={item.file.name} draggable={false}/>}
  </motion.div>
  <button aria-label="Закрыть" onClick={close}><RiCloseLine/></button>
  <button aria-label="Удалить вложение" onClick={remove}><Trash/></button>
 </dialog>
}

export function DraftMedia({items,remove,retry,locked}:{items:Attachment[];remove:(key:string)=>void;retry:(key:string)=>void;locked:boolean}){
 const [key,view]=useState<string|null>(null)
 const active=items.find(a=>a.key===key)
 const rail=useRef<HTMLDivElement>(null)
 const last=useRef(0)
 const reduce=useReducedMotion()
 useLayoutEffect(()=>{
  const el=rail.current
  if(el&&items.length>last.current)el.scrollTo({left:el.scrollWidth,behavior:reduce?"auto":"smooth"})
  last.current=items.length
 },[items.length,reduce])
 return <>
 <AnimatePresence>
 {items.length>0&&<motion.div className="draft-tray" data-testid="composer-files" initial={{height:0,opacity:0}} animate={{height:"auto",opacity:1}} exit={{height:0,opacity:0}} transition={{duration:reduce?0:.23,ease:[.2,.75,.25,1]}}>
  <motion.div layoutScroll ref={rail} data-gesture-owner className="draft-rail">
   <AnimatePresence mode="popLayout">
   {items.map(a=><motion.div key={a.key} className="draft-tile" data-testid="composer-file" data-uploading={!a.dto||undefined}
    layout="position" initial={{scale:.72,y:10,opacity:0}} animate={{scale:1,y:0,opacity:1}} exit={{scale:.5,opacity:0}}
    transition={{duration:reduce?0:.21,ease:[.19,.82,.25,1]}}>
    {a.url?<button className="draft-open" aria-label={"Открыть "+a.file.name} onClick={()=>view(a.key)}>
     {a.kind==="video"?<Clip url={a.url}/>:<img alt="" draggable={false} src={a.url}/>}
    </button>:<span><RiFileLine/>{a.file.name}</span>}
    {a.failed?<button className="upload-retry" onClick={()=>retry(a.key)}>Повторить</button>:!a.dto&&<div className="upload-meter" role="progressbar" aria-label={a.file.name} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor(a.progress*100)}>
     <svg viewBox="0 0 44 44"><circle cx="22" cy="22" r="18"/><circle cx="22" cy="22" r="18" pathLength="1" strokeDasharray="1" strokeDashoffset={1-a.progress}/></svg>
     <b>{a.progress===1?"…":Math.floor(a.progress*100)+"%"}</b>
    </div>}
    <button disabled={locked} className="draft-remove" aria-label={"Убрать "+a.file.name} data-testid="composer-file-cancel" onPointerDown={e=>e.preventDefault()} onClick={()=>remove(a.key)}><RiCloseLine/></button>
   </motion.div>)}
   </AnimatePresence>
  </motion.div>
 </motion.div>}
 </AnimatePresence>
 {active&&<MediaPreview item={active} close={()=>view(null)} remove={()=>{view(null);remove(active.key)}}/>}
 </>
}
