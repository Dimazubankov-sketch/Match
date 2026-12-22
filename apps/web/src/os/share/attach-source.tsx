import {Sheet} from '@/ui/overlays'
export function AttachSourceSheet({open,onClose,onDevice,extra=[]}:any){
 return <Sheet open={open} onClose={onClose} title="Прикрепить">{[{id:'device',label:'Выбрать на устройстве',run:onDevice},...extra].map(i=><button className="flex w-full items-center gap-3 p-4" key={i.id} onClick={()=>{onClose();i.run()}}>{i.icon}{i.label}</button>)}</Sheet>
}
