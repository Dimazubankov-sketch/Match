import './styles/index.css'
import {createRoot} from 'react-dom/client'
import {QueryClientProvider} from '@tanstack/react-query'
import {queryClient} from './lib/query'
import {VibexApp} from './apps/vibex/vibex-app'
import {useVibexLive} from './apps/vibex/live'
import {ToastViewport} from './ui/overlays'
function Match(){
 useVibexLive()
 return <main className="flex h-dvh w-full min-w-0 overflow-hidden bg-surface"><VibexApp/><ToastViewport/></main>
}
createRoot(document.getElementById('root')!).render(<QueryClientProvider client={queryClient}><Match/></QueryClientProvider>)
