import {readFileSync} from "node:fs"
import assert from 'node:assert/strict'
const root='http://127.0.0.1:'+(process.env.PORT||3000)+'/api/vibex'
async function guest(name){
 const res=await fetch(root+'/auth/demo',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,handle:"@"+name+"_"+crypto.randomUUID().slice(0,5)})})
 const p=await res.json()
 assert.ok(p.sessionId,JSON.stringify(p))
 const cookie=res.headers.get('set-cookie').split(';')[0]
 return {p,cookie,async run(path,body,sid=p.sessionId,expected=0,verb){
 const r=await fetch(root+path,{method:verb?verb:body?'POST':'GET',headers:{cookie,'x-vibex-session':sid,...(body?{'Content-Type':'application/json'}:{})},body:JSON.stringify(body)})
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
assert.equal((await a.run('/auth/available?handle='+a.p.handle.toUpperCase())).available,false)
await a.run('/auth/demo',{name:'Друг',handle:a.p.handle.toUpperCase()},a.p.sessionId,409)
await a.run('/profile',{handle:b.p.handle},a.p.sessionId,409,'PATCH')
const renamed=await a.run('/profile',{handle:'@A_9+'},a.p.sessionId,0,'PATCH')
assert.equal(renamed.person.address,'@A_9+')
await a.run('/profile',{handle:'Other'},a.p.sessionId,429,'PATCH')
const path='/chats/'+chat.id
assert.ok(!('sharedPost' in (await b.run(path+'/messages')).items[0]))
await a.run(path+'/appearance',{theme:{id:'orbit'},privacy:true,ttl:10})
const offer=(await b.run(path+'/messages')).items[0]
assert.equal(offer.offer.id,'orbit')
assert.equal((await b.run(path+'/appearance',{accept:offer.id})).theme.id,'orbit')
assert.equal((await a.run(path+'/messages')).items[0].acceptedOffer,true)
const temp=await a.run(path+'/messages',{text:'temporary',fileIds:[file.id]})
assert.equal(temp.files.length,1)
assert.ok(temp.expiresAt>Date.now())
const time=Date.now
Date.now=()=>time()+11000
assert.ok(!(await b.run(path+'/messages')).items.some(m=>m.id===temp.id))
Date.now=time
console.log('Handles, chat, wallpaper, expiry OK')
await a.run('/auth/sign-out',{sessionId:a.p.sessionId})
await a.run('/me',undefined,a.p.sessionId,403)
console.log('Match smoke OK')
