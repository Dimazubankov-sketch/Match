import {defineConfig} from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
import {resolve} from 'node:path'
export default defineConfig({plugins:[react(),tailwind()],resolve:{alias:{'@':resolve('apps/web/src'),'@voidex/shared':resolve('packages/shared/src/index.ts')}}})
