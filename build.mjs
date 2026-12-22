import fs from 'node:fs'
import {build} from 'vite'
await build({build:{outDir:'web-build'}})
fs.mkdirSync('dist/server',{recursive:true})
fs.mkdirSync('dist/.openai',{recursive:true})
if(fs.existsSync('.openai/hosting.json'))fs.copyFileSync('.openai/hosting.json','dist/.openai/hosting.json')
let assets={}
for(const f of fs.readdirSync('web-build',{recursive:true}))if(fs.statSync('web-build/'+f).isFile())assets['/'+f]=fs.readFileSync('web-build/'+f).toString('base64')
fs.writeFileSync('dist/server/index.js','const assets='+JSON.stringify(assets)+';\n'+fs.readFileSync('worker.js','utf8'))
