import {VibexAvatar} from "@/brand/brand"
import {useVibexSelf} from "./vibex-session"

import {Reaction} from "./reactions"
import {Trash} from "./jelly"
import {RiDownloadLine,RiGridLine,RiLink,RiMapPinLine,RiTimeLine} from "@remixicon/react"
import {Collage} from "./collage"
import {origin,place} from "./story-layers"
import type {StoryTransform} from '@voidex/shared'
import {PremiumOffer} from './icon-choice'
import {useAdWallet} from "./creator-studio"
import {Mentions} from "./mentions"
import {useEffect,useRef,useState,useLayoutEffect,type PointerEvent} from "react"
import {createPortal} from "react-dom"
import {RiCameraSwitchLine,RiFlashlightLine,RiImageLine,RiCloseLine,RiPencilLine,RiArrowGoBackLine,RiEraserLine,RiArrowRightLine,RiAlignCenter,RiEmotionHappyLine,RiVolumeMuteLine,RiVolumeUpLine,RiContrast2Line,RiArrowUpSLine,RiCheckLine,RiSettings3Line} from "@remixicon/react"
import {useChats,useVibexMe,uploadLimit,checkVibexFile,publishStory} from "./data"
import "./story-studio.css"

const W=1080,H=1920
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n))
function encode(c:HTMLCanvasElement,png=false){
 return new Promise<File>((resolve,reject)=>c.toBlob(b=>b?resolve(new File([b],png?"ink.png":"story.jpg",{type:b.type})):reject(),png?"image/png":"image/jpeg",.92))
}
function surface(){
 const c=document.createElement("canvas")
 c.width=W;c.height=H
 return c
}
function cover(c:HTMLCanvasElement,media:HTMLVideoElement|HTMLImageElement,mirror=false){
 const ctx=c.getContext("2d")!
 const w=media instanceof HTMLVideoElement?media.videoWidth:media.naturalWidth,h=media instanceof HTMLVideoElement?media.videoHeight:media.naturalHeight
 const scale=Math.max(W/w,H/h)
 ctx.save()
 if(mirror){ctx.translate(W,0);ctx.scale(-1,1)}
 ctx.drawImage(media,(W-w*scale)/2,(H-h*scale)/2,w*scale,h*scale)
 ctx.restore()
}
export function StoryComposer({open,onClose}:{open:boolean;onClose:()=>void}){
 return open?createPortal(<Studio close={onClose}/>,document.body):null
}
function Studio({close}:{close:()=>void}){
 const [media,setMedia]=useState<File|"blank"|null>(null)
 return <div className="studio" data-gesture-owner role="dialog" aria-modal="true" aria-label="Новая история">
  {media?<Editor media={media} back={()=>setMedia(null)} close={close}/>:<Camera close={close} choose={setMedia}/>}
 </div>
}
const invalid=(file:File)=>file.size>uploadLimit()?"Превышен лимит загрузки":!file.size||checkVibexFile(file,"story")?"Нужны фото JPG, PNG, WebP или видео MP4, MOV, WebM":""
function Camera({close,choose}:{close:()=>void;choose:(f:File|"blank")=>void}){
 const [collage,grid]=useState(false)
 const [front,flip]=useState(false),[video,mode]=useState(false),[ready,setReady]=useState(false)
 const [error,err]=useState(""),[recording,record]=useState(false),[options,settings]=useState(false)
 const [mic,sound]=useState(true),[torch,flash]=useState(false),[light,available]=useState(false)
 const screen=useRef<HTMLCanvasElement>(null)
 const preview=useRef<HTMLVideoElement>(null),gallery=useRef<HTMLInputElement>(null),native=useRef<HTMLInputElement>(null)
 const rec=useRef<MediaRecorder|null>(null),hold=useRef<number>(0),held=useRef(false),pending=useRef(false)
 const [seconds,tick]=useState(0)
 function select(f?:File){
  if(!f)return
  const bad=invalid(f)
  if(bad)err(bad)
  else choose(f)
 }
 useEffect(()=>{
  let frame=0,tick=0,shown=false
  let disposed=false,stream:MediaStream|undefined
  const el=preview.current!
  setReady(false);err("");flash(false);available(false)
  async function start(){
   try{
    stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:front?"user":"environment"},width:{ideal:1920},height:{ideal:1080}}})
    if(disposed){stream.getTracks().forEach(t=>t.stop());return}
    el.srcObject=stream
    available(!!(stream.getVideoTracks()[0].getCapabilities?.() as any)?.torch)
    await el.play()
    function paint(){
     if(disposed)return
     if(el.readyState>=2&&el.videoWidth&&el.videoHeight&&screen.current){
      cover(screen.current,el,front)
      if(!shown){shown=true;setReady(true)}
     }
     if(el.requestVideoFrameCallback)frame=el.requestVideoFrameCallback(paint)
     else tick=requestAnimationFrame(paint)
    }
    paint()
   }catch{if(!disposed)err("Камера недоступна. Разрешите доступ или выберите файл из галереи.")}
  }
  void start()
  return ()=>{
   disposed=true
   el.cancelVideoFrameCallback?.(frame);cancelAnimationFrame(tick)
   clearTimeout(hold.current)
   pending.current=false
   if(rec.current?.state==="recording"){rec.current.onstop=null;rec.current.stop()}
   rec.current?.stream.getTracks().forEach(t=>t.stop())
   stream?.getTracks().forEach(t=>t.stop())
   el.srcObject=null
  }
 },[front])
 useEffect(()=>{
  if(!recording)return
  const start=Date.now()
  const timer=setInterval(()=>tick(Math.floor((Date.now()-start)/1000)),250)
  return ()=>clearInterval(timer)
 },[recording])
 const stop=()=>{
  pending.current=false
  if(rec.current?.state==="recording")rec.current.stop()
 }
 async function startVideo(){
  if(!ready||pending.current||recording)return
  if(!window.MediaRecorder){native.current!.accept="video/*";native.current!.click();return}
  pending.current=true
  let audio:MediaStream|undefined
  try{
   if(mic)audio=await navigator.mediaDevices.getUserMedia({audio:true})
   if(!pending.current){audio?.getTracks().forEach(t=>t.stop());return}
   const stream=preview.current!.srcObject as MediaStream
   const tracks=new MediaStream([...stream.getVideoTracks(),...(audio?.getAudioTracks()||[])])
   const mimeType=["video/mp4","video/webm"].find(type=>MediaRecorder.isTypeSupported(type))
   const r=rec.current=new MediaRecorder(tracks,{...(mimeType?{mimeType}:{}),videoBitsPerSecond:3000000})
   const chunks:Blob[]=[]
   let size=0
   r.ondataavailable=e=>{chunks.push(e.data);size+=e.data.size;if(size>46_000_000)stop()}
   r.onstop=()=>{
    audio?.getTracks().forEach(t=>t.stop())
    pending.current=false;record(false)
    if(preview.current)select(new File(chunks,"camera."+(r.mimeType.includes("mp4")?"mp4":"webm"),{type:r.mimeType}))
   }
   r.start(500);tick(0);record(true);err("")
  }catch{
   pending.current=false;audio?.getTracks().forEach(t=>t.stop())
   if(mic){sound(false);err("Не удалось начать запись. Повторите без микрофона или проверьте доступ.")}
   else err("Не удалось включить запись. Используйте камеру телефона.")
  }
 }
 async function snap(){
  try{const c=surface();cover(c,preview.current!,front);select(await encode(c))}catch{err("Не удалось сделать снимок")}
 }
 function down(e:PointerEvent<HTMLButtonElement>){
  if(video||recording||!ready)return
  e.currentTarget.setPointerCapture(e.pointerId)
  held.current=false
  hold.current=window.setTimeout(()=>{held.current=true;void startVideo()},320)
 }
 function up(){
  clearTimeout(hold.current)
  if(held.current){held.current=false;stop()}
  else if(recording||pending.current)stop()
  else if(video)void startVideo()
  else void snap()
 }
 return <>
  <div className="st-frame camera">
   <video ref={preview} playsInline muted autoPlay className="st-camera-source" aria-hidden/>
   <canvas ref={screen} width={W} height={H} className="st-media"/>
   {!collage&&<><div className="st-top">
    <button aria-label="Закрыть" onClick={close}><RiCloseLine/></button>
    {recording?<b>● {Math.floor(seconds/60)}:{String(seconds%60).padStart(2,"0")}</b>:<button disabled={!light} aria-label="Фонарик" aria-pressed={torch} onClick={async()=>{
     try{await (preview.current!.srcObject as MediaStream).getVideoTracks()[0].applyConstraints({advanced:[{torch:!torch} as MediaTrackConstraintSet]});flash(!torch)}catch{err("Фонарик недоступен")}
    }}><RiFlashlightLine/></button>}
    <button disabled={recording} aria-label="Настройки камеры" onClick={()=>settings(!options)}><RiSettings3Line/></button>
   </div>
   {options&&<div className="st-settings">
    <button onClick={()=>{sound(!mic);settings(false)}}>{mic?<RiVolumeUpLine/>:<RiVolumeMuteLine/>}Микрофон {mic?"вкл.":"выкл."}</button>
    <button onClick={()=>native.current?.click()}>Камера телефона</button>
   </div>}
   {!recording&&<button className="collage-launch" onClick={()=>grid(true)}><RiGridLine/>Коллаж</button>}

   {!recording&&<button className="blank-story" aria-label="Текстовая история" onClick={()=>choose("blank")}>Aa</button>}
   {error&&<div className="st-error" role="alert">{error}{!ready&&<button onClick={()=>native.current?.click()}>Снять на телефон</button>}</div>}
   <button className="shutter" disabled={!ready} aria-label={recording?"Остановить":video?"Записать видео":"Снять фото"} data-rec={recording} data-video={video}
    onPointerDown={down} onPointerUp={up} onPointerCancel={()=>{clearTimeout(hold.current);if(held.current)stop()}} onContextMenu={e=>e.preventDefault()} onClick={e=>{if(!e.detail)up()}}><i/></button>
  </>}
   {collage&&<Collage choose={choose} close={()=>grid(false)}/>}
  </div>
  {!collage&&<div className="st-foot">
   <button aria-label="Галерея" disabled={recording} onClick={()=>gallery.current?.click()}><RiImageLine/></button>
   <div className="st-modes">{["Фото","Видео"].map((label,i)=><button key={label} disabled={recording} aria-pressed={video===!!i} onClick={()=>mode(!!i)}>{label}</button>)}</div>
   <button aria-label="Сменить камеру" disabled={recording} onClick={()=>flip(!front)}><RiCameraSwitchLine/></button>
  </div>}
  <input hidden type="file" accept="image/*,video/*" ref={gallery} onChange={e=>{select(e.target.files?.[0]);e.target.value=""}}/>
  <input hidden type="file" accept={video?"video/*":"image/*"} capture={front?"user":"environment"} ref={native} onChange={e=>{select(e.target.files?.[0]);e.target.value=""}}/>
 </>
}

