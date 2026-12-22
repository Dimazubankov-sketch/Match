import worker from './dist/server/index.js'
const map=new Map()
const env={BUCKET:{async get(k){return map.get(k)},async put(k,v,opts){map.set(k,{json:()=>JSON.parse(v),body:v,...opts});return true}}}
global.fetch=(url,opts)=>worker.fetch(new Request(url,opts),env)
await env.BUCKET.put("demo.json",JSON.stringify({users:[{id:"legacy"}]}))
await fetch("https://match.test/api/vibex/auth/profiles")
if(map.get("demo.json").json().users.length)throw Error("legacy profiles survived")
const home=await fetch('https://match.test/')
if(!(await home.text()).includes('Match'))throw Error('missing home')
await import('./test.mjs')
