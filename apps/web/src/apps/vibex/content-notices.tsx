import {useAdWallet} from "./creator-studio"
import {useVibexMe} from './data'
import {useState} from "react"
import {RiSparklingFill,RiArrowRightUpBoxFill} from "@remixicon/react"
import {Sheet} from "@/ui/overlays"

export type Notices={paid?:boolean;ai?:boolean}
const labels={paid:"Реклама",ai:"Сделано с помощью ИИ"}
export function Badges({value}:{value:Notices}){
 if(!value.paid&&!value.ai)return null
 return <div className="my-2 min-w-0 [overflow-wrap:anywhere] grid gap-1 text-left text-[13px] text-text-secondary">
  {value.ai&&<span className="flex items-center gap-1"><RiSparklingFill size={15}/>{labels.ai}</span>}
  {value.paid&&<span className="flex items-center gap-1"><RiArrowRightUpBoxFill size={15}/>{labels.paid}</span>}
 </div>
}
export function ContentNotices({initial,save,close}:{initial:Notices;save:(v:Notices)=>void;close:()=>void}){
 const pro=useVibexMe().data?.person.premium
 const wallet=useAdWallet(!!pro)
 const [state,set]=useState(initial)
 return <Sheet top open title="Уведомления о контенте" width={460} onClose={close}>
  <div className="mx-picker">
   {(["paid","ai"] as const).filter(k=>k!=="paid"||pro).map(k=><button key={k} disabled={k==="paid"&&!state.paid&&!wallet.ready} role="switch" aria-checked={!!state[k]} aria-label={labels[k]} className="flex w-full items-start gap-4 py-4 text-left" onClick={()=>set({...state,[k]:!state[k]})}>
    <span className="flex-1"><strong className="font-medium">{labels[k]}</strong>
     <span className="mt-2 block text-sm leading-snug text-text-secondary">{k==="paid"?wallet.hint:"Дайте другим знать, что этот пост содержит контент, созданный с помощью ИИ."}</span>
    </span>
    <span className={"w-14 shrink-0 rounded-full p-1 transition-colors "+(state[k]?"bg-[#4ebb85]":"bg-neutral-400/50")}><span className={"block h-5 w-7 rounded-full bg-white shadow-sm transition-transform "+(state[k]?"translate-x-5":"")}/></span>
   </button>)}
   <button className="mx-confirm" onClick={()=>save(state)}>Готово</button>
  </div>
 </Sheet>
}
