import {useRef, useState, type PointerEvent} from "react"

type Point={x:number,y:number}
const origin={x:0,y:0,k:1}
const clamp=(v:number,max:number)=>Math.min(max,Math.max(-max,v))
const center=(a:Point,b=a)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2})
const distance=(a:Point,b=a)=>Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))

export function PhotoZoom({src,go,close}:{src:string;close:()=>void;go:(d:number)=>void}){
 const pointers=useRef(new Map<number,Point>()).current
 const [pos,render]=useState(origin),current=useRef(origin)
 const start=useRef({center:origin as Point,d:1,pos:origin,multi:false})
 const [smooth,animate]=useState(false)
 const swipe=useRef({time:0,y:0})
 function drag(img:HTMLImageElement,y:number){
  swipe.current.y=y
  const viewer=img.closest<HTMLElement>('[data-testid="vibex-lightbox"],[data-photo-view]')
  if(viewer){
   viewer.style.transition=y?"none":"filter 200ms ease"
   viewer.style.filter=y?"opacity("+Math.max(.18,1-Math.abs(y)/innerHeight*1.5)+")":""
  }
  render({...origin,y})
 }
 const tap=useRef({x:0,y:0,time:0})
 const point=(e:PointerEvent<HTMLImageElement>)=>{
  const r=e.currentTarget.parentElement!.getBoundingClientRect()
  return {x:e.clientX-r.left-r.width/2,y:e.clientY-r.top-r.height/2}
 }
 function begin(multi:boolean){
  const [a,b]=[...pointers.values()]
  if(a)start.current={center:center(a,b),d:distance(a,b),pos:current.current,multi}
 }
 function move(img:HTMLImageElement,from:Point,to:Point,base:typeof origin,scale:number){
  const k=scale>5?5+.65*(1-Math.exp(-(scale-5)/2)):Math.max(1,scale),ratio=k/base.k
  const w=img.clientWidth,h=img.clientHeight,fit=Math.min(w/img.naturalWidth,h/img.naturalHeight)
  const x=clamp(to.x-(from.x-base.x)*ratio,Math.max(0,(img.naturalWidth*fit*k-w)/2))
  const y=clamp(to.y-(from.y-base.y)*ratio,Math.max(0,(img.naturalHeight*fit*k-h)/2))
  render(current.current=k===1?origin:{x,y,k})
 }
 function end(e:PointerEvent<HTMLImageElement>){
  if(!pointers.delete(e.pointerId))return
  if(current.current.k>5){
   animate(true)
   const anchor=start.current.center
   move(e.currentTarget,anchor,anchor,current.current,5)
  }
  if(pointers.size)return begin(true)
  const s=start.current,p=point(e)
  if(swipe.current.y){
   const y=swipe.current.y
   tap.current.time=0
   const speed=Math.abs(y)/Math.max(1,performance.now()-swipe.current.time)
   if(e.type!=="pointercancel"&&!s.multi&&(Math.abs(y)>Math.min(115,innerHeight*.14)||Math.abs(y)>30&&speed>.5)){
    animate(true);render({...origin,y:Math.sign(y)*innerHeight});close();return
   }
   animate(true);drag(e.currentTarget,0);return
  }
  if(s.multi||e.type==="pointercancel"){tap.current.time=0;return}
  const dx=p.x-s.center.x,dy=p.y-s.center.y
  if(s.pos.k===1&&Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy)*1.3)return go(dx<0?1:-1)
  if(distance(p,s.center)>10)return
  const time=Date.now()
  if(time-tap.current.time<330&&distance(tap.current,p)<32){
   animate(true)
   move(e.currentTarget,p,p,current.current,current.current.k>1?1:2.5)
   tap.current.time=0
  }else tap.current={...p,time}
 }
 return <img src={src} alt="" draggable={false} className="size-full object-contain" style={{transition:smooth&&!matchMedia("(prefers-reduced-motion: reduce)").matches?"transform 340ms cubic-bezier(.2,.78,.25,1)":"none",touchAction:"none",transform:"translate3d("+pos.x+"px,"+pos.y+"px,0) scale("+pos.k+")",cursor:pos.k>1?"grab":"zoom-in",userSelect:"none",position:"relative",zIndex:1}}
  onPointerDown={e=>{swipe.current.time=performance.now();if(swipe.current.y)drag(e.currentTarget,0);animate(false);e.currentTarget.setPointerCapture(e.pointerId);pointers.set(e.pointerId,point(e));begin(pointers.size>1)}}
  onPointerMove={e=>{
   if(!pointers.has(e.pointerId))return
   animate(false);pointers.set(e.pointerId,point(e))
   const [a,b]=[...pointers.values()],s=start.current
   if(a&&!b&&!s.multi&&s.pos.k===1){
    const dy=a.y-s.center.y
    if(swipe.current.y||Math.abs(dy)>Math.max(9,Math.abs(a.x-s.center.x)*1.2))return drag(e.currentTarget,dy)
   }
   if(a)move(e.currentTarget,s.center,center(a,b),s.pos,s.pos.k*distance(a,b)/s.d)
  }} onPointerUp={end} onPointerCancel={end}/>
}
