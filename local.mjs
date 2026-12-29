// Local, single-process Match demo. The hosted build supplies BUCKET directly.
import {Readable} from 'node:stream'
import {createServer} from 'node:http'
import fs from 'node:fs'
import {createHash} from 'node:crypto'
import worker from './dist/server/index.js'
const dir=(process.env.MATCH_DATA||'.match-local')+'/'
fs.mkdirSync(dir+'files',{recursive:true})
const etag=v=>createHash('sha256').update(v).digest('hex')
const BUCKET={
 async delete(key){
  fs.rmSync(dir+key,{force:true})
  fs.rmSync(dir+key+'.meta',{force:true})
 },
 async get(key){
  if(!fs.existsSync(dir+key))return null
  const body=fs.readFileSync(dir+key)
  return {body,etag:etag(body),json:()=>JSON.parse(body),httpMetadata:key==='demo.json'?{}:JSON.parse(fs.readFileSync(dir+key+'.meta'))}
 },
 async put(key,value,options){
  if(value instanceof ReadableStream)value=await new Response(value).arrayBuffer()
  const cond=options?.onlyIf
  if(cond&&fs.existsSync(dir+key)&&cond.etagMatches!==etag(fs.readFileSync(dir+key)))return null
  if(options?.httpMetadata)fs.writeFileSync(dir+key+'.meta',JSON.stringify(options.httpMetadata))
  fs.writeFileSync(dir+key+'.tmp',typeof value==='string'?value:Buffer.from(value))
  fs.renameSync(dir+key+'.tmp',dir+key)
  return true
 }
}
createServer(async(req,res)=>{
 try{
  const opts={method:req.method,headers:req.headers}
  if(!['GET','HEAD'].includes(req.method))Object.assign(opts,{body:req,duplex:'half'})
  const r=await worker.fetch(new Request('http://localhost'+req.url,opts),{BUCKET})
  const headers=Object.fromEntries(r.headers)
  if(headers['set-cookie']&&!req.headers['x-forwarded-proto'])headers['set-cookie']=headers['set-cookie'].replace('; Secure','')
  res.writeHead(r.status,headers)
  if(r.body)Readable.fromWeb(r.body).on('error',()=>res.destroy()).pipe(res)
  else res.end()
 }catch{res.writeHead(500);res.end()}
}).listen(Number(process.env.PORT||3000),process.env.HOST||'127.0.0.1')
