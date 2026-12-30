import {useEffect,useRef} from 'react'

// Extrude a rounded square. Each edge strip joins corresponding points on
// the front and back faces, including the four quarter-circle bevels.
const contour=Array.from({length:4},(_,i)=>Array.from({length:13},(_,j)=>{
 const angle=(i+j/12)*Math.PI/2
 return [(i===0||i===3?72:28)+28*Math.cos(angle),(i<2?72:28)+28*Math.sin(angle)]
})).flat()
const edge=contour.map(([x,y],i)=>{
 const [u,v]=contour[(i+1)%contour.length],a=Math.atan2(v-y,u-x)
 return <i key={i} style={{left:x+'%',top:y+'%',width:Math.hypot(v-y,u-x)+.32+'%',transform:'rotateZ('+a+'rad) rotateX(90deg)',backgroundPosition:'0 '+(50+40*Math.cos(a))+'%'}}/>
})

function Face({back=false}){
 const id=back?'reverse':'obverse'
 return <div className={'coin-face '+id}>
  <svg viewBox="0 0 100 100" aria-hidden="true">
   <defs>
    <linearGradient id={id+'-gloss'} x1="0" y1="0" x2=".7" y2="1">
     <stop stopColor="#fff"/><stop offset=".34" stopColor="var(--ring1)"/><stop offset=".49" stopColor="var(--ring2)"/>
     <stop offset=".56" stopColor="var(--ring3)"/><stop offset=".74" stopColor="var(--ring1)"/><stop offset="1" stopColor="var(--ring2)"/>
    </linearGradient>
   </defs>
   <g fill="none" stroke={'url(#'+id+'-gloss)'} strokeWidth="5.7" strokeLinecap="round">
    <path d="M40 43C23 33 14 44 20 57C26 70 44 85 57 76C73 66 89 39 80 25C73 15 61 24 52 36C42 49 32 70 49 77"/>
    <path d="M51 48Q66 59 63 70"/>
   </g>
  </svg>
  <span><svg viewBox="0 0 32 26" fill="white"><path d="M1 6l9 5 6-10 6 10 9-5-5 18H6Z"/></svg></span>
 </div>
}
export function PremiumCoin(){
 const model=useRef<HTMLDivElement>(null)
 const motion=useRef({angle:-19,tilt:4,x:0,y:0,t:0,velocity:0,drag:false,delay:0})
 useEffect(()=>{
  const node=model.current!, m=motion.current
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  let frame=0,last=performance.now(),phase=.45
  const animate=(t:number)=>{
   const dt=Math.min(125,t-last)
   last=t
   if(!m.drag){
    if(!reduced.matches){
     if(t>m.delay){
      phase+=dt*.001
      const wave=Math.pow((1-Math.cos(phase*1.22))/2,12)
      m.angle+=dt*(.009+.375*wave)
      // Ease back toward a readable face after a drag.
      if(wave<.002)m.angle-=Math.sin((m.angle+13)*Math.PI/90)*dt*.022
     }
     m.angle+=m.velocity*dt
     m.velocity*=Math.exp(-dt/260)
     m.tilt+=(5*Math.sin(phase)-m.tilt)*.055
    }
   }
   node.style.transform='rotateZ(9deg) rotateX('+m.tilt+'deg) rotateY('+m.angle+'deg)'

   frame=requestAnimationFrame(animate)
  }
  frame=requestAnimationFrame(animate)
  return ()=>cancelAnimationFrame(frame)
 },[])
 const m=motion.current
 return <div className="coin-scene">
  <div role="img" aria-label="Match Premium. Расширенные возможности, больше свободы" className="coin-heading"/>
  <div className="coin-stage" tabIndex={0} role="button" aria-label="Вращать монету Match Premium"
   onKeyDown={e=>{if(['ArrowRight','ArrowLeft','Enter',' '].includes(e.key)){e.preventDefault();m.angle+=e.key==='ArrowLeft'?-30:30}}}
   onPointerDown={e=>{
    e.currentTarget.setPointerCapture(e.pointerId)
    Object.assign(m,{x:e.clientX,y:e.clientY,t:e.timeStamp,velocity:0,drag:true})
   }}
   onPointerMove={e=>{
    if(!m.drag||!e.currentTarget.hasPointerCapture(e.pointerId))return
    const dx=(e.clientX-m.x)*300/e.currentTarget.clientWidth
    m.angle+=dx;m.tilt=Math.min(32,Math.max(-32,m.tilt-(e.clientY-m.y)*.35))
    m.velocity=Math.max(-1.1,Math.min(1.1,dx/Math.max(8,e.timeStamp-m.t)))
    m.x=e.clientX;m.y=e.clientY;m.t=e.timeStamp
   }}
   onLostPointerCapture={e=>{m.drag=false;m.delay=performance.now()+1200;if(e.timeStamp-m.t>100)m.velocity=0}}>
   <div className="coin-model" ref={model}>{edge}<Face/><Face back/></div>
  </div>
 </div>
}
