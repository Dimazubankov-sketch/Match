import {create} from 'zustand'
const system=matchMedia('(prefers-color-scheme: dark)')
const read=(key:string,initial:string)=>{try{return localStorage.getItem('match.'+key)||initial}catch{return initial}}
function paint(mode:string){
 document.documentElement.dataset.theme=(mode==='system'?system.matches:mode==='dark')?'dark':'light'
}
export const useLook=create<{mode:string,wall:string,change:(key:'mode'|'wall',value:string)=>void}>(set=>({
 mode:read('mode','light'),wall:read('wall','plain'),
 change(key,value){
  if(key==='mode')paint(value)
  set({[key]:value})
  try{localStorage.setItem('match.'+key,value)}catch{}
 }
}))
paint(useLook.getState().mode)
system.addEventListener('change',()=>paint(useLook.getState().mode))
