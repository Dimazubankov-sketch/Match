import {useEffect,useRef,useState} from 'react'
import {RiCheckLine,RiCloseLine,RiGalleryLine} from '@remixicon/react'

// Number of equal-width cells in each row.
const layouts=[[1,1],[2],[1,2],[2,1],[1,1,1],[3],[2,2],[2,2,2],[3,3],[3,3,3]]
function cells(layout:number[]){
 return layout.flatMap((count,row)=>Array.from({length:count},(_,col)=>({
  x:col/count,y:row/layout.length,w:1/count,h:1/layout.length
 })))
}
export function Collage({choose,close}:{choose:(file:File)=>void;close:()=>void}){
 const [pics,set]=useState<HTMLImageElement[]>([]),[template,select]=useState(6)
 const [error,warn]=useState(''),[busy,wait]=useState(false)
 const input=useRef<HTMLInputElement>(null),canvas=useRef<HTMLCanvasElement>(null)
 const drag=useRef<number|null>(null),[selected,highlight]=useState(-1)
 useEffect(()=>{
  const active=canvas.current?.parentElement?.querySelector<HTMLButtonElement>('[aria-pressed=true]')
  active?.scrollIntoView({inline:'center',block:'nearest'})
 },[template])
 const layout=layouts[template],boxes=cells(layout)
 const count=boxes.length
 useEffect(()=>{
  const c=canvas.current!,ctx=c.getContext('2d')!
  ctx.fillStyle='#232323';ctx.fillRect(0,0,1080,1920)
  boxes.forEach(({x,y,w,h},i)=>{
   const p=pics[i],left=1080*x,top=1920*y,width=1080*w,height=1920*h
   if(p){
    const k=Math.max(width/p.width,height/p.height),sw=width/k,sh=height/k
    ctx.drawImage(p,(p.width-sw)/2,(p.height-sh)/2,sw,sh,left,top,width,height)
   }else{
    ctx.fillStyle=i%2?'#292a32':'#343540';ctx.fillRect(left,top,width,height)
    ctx.fillStyle='#ffffff94';ctx.font='64px system-ui';ctx.textAlign='center'
    ctx.fillText('+',left+width/2,top+height/2)
   }
  })
 },[template,pics])
 async function pick(files:File[]){
  wait(true);warn('')
  const next=pics.length>=count?[]:[...pics]
  try{
   for(const f of files.slice(0,9-next.length)){
    const url=URL.createObjectURL(f)
    try{
     const img=new Image();img.src=url;await img.decode()
     const scale=Math.min(1,1920/Math.max(img.width,img.height))
     if(scale===1)next.push(img)
     else{
      const c=document.createElement('canvas')
      c.width=img.width*scale;c.height=img.height*scale
      c.getContext('2d')!.drawImage(img,0,0,c.width,c.height)
      const small=new Image();small.src=c.toDataURL('image/jpeg',.95);await small.decode()
      next.push(small)
     }
    }finally{URL.revokeObjectURL(url)}
   }
   if(next.length>count||(!pics.length&&next.length>=2&&next.length!==count)){
    const fit=layouts.findIndex(l=>cells(l).length>=next.length)
    if(fit>=0)select(fit)
   }
   set(next)
  }catch{warn('Не удалось открыть фото. Попробуйте JPG или PNG.')}
  finally{wait(false)}
 }
 function index(e:React.PointerEvent){
  const r=e.currentTarget.getBoundingClientRect(),a=(e.clientX-r.left)/r.width,b=(e.clientY-r.top)/r.height
  return boxes.findIndex(p=>a>=p.x&&a<p.x+p.w&&b>=p.y&&b<p.y+p.h)
 }
 return <div className="collage-sheet">
 <div className="collage-stage"><canvas width={1080} height={1920} className="st-media" ref={canvas}
 onPointerDown={e=>{drag.current=index(e);highlight(drag.current);e.currentTarget.setPointerCapture(e.pointerId)}}
 onPointerCancel={()=>highlight(-1)}
 onPointerUp={e=>{
  const i=drag.current,j=index(e);highlight(-1)
  if(i===null||j<0||busy)return
  if(!pics[i])return input.current?.click()
  if(i!==j&&pics[j]){const next=[...pics];next[i]=pics[j];next[j]=pics[i];set(next)}
 }}/>
 {boxes.map(({x,y,w,h},i)=><div key={i} className="pointer-events-none absolute" style={{left:x*100+'%',top:y*100+'%',width:w*100+'%',height:h*100+'%',border:selected===i?'3px solid white':'1px solid #ffffff30'}}/>)}
 </div>
 <header><button onClick={close} aria-label="Закрыть коллаж"><RiCloseLine size={28}/></button>
 <div className="collage-toolbar">
 {layouts.map((l,i)=><button key={i} aria-label={'Раскладка '+l.join(' + ')} aria-pressed={i===template} onClick={()=>select(i)}>
 <svg viewBox="0 0 21 28">{cells(l).map(({x,y,w,h},j)=><rect key={j} x={21*x+1} y={28*y+1} width={21*w-2} height={28*h-2} rx={1.5} fill="currentColor"/>)}</svg>
 </button>)}</div></header>
 <input type="file" multiple accept="image/*" ref={input} hidden onChange={e=>{if(e.target.files?.length)pick(Array.from(e.target.files));e.target.value=''}}/>
 <footer>
 <small>{error|| (busy?'Готовим фото…':pics.length<count?'Выберите ещё '+(count-pics.length)+' фото':'Перетащите фото, чтобы поменять местами')}</small>
 <div className="flex justify-center gap-2"><button disabled={busy} onClick={()=>input.current?.click()}><RiGalleryLine/>{pics.length>=count?'Выбрать заново':'Добавить фото'}</button>
 <button disabled={busy||pics.length<count} onClick={()=>canvas.current?.toBlob(b=>b?choose(new File([b],'collage.jpg',{type:b.type})):warn('Не удалось сохранить'),'image/jpeg',.95)}><RiCheckLine/>Далее</button></div></footer>
 </div>
}