const palette=["#ffffff","#18181b","#6d33ff","#27adff","#32d280","#ffdc30","#ff8b32","#ff395e","#fb72d9"]
const fonts=[["Классика","700","Arial, sans-serif"],["Modern","400","system-ui"],["Роман","italic bold","Georgia, serif"],["Моно","bold","monospace"],["Перо","italic","cursive"]]
type Label={id:string;x:number;y:number;size:number;angle:number;align:CanvasTextAlign;color:string;bg:boolean;font:number;text:string}
type Pt={x:number;y:number}
type Stroke={points:Pt[];size:number;color:string;brush:number}
type Piece=StoryTransform&{id:string;file:File;url:string;video:boolean;seconds:number}
type Rect={x:number;y:number;w:number;h:number;angle:number;id:string}
const blank=():Label=>({id:crypto.randomUUID(),x:W/2,y:H/2,size:84,angle:0,align:"center",color:"#ffffff",bg:false,font:0,text:""})
function drawPath(ctx:CanvasRenderingContext,s:Stroke){
 ctx.save()
 ctx.lineWidth=s.size
 ctx.strokeStyle=s.color;ctx.lineJoin=ctx.lineCap="round"
 if(s.brush===1){ctx.globalAlpha=.5;ctx.lineWidth*=2}
 if(s.brush===2){ctx.shadowColor=s.color;ctx.shadowBlur=s.size;ctx.strokeStyle="#ffffff"}
 if(s.brush===3)ctx.globalCompositeOperation="destination-out"
 const [first,...pts]=s.points
 ctx.beginPath();ctx.moveTo(first.x,first.y);ctx.lineTo(first.x+.01,first.y)
 for(const p of pts)ctx.lineTo(p.x,p.y)
 ctx.stroke()
 ctx.restore()
}
function drawLabel(ctx:CanvasRenderingContext,l:Label):Rect{
 const [,weight,family]=fonts[l.font]
 ctx.save()
 ctx.font=weight+" "+l.size+"px "+family
 ctx.translate(l.x,l.y);ctx.rotate(l.angle*Math.PI/180)
 ctx.textAlign=l.align;ctx.textBaseline="middle"
 const lines:string[]=[]
 for(const segment of l.text.split("\n")){
  let row=""
  for(const letter of segment){
   if(row&&ctx.measureText(row+letter).width>W-120){lines.push(row);row=""}
   row+=letter
  }
  lines.push(row)
 }
 const step=l.size*1.2,w=Math.max(...lines.map(row=>ctx.measureText(row).width))+48,h=step*lines.length+20
 const scale=Math.min(1,(H-180)/h)
 ctx.scale(scale,scale)
 if(l.bg){
  ctx.fillStyle=l.color==="#18181b"?"#ffffff":"#16151bce"
  ctx.beginPath();ctx.roundRect(-w/2,-h/2,w,h,22);ctx.fill()
 }else{ctx.shadowColor="#0008";ctx.shadowBlur=7;ctx.shadowOffsetY=2}
 ctx.fillStyle=l.color
 lines.forEach((row,i)=>ctx.fillText(row,l.align==="center"?0:l.align==="left"?24-w/2:w/2-24,(i-(lines.length-1)/2)*step))
 ctx.restore()
 return {x:l.x,y:l.y,w:w*scale,h:h*scale,angle:l.angle,id:l.id}
}
function hit(r:Rect,p:Pt){
 const a=-r.angle*Math.PI/180,dx=p.x-r.x,dy=p.y-r.y
 return Math.abs(dx*Math.cos(a)-dy*Math.sin(a))<=Math.max(55,r.w/2)&&Math.abs(dx*Math.sin(a)+dy*Math.cos(a))<=Math.max(55,r.h/2)
}
function Colors({color,set}:{color:string;set:(color:string)=>void}){
 return <div className="ink-colors">
  <label><input type="color" aria-label="Выбрать цвет" value={color} onChange={e=>set(e.target.value)}/></label>
  {palette.map(c=><button key={c} style={{background:c}} aria-pressed={color===c} aria-label={c} onClick={()=>set(c)}/>)}
 </div>
}
function Editor({media,back,close}:{media:File|"blank";back:()=>void;close:()=>void}){
 const video=media!=="blank"&&(/video/.test(media.type)||/\.(webm|mp4|mov)$/i.test(media.name))
 const [url,src]=useState(""),[ready,loaded]=useState(media==="blank"),[muted,mute]=useState(true)
 const [labels,setLabels]=useState<Label[]>([]),[draft,edit]=useState<Label|null>(media==="blank"?blank:null)
 const pro=useVibexMe().data?.person.premium
 const [editingLink,openLink]=useState(false)
 const [options,tune]=useState(false),[hours,duration]=useState(24),[link,setLink]=useState(''),[ad,promote]=useState(false)
 const wallet=useAdWallet(!!pro&&(options||ad))
 const [caption,describe]=useState(""),[strokes,ink]=useState<Stroke[]>([])
 const [drawing,draw]=useState(false),[color,paint]=useState("#ffffff"),[size,resize]=useState(14),[brush,pen]=useState(0)
 const [mentioning,setMentioning]=useState(false)
 const [mentions,setMentions]=useState<string[]>([])
 const [stickers,show]=useState(false),[collapsed,collapse]=useState(false),[bg,background]=useState(0)
 const [error,err]=useState(""),[busy,progress]=useState<number|null>(null)
 const publishing=useRef(false)
 const photo=useRef<HTMLImageElement>(null),canvas=useRef<HTMLCanvasElement>(null)
 const rects=useRef<Rect[]>([])
 const [base,transform]=useState({...origin,id:'base'})
 const [pieces,layers]=useState<Piece[]>([])
 const [offer,upsell]=useState(false),[adjust,adjusting]=useState(false)
 const [guide,guides]=useState({x:false,y:false,bin:false,over:false})
 const files=useRef<HTMLInputElement>(null),urls=useRef(new Set<string>())
 const fingers=useRef(new Map<number,Pt>())
 const gesture=useRef<{start:Pt;item?:Label|Piece|typeof base;line?:Stroke;moved?:boolean;span?:number;angle?:number}|null>(null)
 useEffect(()=>()=>{urls.current.forEach(u=>URL.revokeObjectURL(u))},[])
 function unmount(id:string){
  const item=pieces.find(p=>p.id===id)
  if(item){URL.revokeObjectURL(item.url);urls.current.delete(item.url);layers(prev=>prev.filter(l=>l.id!==id))}
  else setLabels(prev=>prev.filter(l=>l.id!==id))
 }
 async function add(f?:File){
  if(!f)return
  if(invalid(f)||pieces.length>=6){err(invalid(f)||"Можно добавить до 6 слоёв");return}
  const url=URL.createObjectURL(f);urls.current.add(url)
  const video=/video/.test(f.type)||/\.(webm|mp4|mov)$/i.test(f.name)
  try{
   let ratio=1,seconds=0
   if(video){
    const v=document.createElement('video');v.muted=true;v.preload='metadata'
    await new Promise<void>((resolve,reject)=>{v.onloadedmetadata=()=>resolve();v.onerror=reject;v.src=url})
    ratio=v.videoWidth/v.videoHeight;seconds=Number.isFinite(v.duration)?v.duration:0
   }else{const img=new Image();img.src=url;await img.decode();ratio=img.width/img.height}
   const w=Math.min(W*.54,H*.55*ratio)
   err('');layers(prev=>[...prev,{...origin,id:crypto.randomUUID(),file:f,video,url,w,h:w/ratio,seconds}].slice(0,6))
  }catch{err("Не удалось открыть слой");URL.revokeObjectURL(url);urls.current.delete(url)}
 }
 function fit(w:number,h:number){
  const k=Math.max(W/w,H/h)
  transform({...origin,id:"base",w:w*k,h:h*k});loaded(true)
 }
 const [dragging,drag]=useState(false)
 const backgrounds=[["#c771ff","#5432df"],["#ff8757","#db2280"],["#167bd4","#26d5b2"],["#25262d","#0b0b0d"]]
 useEffect(()=>{
  if(media==="blank")return
  const u=URL.createObjectURL(media);src(u)
  return ()=>URL.revokeObjectURL(u)
 },[media])
 useLayoutEffect(()=>{
  const c=canvas.current!,ctx=c.getContext("2d")!
  ctx.clearRect(0,0,W,H)
  strokes.forEach(s=>drawPath(ctx,s))
  rects.current=labels.filter(l=>l.id!==draft?.id).map(l=>drawLabel(ctx,l))
 },[labels,strokes,draft?.id])
 function point(e:PointerEvent){
  const r=e.currentTarget.getBoundingClientRect()
  return {x:(e.clientX-r.left)*W/r.width,y:(e.clientY-r.top)*H/r.height}
 }
 function points(){
  const [a,b]=[...fingers.current.values()]
  return b?{start:{x:(a.x+b.x)/2,y:(a.y+b.y)/2},span:Math.hypot(b.x-a.x,b.y-a.y),angle:Math.atan2(b.y-a.y,b.x-a.x)}:{start:a,span:0,angle:0}
 }
 function start(e:PointerEvent<HTMLCanvasElement>){
  if(busy!==null||draft||adjust||options||fingers.current.size>=2)return
  if(mentioning){setMentioning(false);return}
  if(stickers){show(false);return}
  const p=point(e)
  if(drawing&&fingers.current.size)return
  e.currentTarget.setPointerCapture(e.pointerId)
  fingers.current.set(e.pointerId,p)
  if(fingers.current.size===2){
   const g=gesture.current
   if(g){const id=g.item?.id;gesture.current={...points(),item:labels.find(x=>x.id===id)||pieces.find(x=>x.id===id)||base,moved:true}}
   return
  }
  const id=[...rects.current].reverse().find(r=>hit(r,p))?.id
  const item=labels.find(l=>l.id===id)||[...pieces].reverse().find(l=>hit(l,p))||base
  const line=drawing?{points:[p],size,color,brush}:undefined
  gesture.current={start:p,item,line}
  if(line)ink([...strokes,line])
 }
 function move(e:PointerEvent<HTMLCanvasElement>){
  const g=gesture.current
  if(!g||!fingers.current.has(e.pointerId))return
  fingers.current.set(e.pointerId,point(e))
  const {start:p,span,angle}=points(),dx=p.x-g.start.x,dy=p.y-g.start.y
  if(g.line){g.line.points.push(p);ink(prev=>[...prev]);return}
  const l=g.item
  if(!l||!g.moved&&Math.hypot(dx,dy)<10)return
  g.moved=true;drag(true)
  const scale=g.span?span/g.span:1
  const turn=g.span?(angle-g.angle!)*180/Math.PI:0
  const x=clamp(l.x+dx,0,W),y=clamp(l.y+dy,0,H)
  const sx=Math.abs(x-W/2)<21,sy=Math.abs(y-H/2)<21
  const bin=l.id!=='base'
  guides({x:sx,y:sy,bin,over:bin&&Math.abs(p.x-W/2)<125&&p.y>H*.82})
  const pos={x:sx?W/2:x,y:sy?H/2:y,angle:(l.angle+turn)%360}
  if('size' in l)setLabels(prev=>prev.map(v=>v.id===l.id?{...v,...pos,size:clamp(l.size*scale,22,500)}:v))
  else{
   const k=clamp(scale,60/Math.min(l.w,l.h),12000/Math.max(l.w,l.h))
   const change={...pos,w:l.w*k,h:l.h*k}
   if(l.id==='base')transform(prev=>({...prev,...change}))
   else layers(prev=>prev.map(v=>v.id===l.id?{...v,...change}:v))
  }
 }
 function end(e:PointerEvent<HTMLCanvasElement>){
  const g=gesture.current
  if(!fingers.current.delete(e.pointerId)||!g)return
  const id=g.item?.id
  if(fingers.current.size){
   gesture.current={...points(),moved:true,item:labels.find(l=>l.id===id)||pieces.find(l=>l.id===id)||base}
   return
  }
  gesture.current=null;drag(false)
  if(guide.over&&id&&id!=='base'&&e.type!=='pointercancel')unmount(id)
  guides({x:false,y:false,bin:false,over:false})
  if(!g.line&&!g.moved&&e.type!=='pointercancel'){
   if(g.item&&'size' in g.item)edit(g.item)
   else if(id==='base')edit(blank())
   else layers(prev=>[...prev.filter(v=>v.id!==id),...prev.filter(v=>v.id===id)])
  }
 }
 function update(fields:Partial<Label>){edit(d=>d?{...d,...fields}:d)}
 function finish(remove=false){
  if(!draft)return
  if(remove||draft.text.trim())setLabels(prev=>[...prev.filter(l=>l.id!==draft.id),...remove?[]:[draft]])
  edit(null)
 }
 async function composePhoto(includeLayers:boolean){
  const c=surface(),ctx=c.getContext("2d")!
  function render(img:HTMLImageElement,box:StoryTransform){
   ctx.save();ctx.translate(box.x,box.y);ctx.rotate(box.angle*Math.PI/180)
   ctx.filter=place(box)!.filter
   ctx.drawImage(img,-box.w/2,-box.h/2,box.w,box.h)
   ctx.restore()
  }
  ctx.fillStyle="#141414"
  if(media==="blank"){
   const gradient=ctx.createLinearGradient(0,0,0,H)
   backgrounds[bg].forEach((v,i)=>gradient.addColorStop(i,v))
   ctx.fillStyle=gradient
  }
  ctx.fillRect(0,0,W,H)
  if(media!=="blank"){
   const nativeFilter='filter' in ctx
   render(photo.current!,base)
   if(!nativeFilter&&(base.saturation!==100||base.brightness!==100||base.contrast!==100)){
    const pixels=ctx.getImageData(0,0,W,H),d=pixels.data
    const b=base.brightness/100,k=base.contrast/100,s=base.saturation/100
    for(let i=0;i<d.length;i+=4){
     const gray=d[i]*.213+d[i+1]*.715+d[i+2]*.072
     for(let j=i;j<i+3;j++)d[j]=((gray+(d[j]-gray)*s)*b-127.5)*k+127.5
    }
    ctx.putImageData(pixels,0,0)
   }
  }
  if(includeLayers){
   for(const item of pieces){
    const img=new Image();img.src=item.url;await img.decode()
    render(img,item)
   }
   ctx.drawImage(canvas.current!,0,0)
  }
  return encode(c)
 }
 const animated=video||pieces.some(p=>p.video)
 async function download(){
  try{
   const file=await composePhoto(true),href=URL.createObjectURL(file)
   const a=document.createElement('a');a.download=file.name;a.href=href;a.click()
   setTimeout(()=>URL.revokeObjectURL(href),5000)
  }catch{err("Не удалось сохранить фото")}
 }
 async function post(){
  if(!ready||busy!==null||publishing.current)return
  if(ad&&!wallet.ready){err(wallet.hint);return}
  if(media==="blank"&&!labels.length&&!strokes.length&&!pieces.length){edit(blank());return}
  const href=pro?(link.trim()||caption.match(/https?:\/\/[^\s]+/i)?.[0]||''):''
  if(href&&!validLink(href)){err("Укажите ссылку с http:// или https://");return}
  publishing.current=true;err("");progress(0)
  try{
   const file=video&&media!=="blank"?media:await composePhoto(!animated)
   const overlay=animated&&(labels.length||strokes.length)?await encode(canvas.current!,true):null
   await publishStory(file,overlay,caption,progress,[...mentions.map(h=>"@"+h),...labels.map(l=>l.text)].join(" "),{...(pro?{hours,ad,link:href}:{}),base:video?base:undefined,clipMs:Math.max(5000,...pieces.map(l=>l.seconds*1000))},
    animated?pieces.map(({id,url,video,seconds,...layer})=>layer):[])
   close()
  }catch{publishing.current=false;err("Не получилось опубликовать. Проверьте соединение и повторите.");progress(null)}
 }
 const failure=()=>err("Не удаётся открыть файл. Попробуйте другой формат.")
 return <>
  <div className="st-frame" style={{background:media==="blank"?"linear-gradient("+backgrounds[bg].join(",")+")":"#141414"}}>
   {url&&(video?<video style={place(base)} className="st-media st-media-layer" src={url} muted={muted} playsInline autoPlay loop onLoadedMetadata={e=>fit(e.currentTarget.videoWidth,e.currentTarget.videoHeight)} onError={failure}/>:<img style={place(base)} className="st-media st-media-layer" ref={photo} alt="" src={url} onLoad={e=>fit(e.currentTarget.naturalWidth,e.currentTarget.naturalHeight)} onError={failure}/>)}
   {pieces.map(p=>p.video?<video key={p.id} className="st-media-layer" src={p.url} muted playsInline autoPlay loop style={place(p)}/>:<img key={p.id} className="st-media-layer" alt="" src={p.url} style={place(p)}/>)}
   <input type="file" hidden accept="image/*,video/*" ref={files} onChange={e=>{add(e.target.files?.[0]);e.target.value=""}}/>
   <canvas className="st-media" ref={canvas} width={W} height={H} onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={end}/>
   {guide.x&&<i className="guide inset-y-0 left-1/2 w-px"/>}
   {guide.y&&<i className="guide inset-x-0 top-1/2 h-px"/>}
   <i className="st-bin" data-visible={guide.bin} data-over={guide.over}><Trash open={guide.over}/></i>
   {offer&&<PremiumOffer link close={()=>upsell(false)}/>}
   {adjust&&<div className="st-adjust">
    {([['brightness','Яркость'],['contrast','Контраст'],['saturation','Насыщенность']] as const).map(([k,title])=><label key={k}>{title}
    <input type="range" min="0" max="200" value={base[k]} onChange={e=>transform({...base,[k]:+e.target.value})}/></label>)}
    <label>Масштаб<input type="range" min={120} max={Math.max(4800,base.w)} value={base.w} onChange={e=>transform({...base,w:+e.target.value,h:base.h*+e.target.value/base.w})}/></label>
    <div className="flex justify-between"><button onClick={()=>transform({...origin,id:'base',w:Math.max(W,H*base.w/base.h),h:Math.max(H,W*base.h/base.w)})}>Сбросить</button><button onClick={()=>adjusting(false)}>Готово</button></div>
   </div>}
   {error&&<div className="st-error" role="alert" onClick={()=>err("")}>{error} ×</div>}
   {busy===null&&!draft&&!drawing&&!dragging&&<>
    <button className="st-close" aria-label="Назад" onClick={back}><RiCloseLine/></button>
    {!animated&&<button className="st-close" style={{top:60}} onClick={download} aria-label="Сохранить фото"><RiDownloadLine/></button>}
    <div className="st-tools" data-mini={collapsed}>
     <button aria-label="Текст" onClick={()=>edit(blank())}><span>Текст</span><b>Aa</b></button>
     <button onClick={()=>show(!stickers)}><span>Стикеры</span><RiEmotionHappyLine/></button>
     <button onClick={()=>{show(false);files.current?.click()}}><span>Фото или видео</span><RiImageLine/></button>
     <button onClick={()=>{show(false);pro?openLink(true):upsell(true)}}><span>{link?"Изменить ссылку":"Ссылка"}</span><RiLink/></button>
     {media!=="blank"&&<button onClick={()=>{show(false);adjusting(true)}}><span>Настроить</span><RiContrast2Line/></button>}
     {video&&<button onClick={()=>mute(!muted)}><span>Звук превью</span>{muted?<RiVolumeMuteLine/>:<RiVolumeUpLine/>}</button>}
     {media==="blank"&&<button onClick={()=>background((bg+1)%backgrounds.length)}><span>Фон</span><RiContrast2Line/></button>}
     <button aria-label="Упомянуть" onClick={()=>setMentioning(true)}><span>Упомянуть</span><b>@</b>{mentions.length>0&&<small>{mentions.length}</small>}</button>
     <button onClick={()=>{show(false);draw(true)}}><span>Рисовать</span><RiPencilLine/></button>
     <button aria-expanded={!collapsed} aria-label={collapsed?"Показать инструменты":"Свернуть инструменты"} onClick={()=>collapse(!collapsed)}><RiArrowUpSLine/></button>
    </div>
    {editingLink&&pro&&<StoryLink value={link} close={()=>openLink(false)} save={value=>{setLink(value);openLink(false)}}/>}
    {mentioning&&<StoryMentions initial={mentions} close={()=>setMentioning(false)} save={setMentions}/>}
    {stickers&&<StorySheet title="Стикеры" close={()=>show(false)}>
     <div className="st-shortcuts"><button onClick={()=>{show(false);edit({...blank(),text:"📍 ",bg:true})}}><RiMapPinLine/>Место</button>
     <button onClick={()=>{show(false);setLabels([...labels,{...blank(),text:new Date().toLocaleTimeString("ru-RU",{hour:"2-digit",minute:"2-digit"}),bg:true}])}}><RiTimeLine/>Время</button></div>
    <div className="st-emojis">{["❤️","🔥","✨","👏","🥹","😎","🥳","💜","🫶","😂","👀","💯","🍓","😇","🤩","🦋","⚡","🌙","🤍","🌸","🤗","😱","🚀","🎁","☀️","🍀","🐾","🌊","💫","🎉"].map(text=><button key={text} onClick={()=>{setLabels([...labels,{...blank(),size:168,text}]);show(false)}} aria-label={text}><Reaction emoji={text}/></button>)}</div></StorySheet>}
    {pro&&options&&<div className="story-options">
     <label>Время показа<select aria-label="Время показа" value={hours} onChange={e=>duration(+e.target.value)}>{Array.from({length:43},(_,i)=>i+6).map(h=><option key={h} value={h}>{h} ч</option>)}</select></label>
     <button className="st-edit-link" onClick={()=>{tune(false);openLink(true)}}><RiLink/>{link?"Изменить ссылку":"Добавить ссылку"}</button>
     <small className="block text-sm">{wallet.hint}</small>
     <label>Реклама<input type="checkbox" disabled={!ad&&!wallet.ready} checked={ad} onChange={e=>promote(e.target.checked)}/></label>
     <button onClick={()=>tune(false)}>Готово</button>
    </div>}
    <Mentions field="caption" value={caption} change={describe} bottom={65}/><input data-mention="caption" className="st-caption" placeholder="Добавьте подпись…" value={caption} maxLength={260} onChange={e=>describe(e.target.value)}/>
   </>}
   {drawing&&<>
    <div className="st-top">
     <button aria-label="Отменить штрих" disabled={!strokes.length} onClick={()=>ink(strokes.slice(0,-1))}><RiArrowGoBackLine/></button>
     <button disabled={!strokes.length} onClick={()=>ink([])}>Очистить всё</button>
     <button className="st-done" onClick={()=>draw(false)}>Готово</button>
    </div>
    <SizeSlider name="Размер кисти" min={3} max={96} value={size} change={resize}/>
    <div className="ink-tray">
     <div className="st-row">{["Перо","Маркер","Неон",<RiEraserLine/>].map((v,i)=><button key={i} aria-label={i===3?"Ластик":String(v)} aria-pressed={brush===i} onClick={()=>pen(i)}>{v}</button>)}</div>
     <Colors color={color} set={paint}/>
    </div>
   </>}
   {draft&&<TextPanel value={draft} update={update} finish={finish} cancel={()=>edit(null)}/>}
  </div>
  <div className="st-foot">
   {busy!==null?<div role="status">{busy===1?"Публикуем…":busy>0?"Загрузка "+Math.floor(100*busy)+"%":"Подготовка…"}</div>:
    !draft&&!drawing?<>{pro&&<button className="px-3" aria-label="Настройки истории" onClick={()=>tune(!options)}>{hours} ч{ad?" · Реклама":""} ▾</button>}<button className="story-send" disabled={!ready} onClick={post}><RiCheckLine/>Ваша история</button>
    <button className="story-arrow" aria-label="Опубликовать историю" disabled={!ready} onClick={post}><RiArrowRightLine/></button></>:null}
  </div>
 </>
}
function StorySheet({title,close,children}:{title:string;close:()=>void;children:React.ReactNode}){
 const ref=useRef<HTMLDialogElement>(null)
 useLayoutEffect(()=>{
  const sheet=ref.current!,viewport=window.visualViewport
  // The keyboard can resize the visual viewport without changing the layout viewport.
  function fit(){
   const frame=sheet.parentElement!.getBoundingClientRect()
   const bottom=Math.min(frame.bottom,(viewport?.height??innerHeight)+(viewport?.offsetTop??0))
   sheet.style.bottom=Math.max(0,innerHeight-bottom)+"px"
   sheet.style.maxHeight=Math.max(0,bottom-Math.max(frame.top,viewport?.offsetTop??0)-8)+"px"
   sheet.style.setProperty("--sheet-space",sheet.style.maxHeight)
  }
  fit()
  sheet.showModal()
  sheet.querySelector('input:not([type=search])')?.focus({preventScroll:true})
  viewport?.addEventListener('resize',fit)
  viewport?.addEventListener('scroll',fit)
  return ()=>{sheet.close();viewport?.removeEventListener('resize',fit);viewport?.removeEventListener('scroll',fit)}
 },[])
 return <dialog ref={ref} className="st-sheet" aria-label={title} onCancel={close} onKeyDown={e=>e.stopPropagation()}
   onClick={e=>{if(e.target===e.currentTarget)close()}}>
  <div>
   <header>{title}<button aria-label={title==='Ссылка'?'Закрыть форму ссылки':title==='Стикеры'?'Закрыть стикеры':'Закрыть упоминания'} onClick={close}><RiCloseLine/></button></header>
   {children}
  </div>
 </dialog>
}
function StoryMentions({initial,close,save}:{initial:string[];close:()=>void;save:(handles:string[])=>void}){
 const chats=useChats()
 const self=useVibexSelf()
 const [query,search]=useState("")
 const [selected,select]=useState(initial)
 const term=query.trim().replace(/^@/,"").toLowerCase()
 const people=(chats.data??[]).flatMap(c=>c.peer&&!c.peer.bot&&c.peer.id!==self?.id&&c.peer.handle&&!c.blocked&&c.lastMessage?[c.peer]:[])
 const matches=people.filter(p=>(p.name+" "+p.handle).toLowerCase().includes(term))
 return <StorySheet title="Упоминания" close={close}>
  <div className="st-mentions">
   <input type="search" aria-label="Поиск собеседников" placeholder="Поиск" value={query} onChange={e=>search(e.target.value)}/>
   <p>После публикации отмеченные люди получат уведомление. Имена на истории не появятся.</p>
   <div className="st-people">
    {matches.map(p=>{
     const checked=selected.includes(p.handle)
     return <button key={p.id} role="checkbox" aria-checked={checked} onClick={()=>select(prev=>checked?prev.filter(h=>h!==p.handle):[...prev,p.handle])}>
      <VibexAvatar userId={p.id} name={p.name} version={p.avatarVersion} size={42}/>
      <span className="min-w-0 flex-1 truncate text-left">{p.name}<small className="block truncate text-white/65">@{p.handle}</small></span>
      <i>{checked&&<RiCheckLine/>}</i>
     </button>
    })}
    {!matches.length&&<p>{chats.isLoading?"Загрузка…":chats.isError?"Не удалось загрузить чаты":term?"Никого не нашли":"Здесь появятся собеседники из личных чатов"}</p>}
   </div>
   <button type="submit" onClick={()=>{save(selected);close()}}>Готово{selected.length>0?" · "+selected.length:""}</button>
  </div>
 </StorySheet>
}
function validLink(value:string){
 try{return ['https:','http:'].includes(new URL(value).protocol)}catch{return false}
}
function StoryLink({value,save,close}:{value:string;save:(value:string)=>void;close:()=>void}){
 const [draft,change]=useState(value),[invalid,report]=useState(false)
 return <StorySheet title="Ссылка" close={close}>
  <form noValidate onSubmit={e=>{
    e.preventDefault()
    if(!validLink(draft.trim())){report(true);e.currentTarget.querySelector('input')?.focus();return}
    save(draft.trim())
  }}>
   <label htmlFor="story-url">Адрес страницы</label>
   <input id="story-url" type="url" inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false}
    maxLength={2000} placeholder="https://example.com" value={draft} aria-describedby="story-url-hint"
    aria-invalid={invalid} onChange={e=>{change(e.target.value);report(false)}}/>
   <p id="story-url-hint" role={invalid?"alert":undefined}>{invalid?"Проверьте адрес. Начните с https:// или http://":"Зрители смогут перейти по ссылке из истории."}</p>
   <button type="submit" disabled={!draft.trim()}>{value?"Сохранить":"Добавить ссылку"}</button>
   {value&&<button type="button" onClick={()=>save("")}>Удалить ссылку</button>}
  </form>
 </StorySheet>
}
function SizeSlider({name,min,max,value,change}:{name:string;min:number;max:number;value:number;change:(n:number)=>void}){
 const [active,set]=useState(false)
 function move(e:PointerEvent<HTMLDivElement>){
  const r=e.currentTarget.getBoundingClientRect()
  change(Math.round(min+(max-min)*clamp((r.bottom-15-e.clientY)/(r.height-30),0,1)))
 }
 return <div className="st-scale" role="slider" tabIndex={0} aria-label={name} aria-orientation="vertical"
  aria-valuemin={min} aria-valuemax={max} aria-valuenow={value} data-active={active}
  onKeyDown={e=>{
   const next=({Home:min,End:max,ArrowUp:value+1,ArrowDown:value-1,ArrowRight:value+1,ArrowLeft:value-1} as Record<string,number>)[e.key]
   if(next!=null){e.preventDefault();change(clamp(next,min,max))}
  }}
  onPointerDown={e=>{
   if(!e.isPrimary)return
   e.preventDefault();e.stopPropagation();e.currentTarget.setPointerCapture(e.pointerId);set(true);move(e)
  }}
  onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))move(e)}}
  onLostPointerCapture={()=>set(false)}>
  <div><svg width="22" height="100%" viewBox="0 0 22 200" preserveAspectRatio="none">
   <path d="M1 10Q1 0 11 0T21 10L12.5 198Q11 202 9.5 198Z" fill="white" opacity=".48"/>
  </svg><i style={{top:100*(max-value)/(max-min)+'%'}}/></div>
 </div>
}
function TextPanel({value:d,update,finish,cancel}:{value:Label;update:(f:Partial<Label>)=>void;finish:(remove?:boolean)=>void;cancel:()=>void}){
 const [tab,select]=useState("Шрифт")
 const maxSize=useRef(Math.max(240,d.size))
 const [,weight,fontFamily]=fonts[d.font]
 const el=useRef<HTMLTextAreaElement>(null)
 useLayoutEffect(()=>{
  const field=el.current!
  field.focus({preventScroll:true})
  field.setSelectionRange(field.value.length,field.value.length)
  const vv=window.visualViewport,box=field.parentElement!
  // Safari pans the visual viewport to follow the caret. Feeding offsetTop
  // back into the focused field's position makes it pan again.
  function fit(){
   const frame=box.parentElement!.getBoundingClientRect()
   box.style.bottom=Math.max(0,frame.bottom-(vv?.height??innerHeight))+"px"
  }
  fit()
  vv?.addEventListener("resize",fit)
  window.addEventListener("resize",fit)
  return ()=>{vv?.removeEventListener("resize",fit);window.removeEventListener("resize",fit)}
 },[])
 return <div className="st-write" onPointerDown={e=>{if((e.target as Element).closest("button"))e.preventDefault()}}>
  <div className="st-top">
   <button onClick={cancel} aria-label="Отмена"><RiCloseLine/></button>
   <button aria-label="Удалить надпись" onClick={()=>finish(true)}><Trash/></button>
   <button className="st-done" aria-label="Готово" onClick={()=>finish()}><RiCheckLine/></button>
  </div>
  <SizeSlider name="Размер шрифта" min={22} max={maxSize.current} value={d.size} change={size=>update({size})}/>
  <Mentions field="label" value={d.text} change={text=>update({text})} bottom={145}/><textarea data-mention="label" ref={el} aria-label="Текст истории" maxLength={260} rows={Math.min(4,d.text.split("\n").length+Math.floor(d.text.length*d.size/1750))} value={d.text} onChange={e=>update({text:e.target.value})}
   style={{fontFamily,transform:"rotate("+d.angle+"deg)",fontSize:d.size/10.8+"cqw",fontStyle:weight.includes("italic")?"italic":"normal",fontWeight:weight.includes("bold")?700:weight==="italic"?400:weight,textAlign:d.align as any,color:d.color,background:d.bg?(d.color==="#18181b"?"white":"#15151bca"):"transparent"}}/>
  <div className="st-text-settings">
   {tab==="Шрифт"?<div className="st-fonts">{fonts.map(([name,w,f],i)=><button key={name} style={{fontFamily:f,fontStyle:w.includes("italic")?"italic":"normal"}} aria-pressed={d.font===i} onClick={()=>update({font:i})}>{name}</button>)}</div>:
    tab==="Цвет"?<Colors color={d.color} set={color=>update({color})}/>:<input aria-label="Угол" type="range" min={-180} max={180} value={d.angle} onChange={e=>update({angle:+e.target.value})}/>}
   <div className="st-row">
    <button aria-label="Шрифт" aria-pressed={tab==="Шрифт"} onClick={()=>select("Шрифт")}>Аа</button>
    <button aria-label="Цвет" onClick={()=>select("Цвет")}><i/></button>
    <button aria-label="Повернуть" onClick={()=>select("Угол")}>{d.angle}°</button>
    <button aria-label="Выравнивание" onClick={()=>update({align:d.align==="center"?"left":d.align==="left"?"right":"center"})}><RiAlignCenter/></button>
    <button aria-label="Подложка" aria-pressed={d.bg} onClick={()=>update({bg:!d.bg})}><RiContrast2Line/></button>
   </div>
  </div>
 </div>
}
