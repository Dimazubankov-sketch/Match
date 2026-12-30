// The normal swipe-to-reply and scroll gestures own all movement before the hold.
export function liftMessage(start: PointerEvent, bubble: HTMLElement, input: HTMLTextAreaElement,
                            text: string, edit: () => void, menu: () => void, cleanup: () => void) {
  const target = input.closest<HTMLElement>('[data-testid="composer-field"]')!
  const rect = bubble.getBoundingClientRect()
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches
  const ghost = document.createElement("div")
  ghost.setAttribute("aria-hidden","true")
  ghost.textContent = text
  ghost.className = "bg-primary text-white"
  Object.assign(ghost.style, {
    position:"fixed", pointerEvents:"none", zIndex:"100000", left:"0", top:"0",
    width:rect.width+"px", maxHeight:"100px", overflow:"hidden", whiteSpace:"pre-wrap",
    overflowWrap:"anywhere", borderRadius:"18px", padding:"8px 13px", lineHeight:"21px",
    boxShadow:"0 8px 24px #21133730", transformOrigin:"center", willChange:"transform",
  })
  document.body.append(ghost)
  const hint = document.createElement("div")
  hint.textContent = "↓ Перетащите для изменения"
  hint.className = "text-primary bg-surface"
  Object.assign(hint.style,{position:"fixed",zIndex:"99999",pointerEvents:"none",fontSize:"12px",
    padding:"4px 10px",borderRadius:"16px",transform:"translateX(-50%)"})
  document.body.append(hint)
  const oldOpacity = bubble.style.opacity
  bubble.style.opacity = "0.16"
  const oldShadow = target.style.boxShadow
  const height = ghost.offsetHeight
  const y0 = Math.min(rect.top+rect.height-height,Math.max(rect.top,start.clientY-height/2))
  let moved = false
  function position(x:number,y:number) {
    const box = target.getBoundingClientRect()
    const over = x>=box.left-14 && x<=box.right+14 && y>=box.top-12 && y<=box.bottom+12
    const dx=x-start.clientX, dy=y-start.clientY
    if(Math.hypot(dx,dy)>8) moved=true
    hint.style.left=(box.left+box.width/2)+"px"
    hint.style.top=(box.top-32)+"px"
    hint.style.visibility=moved && !over ? "visible":"hidden"
    target.style.boxShadow=over && moved ? "0 0 0 2px var(--primary),0 0 18px #8239ff33":oldShadow
    ghost.style.transform="translate3d("+(rect.left+dx)+"px,"+(y0+dy)+"px,0) scale("+(reduced?1:over && moved ? 0.9 : 1.05)+")"
    return moved && over
  }
  position(start.clientX,start.clientY)
  const abort = new AbortController()
  const opts = {capture:true,signal:abort.signal}
  function finish(e?: PointerEvent) {
    if (abort.signal.aborted) return
    abort.abort()
    cleanup()
    const drop = e && position(e.clientX,e.clientY) && input.isConnected && !input.readOnly
    hint.remove()
    target.style.boxShadow=oldShadow
    const to=drop ? input.getBoundingClientRect() : rect
    const end=drop ? 'translate3d('+(to.left-12)+'px,'+(to.top-7)+'px,0) scale(.93)' :
                      'translate3d('+rect.left+'px,'+y0+'px,0)'
    const clear=()=>{bubble.style.opacity=oldOpacity;ghost.remove()}
    if(reduced || !e || !moved) clear()
    else {
      const animation=ghost.animate([{transform:ghost.style.transform,opacity:1},
        {transform:end,opacity:drop?0:1}],{duration:190,easing:"cubic-bezier(.2,.8,.2,1)",fill:"forwards"})
      animation.onfinish=animation.oncancel=clear
    }
    if(drop){
      input.focus({preventScroll:true})
      edit()
    } else if(e && !moved) menu()
  }
  const cancel=()=>finish()
  window.addEventListener("pointermove",e=>{
    if(e.pointerId===start.pointerId) position(e.clientX,e.clientY)
  },opts)
  window.addEventListener("pointerup",e=>{if(e.pointerId===start.pointerId)finish(e)},opts)
  window.addEventListener("pointercancel",e=>{if(e.pointerId===start.pointerId)cancel()},opts)
  window.addEventListener("blur",cancel,opts)
  window.addEventListener("keydown",e=>{if(e.key==="Escape")cancel()},opts)
  return cancel
}
