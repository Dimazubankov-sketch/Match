import {readFileSync} from "node:fs"
import assert from 'node:assert/strict'
const root='http://127.0.0.1:'+(process.env.PORT||3000)+'/api/vibex'
async function guest(name){
 const res=await fetch(root+'/auth/demo',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name})})
 const p=await res.json()
 assert.ok(p.sessionId,JSON.stringify(p))
 const cookie=res.headers.get('set-cookie').split(';')[0]
 return {p,cookie,async run(path,body,sid=p.sessionId,expected=0){
 const r=await fetch(root+path,{method:body?'POST':'GET',headers:{cookie,'x-vibex-session':sid,...(body?{'Content-Type':'application/json'}:{})},body:JSON.stringify(body)})
 const t=await r.text()
 assert.ok(expected?r.status===expected:r.ok,path+' '+r.status+' '+t.slice(0,200))
 return t?JSON.parse(t):null
 }}
}
const a=await guest('Тест'),b=await guest('Друг')
await a.run('/me',undefined,b.p.sessionId,403)
await a.run('/me')
const post=await a.run('/posts',{text:'Match check'})
assert.ok(JSON.stringify(await b.run('/feed')).includes(post.id))
await b.run('/posts/'+post.id+'/like',{})
await b.run('/posts/'+post.id+'/comments',{text:'Привет'})
const img=readFileSync('public/icon.jpeg')
const upload=await fetch(root+'/files?purpose=post',{method:'POST',headers:{cookie:a.cookie,'x-vibex-session':a.p.sessionId,'content-type':'application/octet-stream','x-file-name':'match.jpeg'},body:img})
const file=await upload.json()
assert.ok(file.id,JSON.stringify(file))
await a.run('/posts',{text:'Фото',mediaIds:[file.id]})
const dl=await fetch(root+'/files/'+file.id,{headers:{cookie:b.cookie,'x-vibex-session':b.p.sessionId}})
assert.ok(img.equals(Buffer.from(await dl.arrayBuffer())))
console.log('Media OK')
const chat=await a.run('/chats/direct',{userId:b.p.profileId})
await a.run('/chats/'+chat.id+'/messages',{text:'Проверка'})
assert.ok(JSON.stringify(await b.run('/chats/'+chat.id+'/messages')).includes('Проверка'))
await a.run('/auth/sign-out',{sessionId:a.p.sessionId})
await a.run('/me',undefined,a.p.sessionId,403)
console.log('Match smoke OK')
