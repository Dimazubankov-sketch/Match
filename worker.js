const premium=x=>!!x?.subscription && x.subscription.until>Date.now()
const maxBytes=x=>(premium(x)?4:1)*1024**3
const articleLength=a=>a.title.length+a.blocks.reduce((sum,o)=>sum+(o.heading?.length||0)+(o.author?.length||0)+(o.kind==='table'?o.cells.flat().join(''):o.kind==='html'?o.text.replace(/<[^>]*>/g,'').replace(/&(?:\w+|#\d+);/g,' '):o.kind==='post'?'':o.text).length,0)
const shortBio=(value,pro=false)=>String(value||'').replace(/\r\n?|[\u2028\u2029]/g,'\n').split('\n').slice(0,pro?10:5).join('\n').slice(0,pro?360:180).replace(/[\uD800-\uDBFF]$/,"")
const uid=()=>crypto.randomUUID(), now=()=>new Date(Date.now()).toISOString(), page=items=>({items,next:null}), ok={ok:true}
const defaults={"privacy":{"messages":"everyone","profile":"everyone","posts":"everyone","readReceipts":true,"blocked":[],"presence":"everyone"},"notifications":{"messages":true,"comments":true,"likes":true,"follows":true},"media":{"autoplay":true,"quality":"auto"},"chats":{"order":"mixed"},"feed":{"mode":"recommended"}}
function user(firstName,handle='m'+uid().slice(0,8)){
 return {id:uid(),firstName,lastName:'',handle,address:'@'+handle,avatarVersion:0,coverVersion:0,following:[],settings:structuredClone(defaults),bio:'',city:'',website:''}
}
function post(owner,text,media=[]){return {id:uid(),owner,text,media,createdAt:now(),editedAt:null,likes:[],bookmarks:[],reposts:[],views:[],comments:[],hidden:[],shares:0}}
function seed(){
 return {schema:2,users:[],posts:[],sessions:[],chats:[],stories:[],files:{},activity:[]}
}
const clean=h=>String(h??'').normalize('NFKC').trim().replace(/^@/,'')
const key=h=>clean(h).toLowerCase()
function mapPoint(v){
 if(!v||![v.lat,v.lon].every(Number.isFinite)||Math.abs(v.lat)>85.051129||Math.abs(v.lon)>180)fail(400)
 return {lat:v.lat,lon:v.lon}
}
function prune(s){
 let dirty=false
 for(const c of s.chats){
  if(c.kind==="group"&&!c.invite){c.invite=uid();dirty=true}
  const alive=m=>!m.expiresAt||m.expiresAt>Date.now()
  if(c.messages.every(alive))continue
  dirty=true
  c.messages=c.messages.filter(alive)
  c.starred=c.starred.filter(alive)
  for(const m of [...c.messages,...c.starred])if(m.replyTo&&!alive(m.replyTo))m.replyTo=null
 }
 return dirty
}
const fail=(status=404)=>{throw Response.json({error:{code:'not_found',message:'Недоступно'}},{status})}
function toggle(list,id,on){const i=list.indexOf(id);if(on&&i<0)list.push(id);if(!on&&i>=0)list.splice(i,1)}
async function passwordHash(password,salt=uid()){
 if(typeof password!=='string'||password.length<8||password.length>128)fail(400)
 const enc=new TextEncoder()
 const key=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveBits'])
 const bits=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:enc.encode(salt),iterations:100000},key,256)
 return {salt,hash:btoa(String.fromCharCode(...new Uint8Array(bits)))}
}
async function api(s,path,method,h,q,b,browser,answers,vault){
 const [area,id,op,more]=path.split('/'),get=method==='GET',del=method==='DELETE',add=method==='POST'
 const find=id=>s.users.find(u=>u.id===id)||fail()
 const matches=t=>t.toLowerCase().includes((q.q||'').toLowerCase().replace(/^@/,''))
 const person=({id,firstName,lastName,handle,address,avatarVersion,subscription,botOwner})=>({...(botOwner?{bot:true}:{}),premium:premium({subscription}),id,firstName,lastName,name:(firstName+' '+lastName).trim(),handle,address,avatarVersion})
 const sessions=()=>s.sessions.filter(x=>x.browser===browser&&Date.parse(x.expiresAt)>Date.now()).map(({sessionId,profileId,expiresAt})=>({...person(find(profileId)),sessionId,profileId,expiresAt,own:false}))
 const device=()=>{
  const ua=h.get('user-agent')||''
  const os=['iPhone','iPad','Android','Windows','Macintosh','Linux'].find(x=>ua.includes(x))
  const app=/Edg/.test(ua)?'Edge':/YaBrowser/.test(ua)?'Яндекс':/Chrome|CriOS/.test(ua)?'Chrome':/Firefox|FxiOS/.test(ua)?'Firefox':/Safari/.test(ua)?'Safari':'Браузер'
  return [app,os==='Macintosh'?'macOS':os].filter(Boolean).join(' · ')
 }
 const issue=profileId=>{
  const signed=sessions()
  if(signed.length>=(signed.some(p=>p.premium)||premium(find(profileId))?4:2))fail(409)
  s.sessions.push({sessionId:uid(),profileId,browser,device:device(),last:now(),expiresAt:new Date(Date.now()+2592000000).toISOString()})
  return sessions().at(-1)
 }
 const pending=()=>s.links=(s.links||[]).filter(x=>x.until>Date.now())
 const available=(h,except)=>!s.users.some(x=>x.id!==except&&key(x.handle)===key(h))
 const validate=(raw,except)=>{
 const handle=clean(raw)
 if(!/^[\p{L}\p{N}_.+!-]{1,32}$/u.test(handle))fail(400)
 if(!available(handle,except))fail(409)
 return handle
 }
 const validPhone=()=>typeof b.phone==='string'&&/^\+[1-9]\d{6,14}$/.test(b.phone)
 const bind=async x=>{
  if(x.phone||!validPhone())fail(400)
  if(s.users.some(y=>y.phone===b.phone))fail(409)
  if(typeof b.birthday!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(b.birthday)||b.birthday<'1900-01-01'||b.birthday>now().slice(0,10)||!Number.isFinite(Date.parse(b.birthday))||new Date(b.birthday).toISOString().slice(0,10)!==b.birthday)fail(400)
  x.password=await passwordHash(b.password)
  x.phone=b.phone;x.birthday=b.birthday
 }
 const verify=async(x,password)=>{
  const at=Date.now()
  x.fails=(x.fails||[]).filter(t=>t>at-300000)
  if(x.fails.length>=5)return {failure:429}
  if(typeof password!=='string'||password.length<8||password.length>128||!x.password||(await passwordHash(password,x.password.salt)).hash!==x.password.hash){
   x.fails.push(at);return {failure:403}
  }
  x.fails=[]
 }
 const active=id=>s.sessions.filter(x=>x.profileId===id&&Date.parse(x.expiresAt)>Date.now())
 const challenges=()=>s.challenges=(s.challenges||[]).filter(r=>r.until>Date.now())
 const complete=id=>sessions().find(x=>x.profileId===id)||issue(id)
 if(area==='auth'&&id==='login'&&add){
  if(op==='claim'){
   const r=challenges().find(r=>r.ticket===b.ticket&&r.browser===browser)||fail(410)
   if(r.denied||!active(r.profile).some(x=>x.sessionId===r.primary))fail(403)
   if(r.mode==='bot'){
    if(!b.digits||b.digits!==r.digits){
     if(++r.tries>=5)r.denied=true
     return {failure:r.denied?429:400}
    }
   }else if(!r.approved)return {waiting:true}
   s.challenges=s.challenges.filter(x=>x!==r)
   return complete(r.profile)
  }
  const x=validPhone()&&s.users.find(x=>x.phone===b.phone)||fail(403)
  if(op==='password')return (await verify(x,b.password))||complete(x.id)
  if(!['bot','confirm'].includes(op))fail(400)
  const primary=active(x.id).find(y=>y.browser!==browser)||fail(404)
  if((x.requestAt||0)>Date.now()-30000)fail(429)
  x.requestAt=Date.now()
  const r={id:uid(),ticket:uid(),primary:primary.sessionId,mode:op,browser,profile:x.id,device:device(),until:Date.now()+120000,tries:0}
  if(op==='bot')r.digits=String(100000+crypto.getRandomValues(new Uint32Array(1))[0]%900000)
  s.challenges=challenges().filter(y=>y.profile!==x.id).concat(r)
  return {ticket:r.ticket}
 }
 if(area==='auth'){
 if(id==='pair'&&add){
  const links=pending()
  if(op==='start'){
   const code=uid()
   s.links=[...links.filter(x=>x.browser!==browser).slice(-199),{code,browser,device:device(),until:Date.now()+120000}]
   return {code}
  }
  const link=links.find(x=>x.browser===browser&&x.code===b.code)||fail(410)
  if(!link.approved)return {waiting:true}
  if(!s.sessions.some(x=>x.sessionId===link.approved&&x.profileId===link.profile&&Date.parse(x.expiresAt)>Date.now()))fail(410)
  s.links=links.filter(x=>x!==link)
  return sessions().find(x=>x.profileId===link.profile)||issue(link.profile)
 }
 if(id==='available')return {available:available(q.handle)}
 if(id==='profiles')return sessions()
 if(id==='sign-out'){s.sessions=s.sessions.filter(x=>x.browser!==browser||x.sessionId!==b.sessionId);return ok}
 if(id!=='register'||!add)fail()
 const [first,...last]=String(b.name||'').trim().slice(0,64).split(/\s+/)
 if(!first||String(b.name).includes('@'))fail(400)
 const u=user(first,validate(b.handle))
 u.chooseInterests=true
 u.joinedAt=now()
 u.lastName=last.join(' ')
 await bind(u)
 s.users.unshift(u)
 return issue(u.id)
 }
 const me=sessions().find(x=>x.sessionId===h.get('x-vibex-session'))?.profileId||fail(403),u=find(me)
 const pro=premium(u),maxText=pro?6000:3000
 const checkBatch=files=>{if(files.reduce((n,f)=>n+f.size,0)>maxBytes(u))fail(413)}
 const shielded=c=>c.members.some(i=>c.shields?.[i]&&premium(find(i)))
 function extendMonth(start,months){
  const date=new Date(start),day=date.getUTCDate()
  date.setUTCDate(1)
  date.setUTCMonth(date.getUTCMonth()+months)
  date.setUTCDate(Math.min(day,new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,0)).getUTCDate()))
  return date.getTime()
 }
 if(area==='premium'&&add){
  if(!['month','year','cancel'].includes(b.plan))fail(400)
  if(b.plan==='cancel'){
   delete u.subscription
   for(const c of u.campaigns||[])c.paused=true
   u.settings.privacy.alwaysOnline=false
   for(const c of s.chats){
    if(c.shields)delete c.shields[me]
    if(c.pins[me]>=5)delete c.pins[me]
   }
  }else{
   u.subscription={plan:b.plan,until:extendMonth(Math.max(Date.now(),u.subscription?.until||0),b.plan==='year'?12:1)}

  }
  return ok
 }
 if(area==='quick-replies'){
  if(!pro)fail(403)
  const rows=u.replies??=[]
  if(get)return rows
  if(del){u.replies=rows.filter(r=>r.id!==id);return ok}
  if(!add||typeof b.text!=='string'||!b.text.trim()||b.text.length>2000||typeof b.name!=='string'||!/^[-\p{L}\d_]{1,32}$/u.test(b.name))fail(400)
  if(rows.some(r=>r.id!==b.id&&r.name.toLowerCase()===b.name.toLowerCase()))fail(409)
  const old=rows.find(r=>r.id===b.id)
  if(!old&&rows.length>=100)fail(400)
  const row={id:old?.id||uid(),name:b.name,text:b.text.trim()}
  if(old)Object.assign(old,row)
  else rows.push(row)
  return row
 }
 const current=s.sessions.find(x=>x.sessionId===h.get('x-vibex-session')&&x.browser===browser)
 if(!current.device||Date.now()-Date.parse(current.last)>25000){current.last=now();current.device=device()}
 if(area==='account'){
  if(id==='inbox'&&get){
   return challenges().filter(r=>r.primary===current.sessionId&&!r.denied&&!r.approved)
    .map(({id,device,mode,digits,until})=>({id,device,mode,digits,until}))
  }
  if(!add)fail(405)
  if(id==='decide'){
   const r=challenges().find(r=>r.id===b.id&&r.primary===current.sessionId&&!r.denied&&!r.approved)||fail(410)
   if(b.approve===true&&r.mode==='confirm')r.approved=true
   else r.denied=true
   return ok
  }
  if(id==='bind'){await bind(u);return ok}
  if(id==='password'){
   const error=await verify(u,b.current)
   if(error)return error
   u.password=await passwordHash(b.password)
   s.challenges=challenges().filter(x=>x.profile!==me)
   return ok
  }
  fail()
 }
 if(area==='devices'){
  if(id==='inspect'||id==='approve'){
   if(!add)fail(405)
   const link=pending().find(x=>x.code===b.code&&x.browser!==browser&&!x.approved)||fail(410)
   if(id==='approve'){link.approved=current.sessionId;link.profile=me}
   return {device:link.device}
  }
  if(del&&id){
   s.sessions=s.sessions.filter(x=>x.profileId!==me||x===current||(id!=='others'&&x.sessionId!==id))
   s.links=(s.links||[]).filter(x=>x.profile!==me)
   return ok
  }
  if(get)return s.sessions.filter(x=>x.profileId===me&&Date.parse(x.expiresAt)>Date.now()).map(x=>({id:x.sessionId,current:current===x,name:x.device||'Браузер Match',last:x.last||null}))
  fail(405)
 }
 const can=(x,k)=>x.id===me||(!x.settings.privacy.blocked.includes(me)&&!u.settings.privacy.blocked.includes(x.id)&&(x.settings.privacy[k]==='everyone'||x.settings.privacy[k]==='followers'&&u.following.includes(x.id)))
 // Preserve contact IDs independently of message retention and visibility.
 function remember(c){
  if(c.kind!=='direct'||c.members.length!==2)return
  for(const id of c.members){
   const user=find(id),peer=c.members.find(x=>x!==id)
   user.contacts??=[]
   if(peer&&!user.contacts.includes(peer))user.contacts.push(peer)
  }
 }
 if(area==='contacts'&&get){
  const known=new Set(u.contacts||[])
  for(const c of s.chats)if(c.kind==='direct'&&c.members.includes(me))for(const id of c.members)known.add(id)
  return s.users.filter(x=>!x.botOwner&&x.id!==me&&known.has(x.id)&&can(x,'messages')).map(person)
 }
 // Maps receives only the active profile and business cards visible to this account.
 if(path==='maps/account'&&get){
  const card=x=>({id:x.id,name:person(x).name,handle:x.handle,city:x.city,bio:shortBio(x.bio,premium(x)),
    website:x.website,business:premium(x)?x.business||null:null})
  if(q.handle){
   const found=s.users.find(x=>!x.botOwner&&key(x.handle)===key(q.handle)&&can(x,'profile'))
   return {accountId:u.id,person:found?card(found):null}
  }
  return {account:card(u),places:s.users.filter(x=>!x.botOwner&&premium(x)&&x.business?.location&&can(x,'profile')).map(card)}
 }
 const online=new Set(s.sessions.filter(x=>Date.parse(x.last)>Date.now()-45000&&Date.parse(x.expiresAt)>Date.now()).map(x=>x.profileId))
 const participant=i=>{
  const x=find(i)
  return {...person(x),presence:!can(x,'presence')?{state:'hidden'}:(online.has(i)||premium(x)&&x.settings.privacy.alwaysOnline)?{state:'online'}:{state:'offline',lastSeenAt:null}}
 }
 // A subscription to an author and following a profile are independent.
 const subscribed=x=>(x.memberships?.[me]||0)>Date.now()
 const locked=x=>x.id!==me&&!!x.price&&!subscribed(x)
 function access(x){
  if(!can(x,'profile'))return {}
  const own=x.id===me
  return {price:x.price||0,locked:locked(x),until:subscribed(x)?x.memberships[me]:null,
   ...(own?{members:Object.values(x.memberships||{}).filter(end=>end>Date.now()).length,
    earnings:x.earnings||0,commission:x.commission||0}:{})}
 }
 const profile=x=>({...access(x),person:participant(x.id),me:x.id===me,business:premium(x)&&can(x,'profile')?x.business:null,bio:shortBio(x.bio,premium(x)),city:x.city,website:x.website,coverVersion:x.coverVersion,posts:s.posts.filter(p=>p.owner===x.id).length,followers:s.users.filter(a=>a.following.includes(x.id)).length,following:x.following.length,followed:u.following.includes(x.id),followsMe:x.following.includes(me),visible:can(x,'profile'),canMessage:can(x,'messages')})
 const notify=(owner,type,p,extra={},actor=u)=>{if(owner!==actor.id)s.activity.unshift({id:uid(),owner,type,actor:person(actor),createdAt:now(),read:false,following:find(owner).following.includes(actor.id),postId:p?.id||null,postText:p?.text||'',postMedia:null,chatId:null,chatTitle:null,storyId:null,commentId:null,...extra})}
 const blocked=x=>x.settings.privacy.blocked.includes(me)||u.settings.privacy.blocked.includes(x.id)
 const bots=()=>s.bots||[]
 const publicBot=x=>bots().find(t=>t.id===x.id&&t.kind==='public'&&t.enabled)
 const botList=()=>s.users.filter(x=>x.botOwner&&publicBot(x)&&!blocked(x)&&matches(x.firstName+' '+x.address)).slice(0,40).map(x=>({...person(x),description:x.bio}))
 if(area==='bots'){
  const safe=({secret,owner,calls,minute,...bot})=>({...bot,connected:!!secret})
  const owned=bots().filter(x=>x.owner===me)
  if(get)return id==='search'?botList():owned.map(safe)
  const old=id?owned.find(x=>x.id===id)||fail(404):null
  if(del&&old){
   vault.remove=old.secret
   s.bots=bots().filter(x=>x!==old)
   if(old.kind==='public'){
    const x=find(old.id)
    x.handle='removed-'+x.id;x.address='';x.firstName='Удалённый бот';x.bio=''
   }
   return ok
  }
  if(!add||!['public','assistant'].includes(b.kind)||old&&b.kind!==old.kind||!old&&owned.length>=20)fail(400)
  const field=(v,n,required=false)=>{
   if(typeof v!=='string'||v.length>n||required&&!v.trim())fail(400)
   return v.trim()
  }
  const bot={owner:me,id:old?.id||uid(),kind:b.kind,enabled:b.enabled===true,name:field(b.name,48,true),description:field(b.description,200),fallback:field(b.fallback,1500,true)}
  if(!Array.isArray(b.rules)||b.rules.length>30)fail(400)
  bot.rules=b.rules.map(r=>({trigger:field(r.trigger,100,true),reply:field(r.reply,1500,true)}))
  if(b.ai===true){
   bot.ai=true
   bot.secret=b.apiKey?'bot-key-'+uid():old?.secret
   if(!bot.secret)fail(400)
   if(b.apiKey)vault.write={id:bot.secret,value:field(b.apiKey,512,true)}
   bot.minute=old?.minute;bot.calls=old?.calls
   bot.model=field(b.model,120,true)
   bot.prompt=field(b.prompt,2000,true)
   if(!/^[\w./:-]+$/.test(bot.model))fail(400)
  }
  if(bot.kind==='public'){
   bot.handle=validate(b.handle,bot.id)
   if(key(bot.handle)==='match')fail(409)
   const x=old?find(old.id):user(bot.name,bot.handle)
   Object.assign(x,{id:bot.id,botOwner:me,firstName:bot.name,handle:bot.handle,address:'@'+bot.handle,bio:bot.description})
   if(!old)s.users.push(x)
  }else if(bot.enabled){
   for(const x of owned)if(x.kind==='assistant')x.enabled=false
  }
  if(old?.secret!==bot.secret)vault.remove=old?.secret
  if(old)s.bots=s.bots.filter(x=>x!==old)
  ;(s.bots??=[]).unshift(bot)
  return safe(bot)
 }
 const readOnly=c=>c.kind==='direct'&&c.members.some(i=>find(i).botOwner&&!publicBot(find(i)))||c.kind==='direct'&&c.members.some(i=>i!==me&&blocked(find(i)))
 function mentions(text,{chat,post,story}){
  const actor=post?find(post.owner):u
  const names=new Set(Array.from(String(text).matchAll(/(?:^|[^\p{L}\p{N}_@])@([\p{L}\p{N}_.+!-]+)/gu),m=>key(m[1])))
  if(!names.size)return
  for(const name of names)if(/[.!]$/.test(name)&&!s.users.some(x=>key(x.handle)===name))names.add(name.replace(/[.!]+$/, ""))
  for(const x of s.users){
   if(x.id===actor.id||x.settings.privacy.blocked.includes(actor.id)||actor.settings.privacy.blocked.includes(x.id)||!names.has(key(x.handle)))continue
   if(chat&&!chat.members.includes(x.id))continue
   if(post&&actor.settings.privacy.posts!=='everyone'&&!x.following.includes(actor.id))continue
   notify(x.id,'mention',post,{chatId:chat?.id??null,chatTitle:chat?.title??null,storyId:story?.id??null},actor)
  }
 }
 // Release on the first authenticated read after the selected time.
 const due=(s.queue||[]).filter(p=>Date.parse(p.createdAt)<=Date.now())
 if(due.length){
  s.queue=s.queue.filter(p=>!due.includes(p))
  s.posts.push(...due)
  s.posts.sort((a,b)=>b.createdAt.localeCompare(a.createdAt))
  for(const post of due)mentions(post.text,{post})
 }
 function makePoll(input,start){
  const {minutes,options}=input
  if(!Number.isInteger(minutes)||minutes<1||minutes>10080||!Array.isArray(options)||options.length<2||options.length>12)fail(400)
  const {multiple=false,changeable=true,shuffle=false,quiz=false,followers=false,limited=true,countries=[]}=input
  if(!Array.isArray(countries)||countries.length>250||countries.some(c=>!regions.getCountries().includes(c)))fail(400)
  const correct=options.flatMap((o,i)=>quiz&&o?.correct?[i]:[])
  if(quiz&&(!correct.length||(!multiple&&correct.length>1)))fail(400)
  return {id:uid(),owner:me,multiple:!!multiple,changeable:!!changeable,shuffle:!!shuffle,quiz:!!quiz,followers:!!followers,countries,correct,endsAt:limited?Date.parse(start)+minutes*60000:0,options:options.map(o=>{
   if(typeof o?.label!=='string'||!o.label.trim()||o.label.length>100)fail(400)
   const photo=o.photo?.id?s.files[o.photo.id]:null
   if(o.photo&&(!photo||photo.kind!=='image'||s.drafts?.[photo.id]))fail(400)
   return {label:o.label.trim(),photo}
  })}
 }
 function restriction(p){
  if(p.followers){
   const since=u.followedAt?.[p.owner]??Date.parse(s.activity.find(a=>a.type==='follow'&&a.owner===p.owner&&a.actor?.id===me)?.createdAt)
   if(!u.following.includes(p.owner)||!Number.isFinite(since)||Date.now()-since<86400000)return "Только для подписчиков автора от 24 часов"
  }
  if(p.countries?.length&&!p.countries.includes(regions.parsePhoneNumberFromString(u.phone||'')?.country))return "Голосование недоступно для региона вашего номера"
 }
 function results(poll){
  if(!poll)return
  const {correct=[],owner,...safe}=poll
  const votes=s.ballots?.[poll.id]||{},counts=poll.options.map(()=>0)
  for(const value of Object.values(votes))for(const n of [value].flat())counts[n]++
  const choices=[votes[me]??[]].flat()
  const reveal=choices.length||poll.endsAt&&Date.now()>=poll.endsAt
  return {...safe,options:poll.options.map((o,i)=>reveal&&poll.quiz?{...o,correct:correct.includes(i)}:o),counts,total:Object.keys(votes).length,choices,choice:choices[0]??null,reason:restriction(poll)}
 }
 function vote(poll){
  if(!poll||poll.endsAt&&Date.now()>=poll.endsAt)fail(409)
  s.ballots??={}
  const votes=s.ballots[poll.id]??={}
  if(votes[me]!==undefined&&poll.changeable===false)fail(403)
  if(b.choice===null)delete votes[me]
  else{
   if(restriction(poll))fail(403)
   const ids=Array.isArray(b.choice)?b.choice:[b.choice]
   if(votes[me]!==undefined||!ids.length||ids.length>(poll.multiple?poll.options.length:1)||new Set(ids).size!==ids.length||ids.some(i=>!Number.isInteger(i)||!poll.options[i]))fail(400)
   votes[me]=ids
  }
  return results(poll)
 }
 // Prices and balances are integer kopecks. Campaigns snapshot the template on publication.
 const day=86400000
 const dateKey=()=>new Date(Date.now()+3*3600000).toISOString().slice(0,10)
 function count(owner,key){
  if(owner===me)return
  const person=find(owner), rows=person.metrics??={}
  const today=rows[dateKey()]??={}
  today[key]=(today[key]||0)+1
  for(const date in rows)if(Date.parse(date)<Date.now()-731*day)delete rows[date]
 }
 const topics=['Дизайн','Технологии','Музыка','Кино','Игры','Спорт','Мода','Путешествия','Еда','Бизнес','Образование','Авто','Новости','Мемы','Наука','Фотография','Здоровье','Футбол','Животные','Искусство','Книги','ИИ','Стартапы','Разработка','Монтаж','Видео','UI/UX','Финансы']
 const goals=['Общение','Ищу команду','Собираю команду','Совместный проект','Ищу работу','Ищу специалиста']
 const pairs=[0,2,1,3,5,4]
 if(area==='interests'){
  if(add){
   if(!Array.isArray(b.topics)||b.topics.length>topics.length||b.topics.some(t=>!topics.includes(t)))fail(400)
   const selected=[...new Set(b.topics)]
   if((b.complete||u.chooseInterests===false)&&selected.length<3)fail(400)
   if(b.goal!==undefined&&b.goal!==''&&!goals.includes(b.goal))fail(400)
   if(b.enabled!==undefined&&typeof b.enabled!=='boolean')fail(400)
   u.interests=selected
   if(b.complete){u.chooseInterests=false;u.matchEnabled??=true}
   if(b.goal!==undefined)u.goal=b.goal
   if(b.enabled!==undefined)u.matchEnabled=b.enabled
  }
  return {topics,chosen:u.interests||[],enabled:u.matchEnabled!==false,goals,goal:u.goal||''}
 }
 const template=u.promotion||{price:100,hours:24,topic:''}
 function launch(item,kind){
  if(!pro)fail(403)
  if((u.balance||0)<template.price)fail(402)
  const start=Date.parse(item.createdAt)
  const end=Math.min(start+template.hours*3600000,item.expiresAt?Date.parse(item.expiresAt):Infinity)
  ;(u.campaigns??=[]).unshift({...template,id:item.id,kind,start,end,paused:false,spent:0,views:0})
 }
 function status(owner,c){
  if(c.end<=Date.now())return 'ended'
  if(c.paused)return 'paused'
  if(!premium(owner)||owner.balance<c.price)return 'empty'
  return c.start>Date.now()?'scheduled':'active'
 }
 function eligible(item){
  if(pro||item.owner===me)return false
  const owner=find(item.owner), c=owner.campaigns?.find(a=>a.id===item.id)
  return !!c&&status(owner,c)==='active'&&(!c.topic||u.interests?.includes(c.topic))
 }
 function bill(item){
  if(!eligible(item))fail(409)
  const owner=find(item.owner), c=owner.campaigns.find(a=>a.id===item.id)
  if(typeof b.event!=='string'||!/^[a-z0-9-]{16,64}$/i.test(b.event))fail(400)
  // Deduplicate network retries in the same conditional write as the charge.
  const key=me+':'+b.event
  if(c.receipts?.includes(key))return false
  c.receipts=[key,...(c.receipts||[]).slice(0,255)]
  owner.balance-=c.price
  c.spent+=c.price
  c.views++
  return true
 }
 // A visit credits subsequent actions on this author's content for 24 hours.
 function campaign(owner){
  const ref=u.referrals?.[owner]
  if(ref?.until>Date.now())return find(owner).campaigns?.find(c=>c.id===ref.id)
 }
 function attribution(c,label,content){
  const likes=Object.entries(c.likesByPost||{}).map(([id,people])=>{
   const item=content.find(p=>p.id===id)
   return {id,title:item?label(item):'Удалено',count:people.length}
  }).filter(l=>l.count)
  return {clicks:c.clicks||0,visitors:c.visitors?.length||0,subscribers:c.subscribers?.length||0,likes}
 }
 if(area==='studio'){
  if(!pro)fail(403)
  const campaigns=u.campaigns||[]
  if(add){
   if(id==='deposit'){
    if(!Number.isSafeInteger(b.amount)||b.amount<1||b.amount>10000000)fail(400)
    u.balance=(u.balance||0)+b.amount
   }else if(id==='settings'){
    const {price,hours,topic}=b
    if(!Number.isSafeInteger(price)||price<1||price>1000000||!Number.isInteger(hours)||hours<1||hours>720||!(topic===''||topics.includes(topic)))fail(400)
    u.promotion={price,hours,topic}
   }else if(id==='pause'){
    const c=campaigns.find(c=>c.id===op)||fail()
    if(typeof b.paused!=='boolean'||Date.now()>=c.end)fail(400)
    c.paused=b.paused
   }else fail()
   return ok
  }
  if(!get)fail(405)
  const result={balance:u.balance||0,template,topics}
  if(id==='wallet')return result
  const content=[...s.posts,...s.stories,...s.queue||[]].filter(x=>x.owner===me)
  const label=x=>(x.text||x.fold?.title||x.article?.title||x.caption||(x.expiresAt?'История':'Публикация')).slice(0,90)
  return {...result,today:dateKey(),metrics:u.metrics||{},followers:s.users.filter(x=>x.following.includes(me)).length,
   content:content.filter(x=>x.createdAt<=now()).map(x=>({id:x.id,title:label(x),views:x.views.length,created:x.createdAt,story:!!x.expiresAt})),
   campaigns:campaigns.map(({receipts,likesByPost,visitors,subscribers,...c})=>{
    const item=content.find(x=>x.id===c.id)
    return {...c,stats:attribution({likesByPost,visitors,subscribers,clicks:c.clicks},label,content),title:item?label(item):'Удалено',status:item?status(u,c):'ended'}
   })}
 }
 function validateFold(text,fold){
  if(fold!=null&&(typeof fold.title!=='string'||!fold.title.trim()||fold.title.length>140||typeof fold.body!=='string'||!fold.body.trim()))fail(400)
  if(typeof text!=='string'||text.length+(fold?fold.title.length+fold.body.length:0)>maxText)fail(413)
  return fold?{title:fold.title,body:fold.body}:null
 }
 if(area==='membership'&&add){
  // The demo settles in integer kopecks in the same conditional write as access.
  if(!id){
   if(b.price!==0&&!pro)fail(403)
   if(!Number.isSafeInteger(b.price)||b.price<0||b.price>1000000||b.price%100)fail(400)
   u.price=b.price
   return access(u)
  }
  const owner=find(id)
  if(owner===u||owner.botOwner||!can(owner,'profile')||!premium(owner)||!owner.price)fail(403)
  if(b.price!==owner.price||subscribed(owner))fail(409)
  if(!['everyone','followers'].includes(owner.settings.privacy.posts))fail(403)
  const until=extendMonth(Date.now(),1)
  const fee=owner.price/10
  owner.memberships??={}
  owner.memberships[me]=until
  owner.earnings=(owner.earnings||0)+owner.price-fee
  owner.commission=(owner.commission||0)+fee
  ;(owner.sales??=[]).push({buyer:me,at:now(),until,price:owner.price,fee})
  if(!u.following.includes(id)){
   u.following.push(id)
   ;(u.followedAt??={})[id]=Date.now()
   notify(id,'follow')
  }
  return access(owner)
 }
 function readable(x){
  return can(x,'posts')||(!blocked(x)&&x.settings.privacy.posts==='followers'&&subscribed(x))
 }
 const posts=s.posts.filter(p=>{
  const owner=find(p.owner)
  return !p.hidden.includes(me)&&readable(owner)&&(p.paid?(p.owner===me||eligible(p)):!locked(owner))
 })
 const dto=p=>({fold:p.fold,article:p.article,ai:!!p.ai,paid:!!p.paid,poll:results(p.poll),id:p.id,author:person(find(p.owner)),kind:'post',mine:p.owner===me,text:p.text,media:p.media,createdAt:p.createdAt,editedAt:p.editedAt,likes:p.likes.length,liked:p.likes.includes(me),bookmarked:p.bookmarks.includes(me),reposted:p.reposts.includes(me),reposts:p.reposts.length,comments:p.comments.length,views:p.views.length,shares:p.shares})
 const list=s.users.filter(x=>!x.botOwner&&x.id!==me&&can(x,'profile')&&matches(person(x).name+' '+x.address))
 const files=ids=>(ids||[]).map(i=>s.files[i]).filter(Boolean)
 if(area==='me'||area==='activate')return {chooseInterests:!!u.chooseInterests,subscription:pro?u.subscription:null,person:person(u),joinedAt:u.joinedAt,city:u.city,phone:u.phone,birthday:u.birthday,changeAfter:u.changeAfter,activated:true,settings:u.settings}
 if(area==='settings'){
  if(b.privacy?.alwaysOnline&&!pro)fail(403)
  if(!get)for(const k of Object.keys(defaults))Object.assign(u.settings[k],b[k])
  if(!pro)u.settings.privacy.alwaysOnline=false
  return u.settings
 }
 if(area==='profile'){
 if(method==='PATCH'&&b.business!==undefined){
  if(!pro)fail(403)
  const {location,hours,zone}=b.business||{}
  if(location!=null&&(typeof location.address!=='string'||location.address.length>250||![location.lat,location.lon].every(Number.isFinite)||Math.abs(location.lat)>85.05113||Math.abs(location.lon)>180))fail(400)
  const clock=t=>typeof t==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(t)
  if(hours!=null){
   if(!Array.isArray(hours)||hours.length!==7||hours.some(d=>d!==null&&(!Array.isArray(d)||d.length!==2||!d.every(clock)))||typeof zone!=='string')fail(400)
   try{new Intl.DateTimeFormat('ru',{timeZone:zone})}catch{fail(400)}
  }
  u.business={location:location?{address:location.address.trim(),lat:location.lat,lon:location.lon}:null,hours,zone:hours?zone:null}
 }
 if(method==='PATCH'&&b.handle!==undefined&&clean(b.handle)!==u.handle){
 if(u.changeAfter>Date.now())fail(429)
 u.handle=validate(b.handle,me)
 u.address='@'+u.handle
 u.changeAfter=Date.now()+30*86400000
 for(const a of s.activity)if(a.actor.id===me)a.actor=person(u)
 for(const p of s.posts)for(const cm of p.comments)if(cm.author.id===me)cm.author=person(u)
 }
 if(['avatar','cover'].includes(id)){
  u[id]=del?null:b.id;u[id+'Version']=del?0:Date.now()
  if(id==='avatar'){
   for(const a of s.activity)if(a.actor?.id===me)a.actor=person(u)
   for(const p of s.posts)for(const c of p.comments)if(c.author.id===me)c.author=person(u)
  }
 }
 else for(const k of ['firstName','lastName','bio','city','website'])if(typeof b[k]==='string')u[k]=k==='bio'?shortBio(b[k],pro):b[k].slice(0,500)
 if(method==='PATCH'&&(b.firstName!==undefined||b.lastName!==undefined)){
  for(const a of s.activity)if(a.actor?.id===me)a.actor=person(u)
  for(const p of s.posts)for(const c of p.comments)if(c.author.id===me)c.author=person(u)
 }
 return profile(u)
 }
  const categories=[/дизайн|интерфейс|figma|design/,/техноло|кодинг|программи|разработ|javascript|python|нейросет|гаджет/,/музык|гитар|концерт|песн|music/,/кино|фильм|сериал/,/гейм|игр[аы]|game/,/спорт|футбол|хокке|фитнес/,/мода|одежд|стиль/,/путешест|туризм|поездк/,/кухн|рецепт|ресторан|еда/,/бизнес|маркетинг|стартап/,/обучени|образован|учеб/,/автомоб|машин|#авто/,/новости|новостн/,/мемы|юмор/,/наук|научн/,/фото|съёмк/,/здоров|фитнес/,/футбол/,/питом|животн|собак|кошк/,/искусств|живопис/,/книг|литератур/,/нейро|искусственный интеллект|(?:^|\s)ии(?:\s|$)/,/стартап/,/разработ|программи|react|python/,/монтаж/,/видео|ролик/,/ui\/ux|интерфейс/,/финанс|инвестиц/]
  function signals(text){
   text=text.toLowerCase()
   const keys=new Set(text.match(/#[\p{L}\d_]+/gu)||[])
   categories.forEach((re,i)=>{if(re.test(text))keys.add(topics[i])})
   return keys
  }
 function relevant(text){
  const found=signals(text)
  return (u.interests||[]).filter(t=>found.has(t))
 }
 function recommend(target,includeFollowed=false){
  // Only visible publications and the viewer's own interactions enter the ranking.
  const byAuthor=new Map(), interests=new Map()
  const boost=(map,k,n)=>map.set(k,(map.get(k)||0)+n)
  for(const x of [u,...list]){
   const map=new Map()
   for(const k of signals(x.bio||''))boost(map,k,3)
   byAuthor.set(x.id,map)
  }
  for(const topic of u.interests||[])boost(interests,topic,4)
  for(const p of posts){
   const map=byAuthor.get(p.owner)
   if(!map||p.paid)continue
   const tags=signals([p.text,p.fold?.title,p.article?.title].join(' '))
   const format=p.article?'article':p.poll?'poll':p.media[0]?.kind||'text'
   tags.add(':'+format)
   const weight=(p.likes.includes(me)?3:0)+(p.bookmarks.includes(me)?4:0)+(p.reposts.includes(me)?4:0)+(u.following.includes(p.owner)?1:0)+(p.owner===me?2:0)
   for(const k of tags){
    boost(map,k,1)
    if(weight)boost(interests,k,weight)
   }
  }
  for(const k of byAuthor.get(me).keys())boost(interests,k,2)
  function overlap(a,b,formats){
   let total=0
   for(const [k,n] of a)if(b.has(k)){
    if(k.startsWith(':'))total+=formats?(k===':text'?0.2:2):0
    else total+=3+Math.log2(1+Math.min(n,b.get(k)))
   }
   return total
  }
  const ranked=list.filter(x=>x!==target&&(includeFollowed||!u.following.includes(x.id))).map(x=>{
   const map=byAuthor.get(x.id)
   const similar=overlap(map,byAuthor.get(target.id)||new Map(),true)
   const enabled=u.matchEnabled!==false&&x.matchEnabled!==false
   const common=enabled&&x.matchEnabled===true?(x.interests||[]).filter(k=>u.interests?.includes(k)):[]
   const themes=enabled?[...map.keys()].filter(k=>!k.startsWith(':')&&interests.has(k)&&!common.includes(k)):[]
   const compatible=enabled&&!!u.goal&&goals[pairs[goals.indexOf(u.goal)]]===x.goal
   const match=enabled?overlap(map,interests,false)+common.length*6+(compatible?6:0):0
   const tags=[...common,...themes].slice(0,4)
   const reason=compatible?'Цель профиля — '+x.goal.toLowerCase():common.length?'Общие интересы':'Публикует на интересные вам темы'
   // Dice similarity for chosen topics, plus observed topics and compatible goals.
   const base=common.length?2*common.length/((x.interests?.length||0)+(u.interests?.length||0)):0
   const percent=Math.round(100*Math.min(1,base+(1-base)*(1-Math.pow(.75,themes.length+(compatible?1:0)))))
   return {x,similar,match,score:similar+1.6*match,detail:match?{tags,reason,percent}:null}
  }).sort((a,b)=>b.score-a.score)
  return ranked
 }
 const suggestion=({x,detail})=>({person:person(x),cover:x.coverVersion,bio:shortBio(x.bio,premium(x)),canMessage:can(x,'messages'),detail})
 if(area==='matches'&&get){
  const enabled=u.matchEnabled!==false
  const ranked=enabled?recommend(u).filter(r=>r.detail):[]
  const people=ranked.sort((a,b)=>b.detail.percent-a.detail.percent||b.match-a.match)
  const authors=new Set(posts.filter(p=>!p.paid).map(p=>p.owner))
  const groups=enabled?s.chats.filter(c=>c.kind==='group'&&c.access==='open'&&c.members.length&&
   !c.members.includes(me)&&!c.banned?.includes(me)&&!blocked(find(c.members[0])))
   .map(c=>({id:c.id,title:c.title,count:c.members.length,tags:relevant(c.title+' '+(c.alias||''))}))
   .filter(c=>c.tags.length).sort((a,b)=>b.tags.length-a.tags.length).slice(0,30):[]
  // Project discovery uses open calls in accessible posts. Never inspect messages.
  const projects=[]
  if(enabled)for(const p of posts){
   if(p.owner===me||p.paid||!can(find(p.owner),'profile')||find(p.owner).matchEnabled===false)continue
   const title=[p.article?.title,p.fold?.title,p.text].filter(Boolean).join(' ')
   if(!/проект|стартап|ищу команду|собираю команду|#project/i.test(title))continue
   const tags=relevant(title)
   if(tags.length)projects.push({id:p.id,title:title.slice(0,140),author:person(find(p.owner)).address,tags})
   if(projects.length===30)break
  }
  return {enabled,groups,projects,items:people.slice(0,40).map(r=>({...suggestion(r),author:authors.has(r.x.id)}))}
 }
 if(area==='people'){
 if(!id)return list.map(person)
 if(id==='suggested'||op==='matches'){
  const target=id==='suggested'?u:find(id)
  if(!can(target,'profile')||target.botOwner)fail(403)
  const ranked=recommend(target)
  if(id==='suggested')return ranked.map(({x})=>person(x))
  const card=suggestion
  const personal=ranked.filter(r=>r.match>0).slice(0,10)
  return {detail:recommend(u,true).find(r=>r.x===target)?.detail||null,matches:personal.map(card),similar:ranked.filter(r=>r.similar>0&&!personal.includes(r)).slice(0,10).map(card)}
 }
 if(id==='by-handle')return person(s.users.find(a=>key(a.handle)===key(decodeURIComponent(op)))||fail())
 const x=find(id)
 if(x.botOwner){
  if(op==='posts'||op==='publications'||op==='media')return page([])
  if(op)fail(403)
  return {...profile(x),visible:false,business:null,bot:true,canMessage:!!publicBot(x)&&!blocked(x)}
 }
 if(op==='follow'){u.followedAt??={};if(del)delete u.followedAt[id];else if(!u.following.includes(id)){u.followedAt[id]=Date.now();count(id,'follows');const source=campaign(id);if(source)toggle(source.subscribers??=[],me,true)}toggle(u.following,id,!del);if(!del)notify(id,'follow')}
 if(op==='visit'&&add){if(can(x,'profile'))count(id,'profile');return ok}
 if(op==='followers')return s.users.filter(a=>a.following.includes(id)).map(person)
 if(op==='following')return x.following.map(i=>person(find(i)))
 if(op==='avatar'||op==='cover')return {download:x[op]||fail()}
 const own=posts.filter(p=>p.owner===id||p.reposts.includes(id))
 if(op==='media')return page(own.flatMap(p=>p.media.map(file=>({file,postId:p.id,createdAt:p.createdAt}))))
 if(op==='posts'||op==='publications')return page(own.map(dto))
 return profile(x)
 }
 if(area==='files'){
  if(add){
   if(!h.get('content-type')?.includes('octet-stream'))fail(400)
   if(b.size>maxBytes(u))fail(413)
   const key=h.get('x-upload-key')
   if(q.purpose==='message'&&key&&/^[a-f0-9]{32}$/.test(key)){
    if(s.cancelled?.[me+key]>Date.now())return {discardDraft:b.id}
    s.drafts??={}
    s.drafts[b.id]={owner:me,key}
   }
   if(q.purpose==='post'||q.purpose==='story'){s.mediaOwners??={};s.mediaOwners[b.id]=me}
   s.files[b.id]=b
   return b
  }
  if(del){
   let fileId=id
   if(id==='uploads'&&/^[a-f0-9]{32}$/.test(op)){
    // The abort may reach storage before the upload finishes.
    s.cancelled=Object.fromEntries(Object.entries(s.cancelled||{}).filter(([,until])=>until>Date.now()))
    s.cancelled[me+op]=Date.now()+300000
    fileId=Object.keys(s.drafts||{}).find(i=>s.drafts[i].owner===me&&s.drafts[i].key===op)
   }
   if(!fileId||s.drafts?.[fileId]?.owner!==me)return ok
   delete s.drafts[fileId]
   if(JSON.stringify([s.chats,s.posts,s.stories,s.users]).includes(fileId))return ok
   delete s.files[fileId]
   return {discardDraft:fileId}
  }
  if(s.drafts?.[id]&&s.drafts[id].owner!==me)fail(403)
  // Also gate direct attachment URLs, poll images and the contents of articles.
  if(s.posts.some(p=>!p.paid&&locked(find(p.owner))&&(
   p.media.some(f=>f.id===id)||p.article?.cover?.id===id||
   p.article?.blocks.some(o=>o.files?.some(f=>f.id===id))||
   p.poll?.options.some(o=>o.photo?.id===id))))fail(403)
  return {download:s.files[id]?.id||fail()}
 }
 if(area==='feed'||area==='explore'){
  const items=posts.filter(p=>!p.paid&&(q.mode!=='following'||u.following.includes(p.owner)))
  if(q.mode==='recommended'){
   // Promote relevant authors within the recent timeline, keeping chronological subscriptions.
   const affinity=new Map(recommend(u,true).map(({x,match})=>[x.id,Math.min(match,12)]))
   const priority=new Map(items.map(p=>[p.id,Date.parse(p.createdAt)+((affinity.get(p.owner)||0)+
    Math.min(24,12*relevant([p.text,p.fold?.title,p.article?.title].join(' ')).length))*3600000]))
   items.sort((a,b)=>priority.get(b.id)-priority.get(a.id))
  }
  if(!pro){
   const ads=posts.filter(p=>p.paid&&premium(find(p.owner)))
   ads.forEach((ad,i)=>items.splice(2+i*10,0,ad))
  }
  return page(items.map(dto))
 }
 if(area==='search')return {bots:botList(),people:list.map(person),posts:posts.filter(p=>matches(p.text)).map(dto),following:u.following}
 if(area==='activity'){
 const visibleIds=new Set(posts.map(p=>p.id))
 const items=s.activity.filter(x=>x.owner===me).map(x=>x.postId&&!visibleIds.has(x.postId)?{...x,postText:'',postMedia:null}:x)
 if(id==='read')items.forEach(x=>x.read=true)
 return {...page(items),unread:items.filter(x=>!x.read).length}
 }
 if(area==='views'&&add){
  if(!Array.isArray(b.postIds)||b.postIds.length>50)fail(400)
  for(const p of posts)if(b.postIds.includes(p.id)&&p.owner!==me){
   if(p.paid&&(b.postIds.length!==1||!bill(p)))continue
   toggle(p.views,me,true)
   count(p.owner,'posts')
  }
  return ok
 }
 if(area==='history')return page(posts.filter(p=>p[q.kind==='liked'?'likes':'bookmarks'].includes(me)).map(p=>({postId:p.id,at:p.createdAt,post:dto(p)})))
 const commentDto=({hearts=[],...c})=>({...c,mine:c.author.id===me,likes:hearts.length,liked:hearts.includes(me)})
 if(area==='comments'){
  const p=posts.find(p=>p.comments.some(c=>c.id===id))||fail()
  const c=p.comments.find(c=>c.id===id)
  if(op==='like'&&(add||del)){
   toggle(c.hearts??=[],me,add)
   return commentDto(c)
  }
  if(!del||op)fail(405)
  if(c.author.id!==me&&p.owner!==me)fail(403)
  p.comments=p.comments.filter(x=>x!==c)
  for(const x of p.comments){
   if(x.rootId===id)x.rootId=null
   if(x.replyTo?.commentId===id)x.replyTo=null
   x.replies=0
  }
  const byId=new Map(p.comments.map(x=>[x.id,x]))
  for(const x of p.comments)if(byId.has(x.rootId))byId.get(x.rootId).replies++
  return ok
 }
 // Only the owning account can look up drafts. Published posts hold a snapshot.
 const myDrafts=()=>s.articles?.[me]||[]
 if(area==='articles'){
  const drafts=myDrafts()
  if(get)return {drafts,published:posts.filter(p=>p.owner===me&&p.article).map(dto)}
  if(del&&id){
   if(!drafts.some(a=>a.id===id))fail(404)
   s.articles[me]=drafts.filter(a=>a.id!==id)
   return ok
  }
  if(!add||!b||typeof b.id!=='string'||!/^[a-z0-9-]{8,50}$/i.test(b.id)||typeof b.title!=='string'||b.title.length>180||
    !Array.isArray(b.blocks)||!b.blocks.length||b.blocks.length>150||JSON.stringify(b).length>300000)fail(400)
  const editing=id&&s.posts.find(p=>p.id===id&&p.owner===me&&p.article?.id===b.id)
  if(id&&!editing)fail(403)
  const old=editing?editing.article:drafts.find(a=>a.id===b.id)
  if((old?.revision||0)!==b.revision)fail(409)
  const media=f=>{
   const file=s.files[f?.id]
   if(!file||s.mediaOwners?.[file.id]!==me||!['image','video'].includes(file.kind))fail(400)
   return file
  }
  const cover=b.cover?media(b.cover):undefined
  if(cover&&cover.kind!=='image')fail(400)
  const blocks=b.blocks.map(o=>{
   if(!o||!['fold','quote','pull','html','media','table','code','math','line','link','post'].includes(o.kind)||typeof o.text!=='string'||typeof o.id!=='string')fail(400)
   if(o.kind==='math'&&!old?.blocks.some(v=>v.kind==='math'&&v.id===o.id&&v.text===o.text))fail(400)
   if(o.kind==='media'&&(!Array.isArray(o.files)||!o.files.length||o.files.length>4))fail(400)
   if(o.kind==='link'&&!/^https?:\/\//i.test(o.text)||o.kind==='post'&&!/^[a-z0-9-]{1,64}$/i.test(o.text))fail(400)
   if(o.kind==='table'&&(!Array.isArray(o.cells)||!o.cells.length||o.cells.length>10||
    o.cells.some(r=>!Array.isArray(r)||!r.length||r.length>10||r.length!==o.cells[0].length||r.some(c=>typeof c!=='string'))))fail(400)
   if(o.kind==='code'&&o.language!=null&&(typeof o.language!=='string'||!/^[a-z]{1,20}$/.test(o.language)))fail(400)
   if(o.kind==='fold'){
    if(typeof o.heading!=='string'||o.heading.length>140)fail(400)
    return {id:o.id,kind:o.kind,text:o.text,heading:o.heading}
   }
   if(o.kind==='quote'||o.kind==='pull'){
    if(o.author!=null&&(typeof o.author!=='string'||o.author.length>140)||o.accent!=null&&(typeof o.accent!=='string'||!/^#[a-f0-9]{6}$/i.test(o.accent)))fail(400)
    return {id:o.id,kind:o.kind,text:o.text,author:o.author,accent:o.accent}
   }
   return {cells:o.kind==='table'?o.cells:undefined,language:o.kind==='code'?o.language:undefined,id:o.id,kind:o.kind,text:o.text,files:o.kind==='media'?o.files.map(media):undefined}
  })
  const article={id:b.id,title:b.title,blocks,cover,updatedAt:now(),revision:b.revision+1}
  if(articleLength(article)>maxText)fail(413)
  if(editing){
   if(!article.title.trim()||!blocks.some(o=>o.kind==='media'||o.cells?.some(r=>r.some(v=>v.trim()))||o.kind!=='line'&&o.text.replace(/<[^>]*>|&nbsp;/g,'').trim()))fail(400)
   editing.article=article;editing.editedAt=now()
   return article
  }
  s.articles??={}
  s.articles[me]=[article,...drafts.filter(a=>a.id!==b.id)]
  return article
 }
 if(area==='posts'&&op!=='share'){
 if(!id&&add){const p=post(me,b.text||'',files([...(b.mediaIds||[]),...(b.fileIds||[])]));
  if(b.paid&&!pro)fail(403)
  p.fold=validateFold(p.text,b.fold)
  checkBatch(p.media)
  p.ai=b.ai===true; p.paid=b.paid===true
  if(b.publishAt!=null){
   if(!Number.isSafeInteger(b.publishAt)||b.publishAt<=Date.now()||b.publishAt>8640000000000000)fail(400)
   p.createdAt=new Date(b.publishAt).toISOString()
  }
  if(b.poll){
   if(typeof p.text!=='string'||!p.text.trim())fail(400)
   p.poll=makePoll(b.poll,p.createdAt)
  }
  if(b.articleId!=null){
   const article=myDrafts().find(a=>a.id===b.articleId)||fail(404)
   if(article.revision!==b.articleRevision)fail(409)
   if(!article.title.trim()||!article.blocks.some(o=>o.kind==='media'||o.cells?.some(r=>r.some(v=>v.trim()))||o.kind!=='line'&&o.text.replace(/<[^>]*>|&nbsp;/g,'').trim()))fail(400)
   if(articleLength(article)>maxText)fail(413)
   p.article=article
   s.articles[me]=myDrafts().filter(a=>a!==article)
  }
  if(p.paid)launch(p,'post')
  if(b.publishAt)(s.queue??=[]).push(p)
  else {s.posts.unshift(p);mentions(p.text,{post:p})}
  return dto(p)
 }
 const p=posts.find(x=>x.id===id)||fail()
 if(op==='click'&&add&&p.paid&&me!==p.owner){
  const source=find(p.owner).campaigns?.find(c=>c.id===id)||fail()
  if(!can(find(p.owner),'profile'))fail(403)
  source.clicks=(source.clicks||0)+1
  toggle(source.visitors??=[],me,true)
  ;(u.referrals??={})[p.owner]={id,until:Date.now()+day}
  return ok
 }
 if(op==='like'&&me!==p.owner){
  const all=find(p.owner).campaigns||[]
  if(del){for(const c of all)if(c.likesByPost?.[id])toggle(c.likesByPost[id],me,false)}
  else if(add&&!p.likes.includes(me)){
   const source=p.paid?all.find(c=>c.id===id):campaign(p.owner)
   if(source)toggle((source.likesByPost??={})[id]??=[],me,true)
  }
 }
 if(op==='vote'&&add)return vote(p.poll)
 if(op==='comments'){
 if(get)return p.comments.map(commentDto).sort((a,b)=>b.likes-a.likes)
 const parent=p.comments.find(c=>c.id===b.replyToId)
 const c={id:uid(),postId:id,author:person(u),text:b.text,createdAt:now(),rootId:parent?.rootId||parent?.id||null,replyTo:parent?{commentId:parent.id,person:parent.author}:null,replies:0}
 if(b.replyToId&&!parent)fail(404)
 if(parent)(p.comments.find(x=>x.id===parent.rootId)||parent).replies++
 p.comments.push(c);count(p.owner,'comments');notify(p.owner,'comment',p);return commentDto(c)
 }
 if(['like','bookmark','repost'].includes(op)){if(add&&!p[op+'s'].includes(me))count(p.owner,op+'s');toggle(p[op+'s'],me,!del);if(!del&&op==='like')notify(p.owner,'like',p)}
 if(op==='hide'||op==='report')toggle(p.hidden,me,true)
 if(!op&&p.owner===me){if(del)s.posts=s.posts.filter(x=>x!==p);else if(!get){p.fold=validateFold(b.text,b.fold===undefined?p.fold:b.fold);p.text=b.text;p.editedAt=now()}}
 return dto(p)
 }
 const joined=s.chats.filter(c=>c.members.includes(me))
 const chats=joined.filter(c=>!c.dismissed?.includes(me))
 const visible=m=>!m.hiddenFor?.includes(me)
 const history=c=>c.messages.filter(visible)
 const msg=m=>{
  const {hiddenFor,reactions={},replyTo,...fields}=m
  return {...fields,...(m.sharedPost?{sharedPost:posts.filter(p=>p.id===m.sharedPost.id).map(dto)[0]||null}:{}),poll:results(m.poll),mine:m.senderId===me,reactions:Object.values(reactions),myReaction:reactions[me],replyTo:replyTo&&visible(replyTo)?msg({...replyTo,replyTo:null}):null}
 }
 const permissions=['invite','edit','ban','tag','delete','pin','promote']
 const allowed=(c,right)=>c.members[0]===me||c.admins?.[me]?.includes(right)
 const group=c=>({
  title:c.title,avatarFileId:c.avatarFileId,members:c.members.map(participant),
  role:c.members[0]===me?'owner':c.admins?.[me]?'admin':'member',
  tags:c.tags||{},restricted:Object.keys(c.restricted||{}),admins:c.admins||{},access:c.access||'link',
  alias:c.alias,approval:!!c.approval,noCopy:!!c.noCopy,
  ...(allowed(c,'invite')?{
   invite:c.invite,extraLinks:c.extraLinks||[],usage:c.usage||{},
   requests:Object.keys(c.requests||{}).filter(i=>s.users.some(x=>x.id===i)).map(i=>person(find(i)))
  }:{}),
  banned:allowed(c,'ban')?(c.banned||[]).map(i=>person(find(i))):[]
 })
 const responder=c=>c.kind==='direct'&&bots().find(t=>t.enabled&&(t.kind==='public'?t.id:t.owner)===c.members.find(i=>i!==me))
 const chat=c=>({assistant:responder(c)?.ai?'ai':responder(c)?'rules':undefined,blocked:readOnly(c),typing:c.members.filter(i=>i!==me&&c.typing?.[i]>Date.now()).map(i=>person(find(i)).name),
 theme:c.themes?.[me]||c.groupTheme,privacy:shielded(c),myShield:!!c.shields?.[me]&&pro,ttl:c.ttl||0,id:c.id,kind:c.kind,
 peer:c.kind==='direct'?participant(c.members.find(i=>i!==me)||me):null,group:c.kind==='group'?group(c):null,
 lastMessage:history(c).length?msg(history(c)[0]):null,lastMessageAt:history(c)[0]?.createdAt||c.createdAt,unread:history(c).filter(m=>m.senderId!==me&&m.createdAt>(c.read[me]||'')).length,pinnedPosition:c.pins[me]<(pro?10:5)?c.pins[me]??null:null,peerReadAt:c.read[c.members.find(i=>i!==me)]||null,muted:c.muted[me]===true||c.muted[me]>Date.now(),muteUntil:typeof c.muted[me]==='number'?c.muted[me]:0,pins:c.starred.filter(visible).map(msg),canPin:c.kind==='direct'||allowed(c,'pin'),canModerate:c.kind==='group'&&allowed(c,'delete'),canDeleteForAll:c.kind==='direct'||c.members[0]===me})
 function event(c,text){
  c.messages.unshift({id:uid(),conversationId:c.id,senderId:me,kind:'text',text,files:[],createdAt:now(),service:true})
 }
 const added=(c,ids)=>{if(ids.length)event(c,person(u).name+' добавил(а) в беседу '+ids.map(i=>person(find(i)).name).join(', '))}

 function create(members,title){
 const c={id:uid(),kind:title?'group':'direct',invite:title?uid():undefined,title,avatarFileId:b.avatarFileId||null,members:[...new Set([me,...members])],messages:[],read:{},muted:{},pins:{},starred:[],createdAt:now()}
 s.chats.unshift(c);return c
 }
 const direct=i=>{
  if(!can(find(i),'messages')||find(i).botOwner&&!publicBot(find(i)))fail(403)
  const c=joined.find(c=>c.kind==='direct'&&c.members.includes(i))||create([i])
  if(c.dismissed)c.dismissed=c.dismissed.filter(x=>x!==me)
  return c
 }
 const limited=c=>readOnly(c)||c.kind==='group'&&c.members[0]!==me&&!!c.restricted?.[me]
 function send(c,v){
 if(limited(c))fail(403)
 for(const id of v.fileIds||[]){
  if(!s.drafts?.[id])continue
  if(s.drafts[id].owner!==me)fail(403)
  delete s.drafts[id]
 }
 c.dismissed=[]
 const m={id:uid(),conversationId:c.id,senderId:me,text:v.text||'',kind:v.kind||'text',files:files(v.fileIds),createdAt:now(),durationMs:v.durationMs||null,replyTo:history(c).find(m=>m.id===v.replyToId)||null,...(v.sharedPost?{sharedPost:v.sharedPost}:{}),...(c.ttl?{expiresAt:Date.now()+c.ttl*1000}:{})}
 if(v.location!==undefined){
  const point=mapPoint(v.location),{mode,label}=v.location
  if(!['pin','gps','live'].includes(mode)||typeof label!=='string'||label.length>160||m.kind!=='text'||m.files.length||v.tasks||v.poll||v.sharedPost)fail(400)
  m.text=mode==='pin'?(label.trim()||'Точка на карте'):mode==='gps'?'Геопозиция':'Трансляция геопозиции'
  m.location={...point,mode,label:m.text,updatedAt:Date.now()}
  if(mode==='live'){
   m.expiresAt=Math.min(m.expiresAt||Infinity,Date.now()+900000)
   m.location.until=m.expiresAt
  }
 }
 checkBatch(m.files)
 if(v.tasks!==undefined){
  if(!pro)fail(403)
  if(typeof m.text!=='string'||!m.text.trim()||m.text.length>100||!Array.isArray(v.tasks)||!v.tasks.length||v.tasks.length>30||v.tasks.some(t=>typeof t!=='string'||!t.trim()||t.length>180))fail(400)
  m.tasks=v.tasks.map(text=>({text:text.trim(),done:false}))
 }
 if(v.poll){
  if(c.kind!=='group')fail(403)
  if(typeof m.text!=='string'||!m.text.trim()||m.text.length>500)fail(400)
  m.poll=makePoll(v.poll,m.createdAt)
 }
 if(m.replyTo)m.replyTo={...m.replyTo,replyTo:null,location:undefined}
 if(c.typing)delete c.typing[me]
 remember(c);c.messages.unshift(m);mentions(m.text,{chat:c});return msg(m)
 }
 if(area==='gift'&&add){
  const chat=chats.find(c=>c.id===id&&c.kind==='direct')||fail()
  const recipient=find(chat.members.find(i=>i!==me))
  if(recipient.botOwner||limited(chat)||!can(recipient,'messages'))fail(403)
  if(!['month','year'].includes(b.plan)||typeof b.key!=='string'||!/^[a-f0-9-]{36}$/.test(b.key))fail(400)
  const receipts=u.gifts??={}
  if(receipts[b.key])return receipts[b.key]
  const until=extendMonth(Math.max(Date.now(),recipient.subscription?.until||0),b.plan==='year'?12:1)
  recipient.subscription={plan:b.plan,until}
  const message=send(chat,{text:'🎁 Match Premium в подарок на '+(b.plan==='year'?'год':'месяц')})
  chat.messages[0].gift={plan:b.plan,until}
  return receipts[b.key]={id:message.id,until}
 }
 if(area==='posts'&&op==='share'){const p=posts.find(x=>x.id===id)||fail();for(const i of b.userIds)send(direct(i),{...b,sharedPost:dto(p)});p.shares+=b.userIds.length;return ok}
 if(area==='groups'&&!id&&add){
  if(!Array.isArray(b.memberIds)||b.memberIds.length>49||typeof b.title!=='string'||!b.title.trim()||b.title.length>100)fail(400)
  for(const i of b.memberIds)if(find(i).botOwner||!can(find(i),'messages'))fail(403)
  const room=create(b.memberIds,b.title.trim())
  added(room,room.members.slice(1))
  return chat(room)
 }
 if(area==='groups'&&id==='discover'&&get)return s.chats.filter(c=>c.kind==='group'&&c.access==='open'&&c.members.length&&!c.members.includes(me)&&!c.banned?.includes(me)&&matches(c.title+' '+(c.alias||''))).map(c=>({id:c.id,title:c.title,count:c.members.length}))
 if(area==='groups'&&id==='join'&&add){
  const c=s.chats.find(c=>c.kind==='group'&&c.members.length&&((typeof b.invite==='string'&&b.invite&&(c.invite===b.invite||c.extraLinks?.includes(b.invite)))||
   (c.access==='open'&&(b.id===c.id||(c.alias&&c.alias===key(b.invite))))))||fail(404)
  if(c.banned?.includes(me))fail(403)
  if(!c.members.includes(me)){
   if(c.members.length>=50)fail(409)
   const token=c.invite===b.invite||c.extraLinks?.includes(b.invite)?b.invite:null
   if(c.approval){c.requests??={};c.requests[me]=token;return {pending:true}}
   c.members.push(me);event(c,person(u).name+' вступил(а) в беседу')
   if(c.requests)delete c.requests[me]
   if(token){c.usage??={};c.usage[token]=(c.usage[token]||0)+1}
  }
  return chat(c)
 }
 if(area==='messages'&&id==='forward'&&add){
  const unique=ids=>Array.isArray(ids)&&ids.length&&ids.length<=100?[...new Set(ids)]:fail(400)
  const originals=unique(b.messageIds).map(mid=>{
   const source=chats.find(c=>c.messages.some(m=>m.id===mid&&!m.hiddenFor?.includes(me)))||fail(404)
   const m=source.messages.find(m=>m.id===mid)
   if(source.noCopy||shielded(source)||m.service||m.expiresAt)fail(403)
   const author=m.forwardedFrom||person(find(m.senderId))
   return {m,author}
  }).sort((a,b)=>a.m.createdAt.localeCompare(b.m.createdAt))
  const targets=unique(b.conversationIds).map(cid=>{
   const c=chats.find(c=>c.id===cid)||fail(403)
   if(c.kind==='direct'&&(originals.some(x=>x.m.poll)||c.members.some(i=>i!==me&&!can(find(i),'messages'))))fail(403)
   return c
  })
  for(const c of targets)for(const {m,author} of originals){
   send(c,{text:m.text,kind:m.kind,durationMs:m.durationMs,fileIds:m.files.map(f=>f.id),sharedPost:m.sharedPost})
   const copy=c.messages[0]
   copy.forwardedFrom={id:author.id,name:author.name,avatarVersion:author.avatarVersion}
   if(m.location)copy.location=structuredClone(m.location)
   if(m.tasks)copy.tasks=structuredClone(m.tasks)
   if(m.poll)copy.poll=structuredClone(m.poll)
   if(m.notesCard)copy.notesCard=m.notesCard
  }
  return {ok:true,sent:targets.length*originals.length}
 }
 if(area==='messages'){
 if(del||id==='delete'){
  const ids=new Set(del?[id]:b.ids)
  const both=del||b.scope==='all'
  if(!del&&!['all','me'].includes(b.scope))fail(400)
  let deleted=0
  for(const c of chats){
   const targets=new Set(c.messages.filter(m=>ids.has(m.id)&&visible(m)&&(!both||m.senderId===me||m.service||(c.kind==='group'&&allowed(c,'delete')))).map(m=>m.id))
   if(!targets.size)continue
   deleted+=targets.size
   const keep=m=>{
    if(targets.has(m.replyTo?.id)){
     if(both)m.replyTo=null
     else m.replyTo={...m.replyTo,hiddenFor:[...(m.replyTo.hiddenFor||[]),me]}
    }
    if(!targets.has(m.id))return true
    if(both)return false
    m.hiddenFor=[...(m.hiddenFor||[]),me]
    return true
   }
   c.messages=c.messages.filter(keep);c.starred=c.starred.filter(keep)
  }
  if(!deleted)fail(403)
  return {ok:true,deleted}
 }
 for(const c of chats){
  const m=history(c).find(x=>x.id===id)
  if(!m||m.service)continue
  if(method==='PATCH'&&m.senderId===me){if(limited(c))fail(403);m.text=b.text;m.editedAt=now();return msg(m)}
  if(op==='reaction'&&add){
   if(limited(c))fail(403)
   if(!['match',...'🔥👍👏😂😮😢😍😁🤩🤯🤔😱🤬🥰🥳😎🤝🙏💯🎉😴🤣🤗🤨🙈😇😏💋🤓🤪🫡🥹🫶👌👎🤡💔💜✨⚡🍓🏆🤷🕊🐳🌚🍾💅🗿👀😐😈😨🥱🤮🆒🍌💩🎄🎁💘😘🤷😅😡🥲👋😬🤭🫠','❤️','❤️‍🔥','☃️','🤷‍♀️'].includes(b.emoji))fail(400)
   m.reactions??={}
   if(b.remove){if(m.reactions[me]===b.emoji)delete m.reactions[me]}
   else if(!b.ensure&&m.reactions[me]===b.emoji)delete m.reactions[me]
   else m.reactions[me]=b.emoji
   return ok
  }
 }
 return ok
 }
 if(area==='chats'||area==='groups'){
 if(!id)return chats.map(chat).sort((a,b)=>b.lastMessageAt.localeCompare(a.lastMessageAt))
 if(id==='direct')return chat(direct(b.userId))
 if(id==='pins'){if(!Array.isArray(b.conversationIds)||b.conversationIds.length>(pro?10:5))fail(403);for(const c of chats){const i=b.conversationIds.indexOf(c.id);c.pins[me]=i<0?null:i}return chats.map(chat).sort((a,b)=>b.lastMessageAt.localeCompare(a.lastMessageAt))}
 if(id==='search')return {chats:chats.map(chat).filter(c=>matches(c.peer?.name||c.group?.title||'')),messages:chats.flatMap(c=>history(c).filter(m=>matches(m.text)).map(m=>({chat:chat(c),message:msg(m)})))}
 const c=chats.find(x=>x.id===id)||fail()
 if(area==='chats'&&op==='location'&&add){
  const m=c.messages.find(x=>x.id===more&&x.senderId===me&&x.location?.mode==='live')||fail()
  if(b.stop===true){
   c.messages=c.messages.filter(x=>x.id!==more)
   c.starred=c.starred.filter(x=>x.id!==more)
   return ok
  }
  if(limited(c)||!visible(m)||Date.now()>=m.expiresAt)fail(403)
  Object.assign(m.location,mapPoint(b),{updatedAt:Date.now()})
  for(const pin of c.starred)if(pin.id===m.id)pin.location=m.location
  return ok
 }
 if(op==='typing'&&add){
  c.typing??={}
  c.typing[me]=b.active&&!limited(c)?Date.now()+4700:0
  return ok
 }
 if(area==='groups'&&c.kind!=='group')fail(400)
 if(c.kind==='group'&&op==='manage'&&add){
  const owner=c.members[0],target=b.userId
  const requireRight=r=>{if(!allowed(c,r))fail(403)}
  c.admins??={};c.banned??=[];c.tags??={};c.restricted??={}
  const manageable=c.members.includes(target)&&target!==owner&&target!==me&&(me===owner||!c.admins[target])
  switch(b.action){
   case 'access':
    if(me!==owner||!['open','link'].includes(b.value))fail(403)
    if(b.value==='open'&&b.alias){
     const alias=key(b.alias)
     if(!/^[a-z][a-z0-9_]{3,27}$/.test(alias))fail(400)
     if(s.chats.some(other=>other!==c&&other.alias===alias&&other.members.length))fail(409)
     c.alias=alias
    }else delete c.alias
    if(typeof b.approval==='boolean')c.approval=b.approval
    if(typeof b.noCopy==='boolean')c.noCopy=b.noCopy
    c.access=b.value
    break
   case 'request':{
    requireRight('invite')
    if(!Object.hasOwn(c.requests||{},target))fail(404)
    const token=c.requests[target]
    if(b.accept===true&&!c.members.includes(target)){
     if(c.members.length>=50||c.banned.includes(target))fail(403)
     find(target)
     c.members.push(target);event(c,person(find(target)).name+' вступил(а) в беседу по заявке')
     if(token){c.usage??={};c.usage[token]=(c.usage[token]||0)+1}
    }
    delete c.requests[target]
    break
   }
   case 'extra':
    requireRight('invite')
    c.extraLinks??=[]
    if(c.extraLinks.length>=20)fail(409)
    c.extraLinks.push(uid())
    break
   case 'revoke':
    requireRight('invite')
    if(!c.extraLinks?.includes(b.token))fail(404)
    c.extraLinks=c.extraLinks.filter(x=>x!==b.token)
    if(c.usage)delete c.usage[b.token]
    for(const i in c.requests)if(c.requests[i]===b.token)delete c.requests[i]
    break
   case 'invite':
    requireRight('invite')
    if(c.usage)delete c.usage[c.invite]
    for(const i in c.requests)if(c.requests[i]===c.invite)delete c.requests[i]
    c.invite=uid()
    break
   case 'addMany':{
    requireRight('invite')
    if(!Array.isArray(b.ids)||!b.ids.length||b.ids.length>49)fail(400)
    const ids=[...new Set(b.ids)].filter(i=>!c.members.includes(i))
    if(c.members.length+ids.length>50)fail(409)
    for(const i of ids){
     if(find(i).botOwner||c.banned.includes(i)||!can(find(i),'messages'))fail(403)
     if(c.requests)delete c.requests[i]
    }
    c.members.push(...ids);added(c,ids)
    break
   }
   case 'add':
    requireRight('invite')
    if(find(target).botOwner||c.banned.includes(target)||!can(find(target),'messages'))fail(403)
    if(c.requests)delete c.requests[target]
    if(!c.members.includes(target)){if(c.members.length>=50)fail(409);c.members.push(target);added(c,[target])}
    break
   case 'rights': {
    requireRight('promote')
    if(!manageable||!Array.isArray(b.rights)||b.rights.some(r=>!permissions.includes(r)||!allowed(c,r)))fail(403)
    const rights=permissions.filter(r=>b.rights.includes(r))
    if(rights.length){c.admins[target]=rights;delete c.restricted[target]}
    else delete c.admins[target]
    break
   }
   case 'tag':
    requireRight('tag')
    if(!c.members.includes(target)||(target===owner&&me!==owner))fail(403)
    if(typeof b.value!=='string'||b.value.length>20)fail(400)
    if(b.value.trim())c.tags[target]=b.value.trim()
    else delete c.tags[target]
    break
   case 'restrict':
    requireRight('ban')
    if(!manageable||c.admins[target]||typeof b.value!=='boolean')fail(403)
    if(b.value){c.restricted[target]=true;if(c.typing)delete c.typing[target]}
    else delete c.restricted[target]
    break
   case 'remove':
   case 'ban':
    requireRight('ban')
    if(!manageable)fail(403)
    if(b.action==='ban')c.banned.push(target)
    event(c,person(u).name+' исключил(а) из беседы '+person(find(target)).name)
    c.members=c.members.filter(i=>i!==target)
    delete c.admins[target];delete c.pins[target];delete c.tags[target];delete c.restricted[target]
    break
   case 'unban':
    requireRight('ban')
    c.banned=c.banned.filter(i=>i!==target)
    break
   case 'theme':
    requireRight('edit')
    if(!['plain','orbit','ice','dusk','mint'].includes(b.value))fail(400)
    c.groupTheme={id:b.value}
    c.themes={}
    break
   default:fail(400)
  }
  return chat(c)
 }
 if(op==='appearance'&&add){
 if(limited(c))fail(403)
 if(c.kind==='group'&&!allowed(c,'edit')&&(b.ttl!==undefined||b.privacy!==undefined))fail(403)
 const event=(text,data={})=>c.messages.unshift({id:uid(),conversationId:c.id,senderId:me,text,kind:'text',files:[],createdAt:now(),service:true,...data})
 c.themes??={};c.privacy??={}
 if(typeof b.privacy==='boolean'){if(!pro)fail(403);c.shields??={};c.shields[me]=b.privacy}
 if([0,10,60,3600,86400,604800].includes(b.ttl)){
 c.ttl=b.ttl
 event(u.firstName+(b.ttl?' · автоудаление через '+b.ttl+' с':' · автоудаление выключено'))
 }
 if(b.theme){
 const {id,file}=b.theme
 if(!['plain','orbit','ice','dusk','mint','photo'].includes(id))fail(400)
 if(id==='photo'&&(!(typeof file==='string')||s.files[file]?.kind!=='image'))fail(400)
 const theme=id==='photo'?{id,file}:{id}
 c.themes[me]=theme
 event(u.firstName+' меняет фон чата',{offer:theme})
 }
 if(b.accept){
 const m=c.messages.find(m=>m.id===b.accept&&m.offer&&m.senderId!==me&&!m.accepted)||fail(409)
 c.themes[me]=m.offer
 m.accepted=true
 event(u.firstName+' установил(а) ваши обои',{acceptedOffer:true})
 }
 return chat(c)
 }
 if(op==='vote'&&add){
  if(c.kind!=='group'||limited(c))fail(403)
  return vote(history(c).find(m=>m.id===more)?.poll)
 }
 if(op==='tasks'&&add){
  if(limited(c))fail(403)
  const m=history(c).find(m=>m.id===more)||fail()
  if(!Number.isInteger(b.index)||!m.tasks?.[b.index]||typeof b.done!=='boolean')fail(400)
  m.tasks[b.index].done=b.done
  for(const pin of c.starred)if(pin.id===m.id)pin.tasks=m.tasks
  return msg(m)
 }
 if(op==='messages'){
  if(!add)return page(history(c).map(msg))
  const result=send(c,b)
  const peer=c.kind==='direct'&&c.members.find(i=>i!==me)
  const bot=responder(c)
  if(bot&&typeof b.text==='string'&&b.text.trim()){
   const input=b.text.trim().slice(0,4000)
   let reply=bot.rules.find(x=>x.trigger.toLowerCase().split('|').some(k=>k.trim()&&input.toLowerCase().includes(k.trim())))?.reply
   if(!reply&&bot.ai&&!shielded(c)){
    const minute=Math.floor(Date.now()/60000)
    if(bot.minute!==minute){bot.minute=minute;bot.calls=0}
    if(++bot.calls<=20){
     const cache=bot.id+':'+bot.model+':'+bot.secret+':'+bot.prompt
     if(!answers.has(cache)){
      let answer=''
      try{
       const secret=await vault.read(bot.secret)
       if(!secret)throw Error('Missing provider configuration')
       const response=await fetch('https://openrouter.ai/api/v1/chat/completions',{method:'POST',redirect:'error',
        headers:{Authorization:'Bearer '+secret,'Content-Type':'application/json'},
        body:JSON.stringify({model:bot.model,max_tokens:400,messages:[{role:'system',content:bot.prompt},{role:'user',content:input}]}),
        signal:AbortSignal.timeout(10000)})
       if(response.ok){
        const value=(await response.json()).choices?.[0]?.message?.content
        if(typeof value==='string')answer=value.trim().slice(0,2000)
       }
      }catch{}
      answers.set(cache,answer)
     }
     reply=answers.get(cache)
    }
   }
   c.messages.unshift({id:uid(),conversationId:c.id,senderId:peer,kind:'text',automated:true,text:reply||bot.fallback,files:[],createdAt:new Date(Date.parse(result.createdAt)+1).toISOString(),expiresAt:result.expiresAt})
  }
  return result
 }
 if(op==='media'||op==='search')return page(history(c).filter(m=>op==='media'?m.kind!=='circle'&&m.files.length:matches(m.text)).map(msg))
 if(op==='read')c.read[me]=now()
 if(op==='clear'||op==='delete'){
  if(!add||!['me','all'].includes(b.scope))fail(400)
  if(b.scope==='all'&&c.kind==='group'&&c.members[0]!==me)fail(403)
  if(op==='delete'&&b.scope==='all'){
   remember(c)
   s.chats=s.chats.filter(item=>item.id!==c.id)
   return ok
  }
  if(b.scope==='me'){
   for(const m of [...c.messages,...c.starred]){
    if(visible(m))m.hiddenFor=[...(m.hiddenFor||[]),me]
    if(m.replyTo&&visible(m.replyTo))m.replyTo={...m.replyTo,hiddenFor:[...(m.replyTo.hiddenFor||[]),me]}
   }
   c.read[me]=now()
   if(op==='delete'){
    c.dismissed=[...(c.dismissed||[]),me]
    delete c.pins[me]
    if(c.typing)delete c.typing[me]
    return ok
   }
  }else{c.messages=[];c.starred=[]}
  return chat(c)
 }
 if(op==='leave'){
  if(!add||c.kind!=='group')fail(405)
  event(c,person(u).name+' вышел(ла) из беседы')
  c.members=c.members.filter(i=>i!==me)
  if(c.tags)delete c.tags[me]
  if(c.restricted)delete c.restricted[c.members[0]]
  if(c.admins){delete c.admins[me];delete c.admins[c.members[0]]}
  delete c.pins[me]
  return ok
 }
 const announce=text=>{
  c.messages.unshift({id:uid(),conversationId:c.id,senderId:me,kind:'text',text,files:[],createdAt:now(),service:true})
 }
 if(op==='pins'){
  if(readOnly(c)&&add)fail(403)
  if(c.kind==='group'&&!allowed(c,'pin'))fail(403)
  if(del)c.starred=c.starred.filter(x=>x.id!==more)
  else if(add){
   const m=history(c).find(x=>x.id===b.messageId)||fail()
   if(!c.starred.some(x=>x.id===m.id)){
    c.starred.unshift({...m,pinnedAt:now()})
    announce(u.firstName+' закрепил(а) сообщение')
   }
  }
 }
 if(typeof b.muted==='boolean')c.muted[me]=b.muted&&[3600,28800,86400].includes(b.seconds)?Date.now()+b.seconds*1000:b.muted
 if(c.kind==='group'&&method==='PATCH'&&(b.title!==undefined||b.avatarFileId!==undefined)){
  if(!allowed(c,'edit'))fail(403)
  if(b.title!==undefined){
   if(typeof b.title!=='string'||!b.title.trim()||b.title.length>100)fail(400)
   if(c.title!==b.title.trim()){
    c.title=b.title.trim()
    announce(u.firstName+' изменил(а) название беседы на «'+c.title+'»')
   }
  }
  if(b.avatarFileId!==undefined){
   if(b.avatarFileId!==null&&s.files[b.avatarFileId]?.kind!=='image')fail(400)
   if(c.avatarFileId!==b.avatarFileId){
    c.avatarFileId=b.avatarFileId
    announce(u.firstName+' изменил(а) фото беседы')
   }
  }
 }
 return chat(c)
 }
 if(area==='stories'){
 const story=({viewTimes,...x})=>({...x,owner:person(find(x.owner)),seen:x.views.includes(me),mine:x.owner===me,views:x.owner!==me||x.expiresAt<=now()&&!pro?0:x.views.length,archived:x.expiresAt<=now(),myReaction:x.reactions[me],reactions:x.owner===me?Object.keys(x.reactions).length:0})
 if(id==='archive')return s.stories.filter(x=>x.owner===me&&x.expiresAt<=now()).map(story)
 if(!id&&get){
  const live=s.stories.filter(x=>x.expiresAt>now()&&can(find(x.owner),'posts'))
  const groups=s.users.map(a=>{
   const stories=live.filter(x=>x.owner===a.id&&(!x.ad||a.id===me)).map(story)
   return {stories,person:person(a),mine:a.id===me,seen:stories.every(x=>x.seen)}
  }).filter(g=>g.stories.length).sort((a,b)=>Number(b.person.premium)-Number(a.person.premium))
  if(!pro){
   const ads=live.filter(x=>x.ad&&eligible(x))
   if(ads.length){
    let count=0
    for(const g of groups)g.stories=g.stories.flatMap(x=>++count%9?[x]:[x,story(ads[(count/9-1)%ads.length])])
   }
  }
  return groups
 }
 if(!id&&add){
 const file=s.files[b.fileId],overlay=b.overlayId?s.files[b.overlayId]:null
 if(!['image','video'].includes(file?.kind)||s.drafts?.[b.fileId])fail(400)
 if(b.overlayId&&(overlay?.kind!=='image'||s.drafts?.[b.overlayId]))fail(400)
 const caption=typeof b.caption==='string'?b.caption.trim().slice(0,260):''
 const hours=b.hours??24
 if(!pro&&(hours!==24||b.link||b.ad))fail(403)
 if(!Number.isInteger(hours)||hours<6||hours>48)fail(400)
 let link=''
 if(b.link){
  try{const url=new URL(b.link);if(!['http:','https:'].includes(url.protocol)||url.href.length>2000)fail(400);link=url.href}catch{fail(400)}
 }
 function transform(p){
  const keyBounds={x:[0,1080],y:[0,1920],w:[1,60000],h:[1,60000],angle:[-3600,3600],brightness:[0,200],contrast:[0,200],saturation:[0,200]}
  const fields={}
  for(const [k,[min,max]] of Object.entries(keyBounds)){
   if(!Number.isFinite(p?.[k])||p[k]<min||p[k]>max)fail(400)
   fields[k]=p[k]
  }
  return fields
 }
 const base=b.base?transform(b.base):undefined
 if(b.layers&&(!Array.isArray(b.layers)||b.layers.length>6))fail(400)
 const layers=(b.layers||[]).map(o=>{
  const file=s.files[o.fileId]
  if(!['image','video'].includes(file?.kind)||s.mediaOwners?.[file.id]!==me)fail(400)
  return {...transform(o),file}
 })
 checkBatch([file,overlay,...layers.map(l=>l.file)].filter(Boolean))
 const clipMs=Number.isFinite(b.clipMs)?Math.max(5000,Math.min(120000,b.clipMs)):5000
 const x={base,layers,clipMs,id:uid(),owner:me,hours,link,ad:b.ad===true,file,overlay,caption,studio:b.studio===true,kind:file.kind==='video'?'video':'photo',createdAt:now(),expiresAt:new Date(Date.now()+hours*3600000).toISOString(),views:[],reactions:{}};if(x.ad)launch(x,'story');s.stories.unshift(x);mentions(caption+" "+String(b.labelText||"").slice(0,4000),{story:x});return story(x)}
 const x=s.stories.find(x=>x.id===id)||fail()
 if(x.owner!==me&&(x.expiresAt<=now()||!can(find(x.owner),'posts')||x.ad&&!eligible(x)))fail(404)
 if(del&&x.owner===me)s.stories=s.stories.filter(i=>i!==x)
 if(op==='view'&&add&&x.owner!==me){if(x.ad&&!bill(x))return ok;count(x.owner,'stories');toggle(x.views,me,true);x.viewTimes??={};x.viewTimes[me]=now()}
 if(op==='viewers'&&(x.owner!==me||!pro&&x.expiresAt<=now()))fail(403)
 if(op==='viewers')return x.views.map(i=>({person:person(find(i)),viewedAt:x.viewTimes?.[i]||x.createdAt,reaction:x.reactions[i]}))
 if(op==='react')x.reactions[me]=b.reaction
 if(op==='reply'){const c=direct(x.owner);return {chatId:c.id,message:send(c,b)}}
 return ok
 }
 fail()
}
export default {async fetch(req,env){
try{
 const url=new URL(req.url),h=req.headers,method=req.method
 if(!url.pathname.startsWith('/api/vibex/')){
 const p=url.pathname==='/'||url.pathname.startsWith('/u/')?'/index.html':url.pathname
 if(!Object.hasOwn(assets,p))fail()
 const type={woff2:'font/woff2',woff:'font/woff',js:'text/javascript',html:'text/html; charset=utf-8',css:'text/css',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',webmanifest:'application/manifest+json'}[p.split('.').pop()]
 return new Response(Uint8Array.from(atob(assets[p]),x=>x.charCodeAt(0)),{headers:{'Content-Type':type,'Cache-Control':p.startsWith('/assets/')?'private,max-age=86400':'no-cache'}})
 }
 const answers=new Map()
 const store=env.BUCKET, path=url.pathname.slice(11), q=Object.fromEntries(url.searchParams)
 const browser=h.get('cookie')?.match(/(?:^|; *)match_demo=([a-f0-9-]{36})/)?.[1]||uid()
 const ct=h.get('content-type')||''
 let b={}
 if(ct.includes('json'))b=await req.json()
 if(ct.includes('octet-stream')){
 if(!(path==='files'&&method==='POST'||['profile/avatar','profile/cover'].includes(path)&&method==='PUT'&&q.part===undefined))fail(400)
 const state=await (await store.get('demo.json'))?.json()
 const session=state?.sessions.find(x=>x.browser===browser&&x.sessionId===h.get('x-vibex-session')&&Date.parse(x.expiresAt)>Date.now())||fail(403)
 const owner=state.users.find(x=>x.id===session.profileId)||fail(403)
 const length=Number(h.get('content-length'))
 if(length>50000000)fail(413)
 const bytes=length>0&&req.body?req.body:await req.arrayBuffer()
 let size=bytes.byteLength??length
 if(!size||size>50000000)fail(413)
 const filename=decodeURIComponent(h.get('x-file-name')||'image.jpeg'),ext=filename.split('.').pop().toLowerCase()
 const mimeType=({jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',png:'image/png',gif:'image/gif',mp4:'video/mp4',mov:'video/quicktime',webm:q.purpose==='voice'?'audio/webm':'video/webm',mp3:'audio/mpeg',m4a:'audio/mp4',ogg:'audio/ogg'})[ext]||'application/octet-stream'
 b={id:uid(),filename,size,mimeType,kind:mimeType.startsWith('application')?'file':mimeType.split('/')[0]}
 if(q.part!==undefined){
  // Random storage keys for each part keep retries isolated from published files.
  const index=Number(q.part),total=Number(q.total),unit=16*1024**2
  if(!Number.isSafeInteger(total)||total<1||total>maxBytes(owner))fail(413)
  if(!Number.isInteger(index)||index<0||size!==Math.min(unit,total-index*unit)||!/^\w{32}$/.test(q.upload))fail(400)
  const key='files/stage-'+owner.id+'-'+q.upload
  const stage=index===0?{total,parts:[]}:await (await store.get(key))?.json()
  if(!stage||stage.total!==total||stage.parts.length!==index)fail(409)
  const part=uid()
  await store.put('files/'+part,bytes,{httpMetadata:{contentType:mimeType}})
  stage.parts.push(part)
  if((index+1)*unit<total){
   await store.put(key,JSON.stringify(stage),{httpMetadata:{contentType:'application/json'}})
   return Response.json({next:index+1})
  }
  await store.delete(key)
  b.size=total
  await store.put('files/'+b.id,JSON.stringify(stage),{httpMetadata:{contentType:'application/x-match-parts'}})
 }else await store.put('files/'+b.id,bytes,{httpMetadata:{contentType:mimeType}})
 }
 for(let n=0;n<6;n++){
 const obj=await store.get('demo.json'),old=obj?await obj.json():null
 const s=old?.schema===2?old:seed()
 const dirty=prune(s)||s!==old
 const before=s.sessions.find(x=>x.browser===browser&&x.sessionId===h.get("x-vibex-session"))?.last
 const queued=s.queue?.length
 const vault={read:async key=>key?.startsWith('bot-key-')?(await (await store.get(key))?.json())?.value:null}
 const result=await api(s,path,method,h,q,b,browser,answers,vault)
 if(result.download){
 const f=await store.get('files/'+result.download);if(!f)fail()
 let body=f.body,type=f.httpMetadata.contentType
 if(type==='application/x-match-parts'){
  type=s.files[result.download]?.mimeType||'application/octet-stream'
  const {parts}=await f.json()
  let i=0
  body=new ReadableStream({async pull(controller){
   if(i===parts.length){controller.close();return}
   const chunk=await store.get('files/'+parts[i++])
   if(!chunk)throw Error('missing upload part')
   controller.enqueue(new Uint8Array(await new Response(chunk.body).arrayBuffer()))
  }})
 }
 return new Response(body,{headers:{'content-type':type,'X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox"}})
 }
 const touched=method==='GET'&&before!==s.sessions.find(x=>x.browser===browser&&x.sessionId===h.get("x-vibex-session"))?.last
 if(vault.write)await store.put(vault.write.id,JSON.stringify({value:vault.write.value}),{httpMetadata:{contentType:'application/json'}})
 if((queued!==s.queue?.length||dirty||touched||(method!=='GET'&&!result.waiting))&&!(await store.put('demo.json',JSON.stringify(s),{onlyIf:obj?{etagMatches:obj.etag}:{etagDoesNotMatch:'*'}}))){
  if(vault.write)await store.delete(vault.write.id)
  continue
 }
 if(vault.remove)await store.delete(vault.remove)
 const headers={'cache-control':'no-store'}
 if(result.failure)fail(result.failure)
 if(method==='DELETE'&&/^files\/uploads\/[a-f0-9]{32}$/.test(path)){
  const key='files/stage-'+s.sessions.find(x=>x.sessionId===h.get('x-vibex-session')).profileId+'-'+path.split('/')[2]
  const stage=await (await store.get(key))?.json()
  if(stage){for(const part of stage.parts)await store.delete('files/'+part);await store.delete(key)}
 }
 if(result.discardDraft){
  const file=await store.get('files/'+result.discardDraft)
  if(file?.httpMetadata?.contentType==='application/x-match-parts')for(const part of (await file.json()).parts)await store.delete('files/'+part)
  await store.delete('files/'+result.discardDraft)
  return Response.json(ok,{headers})
 }
 if((path.startsWith('auth/')&&(result.sessionId||result.ticket))||path==='auth/pair/start'||(path==='auth/pair/claim'&&result.sessionId))headers['set-cookie']='match_demo='+browser+'; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=2592000'
 return Response.json(result,{headers})
 }
 fail(409)
}catch(e){if(e instanceof Response)return e;console.error(e);return Response.json({error:{message:'Match error'}},{status:500})}
}}
