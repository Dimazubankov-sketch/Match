import worker from './dist/server/index.js'
const map=new Map()
const env={BUCKET:{async delete(k){map.delete(k)},async get(k){return map.get(k)},async put(k,v,opts){if(v instanceof ReadableStream)v=await new Response(v).arrayBuffer();map.set(k,{json:()=>JSON.parse(v),body:v,...opts});return true}}}
global.fetch=(url,opts)=>worker.fetch(new Request(url,opts),env)
await env.BUCKET.put("demo.json",JSON.stringify({users:[{id:"legacy"}]}))
await fetch("https://match.test/api/vibex/auth/profiles")
if(map.get("demo.json").json().users.length)throw Error("legacy profiles survived")
const home=await fetch('https://match.test/')
if(!(await home.text()).includes('Match'))throw Error('missing home')
await import('./test.mjs')

// Isolate the poll and scheduling checks from the other scenarios.
{
 const {default:assert}=await import("node:assert/strict")
 const register=async name=>{
  const call=(path,body,headers={},method=body?"POST":"GET")=>fetch("https://match.test/api/vibex/"+path,{method,headers:{...(body?{"content-type":"application/json"}:{}),...headers},body:JSON.stringify(body)})
  const r=await call("auth/register",{name,handle:name,phone:"+79"+Math.random().toFixed(9).slice(2),password:crypto.randomUUID(),birthday:"2000-01-01"})
  const p=await r.json()
  assert.ok(p.sessionId)
  return {id:p.profileId,async run(path,body,status=200,method){
   const result=await call(path,body,{cookie:r.headers.get("set-cookie").split(";")[0],"x-vibex-session":p.sessionId},method)
   assert.equal(result.status,status,path)
   return result.json()
  }}
 }
 const a=await register("PollOwner"),b=await register("PollMember"),c=await register("PollFriend")
 const poll={minutes:10080,options:[{label:"Да"},{label:"Нет"}]}
 const text="Продолжим?"
 assert.equal((await a.run("profile",{bio:"1\n2\n3\n4\n5\n6"},200,"PATCH")).bio,"1\n2\n3\n4\n5")
 const group=await a.run("groups",{title:"Опросы",memberIds:[b.id]})
 const g="chats/"+group.id
 await b.run(g+"/manage",{action:"addMany",ids:[c.id]},403)
 assert.equal((await a.run(g+"/manage",{action:"addMany",ids:[c.id,c.id]})).group.members.length,3)
 const d=await a.run("chats/direct",{userId:b.id})
 await a.run("chats/"+d.id+"/messages",{text,poll},403)
 await a.run("chats/"+d.id+"/messages",{text:"Контакт"})
 await a.run("chats/"+d.id+"/clear",{scope:"all"})
 assert.ok((await a.run("contacts")).some(x=>x.id===b.id))
 assert.ok((await b.run("contacts")).some(x=>x.id===a.id))
 assert.equal((await a.run("profile",{bio:"я".repeat(220)},200,"PATCH")).bio.length,180)
 const source=await b.run("chats/"+d.id+"/messages",{text:"Переслать"})
 const forward={messageIds:[source.id],conversationIds:[group.id]}
 await c.run("messages/forward",forward,404)
 assert.equal((await a.run("messages/forward",forward)).sent,1)
 const copy=(await c.run(g+"/messages")).items[0]
 assert.equal(copy.forwardedFrom.id,b.id)
 assert.equal(copy.text,source.text)
 const quiz=await a.run(g+"/messages",{text,poll:{...poll,limited:false,changeable:false,quiz:true,multiple:true,options:poll.options.map(o=>({...o,correct:true}))}})
 assert.equal(quiz.poll.endsAt,0)
 assert.equal(quiz.poll.options[0].correct,undefined)
 const qpath=g+"/vote/"+quiz.id
 await b.run(qpath,{choice:[0,0]},400)
 const scored=await b.run(qpath,{choice:[0,1]})
 assert.equal(scored.total,1)
 assert.equal(scored.options[1].correct,true)
 await b.run(qpath,{choice:null},403)
 for(const rule of [{followers:true},{countries:["FR"]}]){
  const locked=await a.run(g+"/messages",{text,poll:{...poll,...rule}})
  await b.run(g+"/vote/"+locked.id,{choice:0},403)
 }
 const draft={id:crypto.randomUUID(),revision:0,title:"Статья",blocks:[{id:"main",kind:"html",text:"Первая глава"}]}
 await a.run("articles",{...draft,blocks:[{id:"bad",kind:"table",text:"",cells:[["x"],[]]}]},400)
 await a.run("articles",{...draft,blocks:[{id:"too-many",kind:"media",text:"",files:Array(5).fill({})}]},400)
 draft.blocks.push({id:"grid",kind:"table",text:"",cells:[["A","B"],["1","2"]]},{id:"example",kind:"code",language:"python",text:"  print(42)\n"})
 const saved=await a.run("articles",draft)
 assert.deepEqual(saved.blocks,draft.blocks)
 const attach={articleId:saved.id,articleRevision:saved.revision,text:"Читайте"}
 assert.equal((await b.run("articles")).drafts.length,0)
 await b.run("posts",attach,404)
 await a.run("articles",draft,409)
 assert.equal((await a.run("posts",attach)).article.title,draft.title)
 assert.equal((await a.run("articles")).drafts.length,0)
 const published=(await a.run("articles")).published
 assert.equal(published.length,1)
 assert.deepEqual(published[0].article.blocks,draft.blocks)
 const msg=await a.run(g+"/messages",{text,poll})
 const vote=g+"/vote/"+msg.id
 assert.deepEqual((await b.run(vote,{choice:0})).counts,[1,0])
 await b.run(vote,{choice:1},400)
 assert.deepEqual((await b.run(vote,{choice:null})).counts,[0,0])
 await b.run(vote,{choice:1})
 const result=(await c.run(g+"/messages")).items[0].poll
 assert.equal(result.choice,null)
 assert.deepEqual(result.counts,[0,1])
 await a.run("posts",{text,poll:{...poll,minutes:10081}},400)
 await a.run("posts",{text,publishAt:Date.now()-1},400)
 const publishAt=Date.now()+60000
 await a.run('posts',{text,paid:true},403)
 await a.run('premium',{plan:'year'})
 await a.run('studio/deposit',{amount:1000})
 const post=await a.run("posts",{text,paid:true,ai:true,poll:{...poll,minutes:1},publishAt})
 const path="posts/"+post.id
 await b.run(path,undefined,404)
 const clock=Date.now
 try{
  Date.now=()=>publishAt+1
  assert.ok((await b.run(path)).paid&&(await b.run(path)).ai)
  assert.equal((await b.run(path)).poll.endsAt,publishAt+60000)
  assert.equal((await b.run(path+"/vote",{choice:1})).choice,1)
  Date.now=()=>publishAt+60001
  await b.run(path+"/vote",{choice:null},409)
  assert.equal((await a.run("feed")).items.filter(p=>p.id===post.id).length,0)
 }finally{Date.now=clock}
 console.log("Bio, group invitations, anonymous polls, cancellation, scheduling and expiry OK")
 const shop=await register('MapShop'), viewer=await register('MapViewer'), outsider=await register('Outside')
 const card='maps/account'
 const point={lat:54.2063765,lon:37.6194761}
 const business={location:{...point,address:'Тула'},hours:null,zone:null}
 await shop.run('premium',{plan:'month'})
 await shop.run('profile',{business},200,'PATCH')
 assert.equal((await shop.run(card)).account.id,shop.id)
 const visible=async()=> (await viewer.run(card)).places.find(x=>x.id===shop.id)
 assert.deepEqual((await visible()).business,business)
 assert.equal((await viewer.run(card+'?handle=MapShop')).person.id,shop.id)
 assert.equal((await viewer.run(card+'?handle=Outside')).person.id,outsider.id)
 assert.ok(!('phone' in (await visible())))
 await shop.run('settings',{privacy:{blocked:[viewer.id]}},200,'PATCH')
 assert.equal(await visible(),undefined)
 assert.equal((await viewer.run(card+'?handle=MapShop')).person,null)
 await shop.run('settings',{privacy:{blocked:[]}},200,'PATCH')
 const room='chats/'+(await shop.run('chats/direct',{userId:viewer.id})).id
 const pin={...point,mode:'pin',label:'Остановка'}
 await shop.run(room+'/messages',{location:{...pin,lat:100}},400)
 await shop.run(room+'/messages',{location:{...pin,lon:null}},400)
 await shop.run(room+'/messages',{location:pin})
 assert.equal((await viewer.run(room+'/messages')).items[0].location.label,pin.label)
 const live=await shop.run(room+'/messages',{location:{...pin,mode:'live'}})
 const update=room+'/location/'+live.id
 await viewer.run(update,{stop:true},404)
 await outsider.run(update,point,404)
 await shop.run(update,{...point,lat:54.21})
 assert.equal((await viewer.run(room+'/messages')).items[0].location.lat,54.21)
 await viewer.run('messages/forward',{messageIds:[live.id],conversationIds:[group.id]},403)
 await shop.run(update,{stop:true})
 assert.equal((await viewer.run(room+'/messages')).items.length,1)
 const transient=await shop.run(room+'/messages',{location:{...pin,mode:'live'}})
 try{
  Date.now=()=>transient.expiresAt+1
  assert.equal((await viewer.run(room+'/messages')).items.length,1)
 }finally{Date.now=clock}
 console.log("Maps privacy, membership, point validation and live location lifecycle OK")
}
