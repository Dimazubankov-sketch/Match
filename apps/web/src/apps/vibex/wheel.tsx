import {useLayoutEffect,useRef} from "react"
import "./pickers.css"

type Props={label:string;value:number;count:number;change:(n:number)=>void;format?:(n:number)=>string;unit?:string;loop?:boolean}
export function Wheel({label,value,count,change,format=String,unit="",loop=false}:Props){
 const ref=useRef<HTMLDivElement>(null),busy=useRef(false),timer=useRef(0)
 const middle=loop?count*2:0
 const row=()=>ref.current!.clientHeight/7
 useLayoutEffect(()=>{
  const el=ref.current!
  const align=()=>{if(!busy.current)el.scrollTop=(middle+value)*row()}
  align()
  const observer=new ResizeObserver(align)
  observer.observe(el)
  return ()=>observer.disconnect()
 },[value,middle,count])
 useLayoutEffect(()=>()=>clearTimeout(timer.current),[])
 return <div ref={ref} className="mx-wheel" role="spinbutton" tabIndex={0} aria-label={label} aria-valuemin={0} aria-valuemax={count-1} aria-valuenow={value} aria-valuetext={format(value)+unit}
  onPointerDown={e=>e.stopPropagation()}
  onKeyDown={e=>{
   const delta=e.key==="ArrowUp"?-1:e.key==="ArrowDown"?1:0
   if(!delta)return
   e.preventDefault()
   change(loop?(value+delta+count)%count:Math.min(count-1,Math.max(0,value+delta)))
  }}
  onScroll={e=>{
   const el=e.currentTarget,step=row()
   if(!step)return
   const idx=Math.max(0,Math.min((loop?5:1)*count-1,Math.round(el.scrollTop/step)))
   busy.current=true
   if(idx%count!==value)change(idx%count)
   clearTimeout(timer.current)
   timer.current=window.setTimeout(()=>{
    busy.current=false
    if(loop&&(idx<count||idx>=4*count))el.scrollTop=(middle+idx%count)*step
   },160)
  }}>
  {Array.from({length:count*(loop?5:1)},(_,i)=><div key={i} aria-hidden="true" data-current={i%count===value||undefined} onClick={()=>ref.current?.scrollTo({top:i*row(),behavior:"smooth"})}>{format(i%count)}{i%count===value?unit:""}</div>)}
 </div>
}
