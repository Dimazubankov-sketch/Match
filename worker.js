const shortBio=value=>String(value||'').replace(/\r\n?|[\u2028\u2029]/g,'\n').split('\n').slice(0,5).join('\n').slice(0,180).replace(/[\uD800-\uDBFF]$/,"")
const uid=()=>crypto.randomUUID(), now=()=>new Date().toISOString(), page=items=>({items,next:null}), ok={ok:true}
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
function prune(s){
 let dirty=false
 for(const c of s.chats){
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
function api(s,path,method,h,q,b,browser,country){
 const [area,id,op,more]=path.split('/'),get=method==='GET',del=method==='DELETE',add=method==='POST'
 const find=id=>s.users.find(u=>u.id===id)||fail()
 const matches=t=>t.toLowerCase().includes((q.q||'').toLowerCase().replace(/^@/,''))
 const person=({id,firstName,lastName,handle,address,avatarVersion})=>({id,firstName,lastName,name:(firstName+' '+lastName).trim(),handle,address,avatarVersion})
 const sessions=()=>s.sessions.filter(x=>x.browser===browser&&Date.parse(x.expiresAt)>Date.now()).map(({sessionId,profileId,expiresAt})=>({...person(find(profileId)),sessionId,profileId,expiresAt,own:false}))
 const available=(h,except)=>!s.users.some(x=>x.id!==except&&key(x.handle)===key(h))
 const validate=(raw,except)=>{
 const handle=clean(raw)
 if(!/^[\p{L}\p{N}_.+!-]{1,32}$/u.test(handle))fail(400)
 if(!available(handle,except))fail(409)
 return handle
 }
 if(area==='auth'){
 if(id==='available')return {available:available(q.handle)}
 if(id==='profiles')return sessions()
 if(id==='sign-out'){s.sessions=s.sessions.filter(x=>x.browser!==browser||x.sessionId!==b.sessionId);return ok}
 if(id!=='demo'||!add)fail()
 const [first,...last]=String(b.name||'').trim().slice(0,64).split(/\s+/)
 if(!first||String(b.name).includes('@'))fail(400)
 const u=user(first,validate(b.handle))
 u.lastName=last.join(' ')
 s.users.unshift(u)
 s.sessions.push({sessionId:uid(),profileId:u.id,browser,expiresAt:new Date(Date.now()+2592000000).toISOString()})
 return sessions().at(-1)
 }
 const me=sessions().find(x=>x.sessionId===h.get('x-vibex-session'))?.profileId||fail(403),u=find(me)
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
  return s.users.filter(x=>x.id!==me&&known.has(x.id)&&can(x,'messages')).map(person)
 }
 const profile=x=>({person:person(x),me:x.id===me,bio:shortBio(x.bio),city:x.city,website:x.website,coverVersion:x.coverVersion,posts:s.posts.filter(p=>p.owner===x.id).length,followers:s.users.filter(a=>a.following.includes(x.id)).length,following:x.following.length,followed:u.following.includes(x.id),followsMe:x.following.includes(me),visible:can(x,'profile'),canMessage:can(x,'messages')})
 const notify=(owner,type,p)=>{if(owner!==me)s.activity.unshift({id:uid(),owner,type,actor:person(u),createdAt:now(),read:false,following:find(owner).following.includes(me),postId:p?.id||null,postText:p?.text||'',postMedia:null,chatId:null,chatTitle:null,storyId:null,commentId:null})}
 // Release on the first authenticated read after the selected time.
 const due=(s.queue||[]).filter(p=>Date.parse(p.createdAt)<=Date.now())
 if(due.length){
  s.queue=s.queue.filter(p=>!due.includes(p))
  s.posts.push(...due)
  s.posts.sort((a,b)=>b.createdAt.localeCompare(a.createdAt))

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
  if(p.countries?.length&&!p.countries.includes(country))return "Голосование недоступно для вашего региона"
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
 const posts=s.posts.filter(p=>!p.hidden.includes(me)&&can(find(p.owner),'posts'))
 const dto=p=>({article:p.article,ai:!!p.ai,paid:!!p.paid,poll:results(p.poll),id:p.id,author:person(find(p.owner)),kind:'post',mine:p.owner===me,text:p.text,media:p.media,createdAt:p.createdAt,editedAt:p.editedAt,likes:p.likes.length,liked:p.likes.includes(me),bookmarked:p.bookmarks.includes(me),reposted:p.reposts.includes(me),reposts:p.reposts.length,comments:p.comments.length,views:p.views.length,shares:p.shares})
 const list=s.users.filter(x=>x.id!==me&&can(x,'profile')&&matches(person(x).name+' '+x.address))
 const files=ids=>(ids||[]).map(i=>s.files[i]).filter(Boolean)
 if(area==='me'||area==='activate')return {person:person(u),changeAfter:u.changeAfter,activated:true,settings:u.settings}
 if(area==='settings'){if(!get)for(const k of Object.keys(defaults))Object.assign(u.settings[k],b[k]);return u.settings}
 if(area==='profile'){
 if(method==='PATCH'&&b.handle!==undefined&&clean(b.handle)!==u.handle){
 if(u.changeAfter>Date.now())fail(429)
 u.handle=validate(b.handle,me)
 u.address='@'+u.handle
 u.changeAfter=Date.now()+30*86400000
 for(const a of s.activity)if(a.actor.id===me)a.actor=person(u)
 for(const p of s.posts)for(const cm of p.comments)if(cm.author.id===me)cm.author=person(u)
 }
 if(['avatar','cover'].includes(id)){u[id]=del?null:b.id;u[id+'Version']=del?0:Date.now()}
 else for(const k of ['firstName','lastName','bio','city','website'])if(typeof b[k]==='string')u[k]=k==='bio'?shortBio(b[k]):b[k].slice(0,500)
 return profile(u)
 }
 if(area==='people'){
 if(!id||id==='suggested')return list.map(person)
 if(id==='by-handle')return person(s.users.find(a=>key(a.handle)===key(decodeURIComponent(op)))||fail())
 const x=find(id)
 if(op==='follow'){u.followedAt??={};if(del)delete u.followedAt[id];else if(!u.following.includes(id))u.followedAt[id]=Date.now();toggle(u.following,id,!del);if(!del)notify(id,'follow')}
 if(op==='followers')return s.users.filter(a=>a.following.includes(id)).map(person)
 if(op==='following')return x.following.map(i=>person(find(i)))
 if(op==='avatar'||op==='cover')return {download:x[op]||fail()}
 const own=posts.filter(p=>p.owner===id||p.reposts.includes(id))
 if(op==='media')return page(own.flatMap(p=>p.media.map(file=>({file,postId:p.id,createdAt:p.createdAt}))))
 if(op==='posts'||op==='publications')return page(own.map(dto))
 return profile(x)
 }
 if(area==='files'){if(add){if(q.purpose==='post'){s.mediaOwners??={};s.mediaOwners[b.id]=me}
   s.files[b.id]=b;return b}if(del)return ok;return {download:s.files[id]?.id||fail()}}
 if(area==='feed'||area==='explore')return page(posts.filter(p=>q.mode!=='following'||u.following.includes(p.owner)).map(dto))
 if(area==='search')return {people:list.map(person),posts:posts.filter(p=>matches(p.text)).map(dto),following:u.following}
 if(area==='activity'){
 const items=s.activity.filter(x=>x.owner===me)
 if(id==='read')items.forEach(x=>x.read=true)
 return {...page(items),unread:items.filter(x=>!x.read).length}
 }
 if(area==='views'){for(const p of posts)if(b.postIds.includes(p.id))toggle(p.views,me,true);return ok}
 if(area==='history')return page(posts.filter(p=>p[q.kind==='liked'?'likes':'bookmarks'].includes(me)).map(p=>({postId:p.id,at:p.createdAt,post:dto(p)})))
 if(area==='comments'){for(const p of posts)p.comments=p.comments.filter(c=>c.id!==id||c.author.id!==me&&p.owner!==me);return ok}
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
  const old=drafts.find(a=>a.id===b.id)
  if((old?.revision||0)!==b.revision)fail(409)
  const media=f=>{
   const file=s.files[f?.id]
   if(!file||s.mediaOwners?.[file.id]!==me||!['image','video'].includes(file.kind))fail(400)
   return file
  }
  const cover=b.cover?media(b.cover):undefined
  if(cover&&cover.kind!=='image')fail(400)
  const blocks=b.blocks.map(o=>{
   if(!o||!['html','media','code','math','line','link','post'].includes(o.kind)||typeof o.text!=='string'||typeof o.id!=='string')fail(400)
   if(o.kind==='media'&&(!Array.isArray(o.files)||!o.files.length||o.files.length>10))fail(400)
   if(o.kind==='link'&&!/^https?:\/\//i.test(o.text)||o.kind==='post'&&!/^[a-z0-9-]{1,64}$/i.test(o.text))fail(400)
   return {id:o.id,kind:o.kind,text:o.text,files:o.kind==='media'?o.files.map(media):undefined}
  })
  const article={id:b.id,title:b.title,blocks,cover,updatedAt:now(),revision:b.revision+1}
  s.articles??={}
  s.articles[me]=[article,...drafts.filter(a=>a.id!==b.id)]
  return article
 }
 if(area==='posts'&&op!=='share'){
 if(!id&&add){const p=post(me,b.text||'',files([...(b.mediaIds||[]),...(b.fileIds||[])]));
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
   if(!article.title.trim()||!article.blocks.some(o=>o.kind==='media'||o.kind!=='line'&&o.text.replace(/<[^>]*>|&nbsp;/g,'').trim()))fail(400)
   p.article=article
   s.articles[me]=myDrafts().filter(a=>a!==article)
  }
  if(b.publishAt)(s.queue??=[]).push(p)
  else {s.posts.unshift(p);}
  return dto(p)
 }
 const p=posts.find(x=>x.id===id)||fail()
 if(op==='vote'&&add)return vote(p.poll)
 if(op==='comments'){
 if(get)return p.comments.map(c=>({...c,mine:c.author.id===me}))
 const parent=p.comments.find(c=>c.id===b.replyToId)
 const c={id:uid(),postId:id,author:person(u),text:b.text,createdAt:now(),rootId:parent?.rootId||parent?.id||null,replyTo:parent?{commentId:parent.id,person:parent.author}:null,replies:0}
 if(parent)parent.replies++
 p.comments.push(c);notify(p.owner,'comment',p);return {...c,mine:true}
 }
 if(['like','bookmark','repost'].includes(op)){toggle(p[op+'s'],me,!del);if(!del&&op==='like')notify(p.owner,'like',p)}
 if(op==='hide'||op==='report')toggle(p.hidden,me,true)
 if(!op&&p.owner===me){if(del)s.posts=s.posts.filter(x=>x!==p);else if(!get){p.text=b.text;p.editedAt=now()}}
 return dto(p)
 }
 const chats=s.chats.filter(c=>c.members.includes(me))
 const msg=m=>({...m,replyTo:m.replyTo?msg({...m.replyTo,replyTo:null}):null,poll:results(m.poll),...(m.sharedPost?.poll?{sharedPost:posts.filter(p=>p.id===m.sharedPost.id).map(dto)[0]||null}:{}),mine:m.senderId===me})
 const chat=c=>({theme:c.themes?.[me],privacy:!!c.privacy?.[me],ttl:c.ttl||0,id:c.id,kind:c.kind,peer:c.kind==='direct'?person(find(c.members.find(i=>i!==me)||me)):null,group:c.kind==='group'?{title:c.title,avatarFileId:c.avatarFileId,members:c.members.map(i=>person(find(i))),role:c.members[0]===me?'owner':'member'}:null,lastMessage:c.messages.length?msg(c.messages[0]):null,lastMessageAt:c.messages[0]?.createdAt||c.createdAt,unread:c.messages.filter(m=>m.senderId!==me&&m.createdAt>(c.read[me]||'')).length,pinnedPosition:c.pins[me]??null,peerReadAt:c.read[c.members.find(i=>i!==me)]||null,muted:!!c.muted[me],pins:c.starred.map(msg),canPin:true})
 function create(members,title){
 const c={id:uid(),kind:title?'group':'direct',title,avatarFileId:b.avatarFileId||null,members:[...new Set([me,...members])],messages:[],read:{},muted:{},pins:{},starred:[],createdAt:now()}
 s.chats.unshift(c);return c
 }
 const direct=i=>can(find(i),'messages')?(chats.find(c=>c.kind==='direct'&&c.members.includes(i))||create([i])):fail(403)
 function send(c,v){
 const m={id:uid(),conversationId:c.id,senderId:me,text:v.text||'',kind:v.kind||'text',files:files(v.fileIds),createdAt:now(),durationMs:v.durationMs||null,replyTo:c.messages.find(m=>m.id===v.replyToId)||null,...(v.sharedPost?{sharedPost:v.sharedPost}:{}),...(c.ttl?{expiresAt:Date.now()+c.ttl*1000}:{})}
 if(v.poll){
  if(c.kind!=='group')fail(403)
  if(typeof m.text!=='string'||!m.text.trim()||m.text.length>500)fail(400)
  m.poll=makePoll(v.poll,m.createdAt)
 }
 if(m.replyTo)m.replyTo={...m.replyTo,replyTo:null}
 remember(c);c.messages.unshift(m);return msg(m)
 }
 if(area==='posts'&&op==='share'){const p=posts.find(x=>x.id===id)||fail();for(const i of b.userIds)send(direct(i),{...b,sharedPost:dto(p)});p.shares+=b.userIds.length;return ok}
 if(area==='groups'&&!id)return chat(create(b.memberIds,b.title))
 if(area==='messages'&&id==='forward'&&add){
  const unique=ids=>Array.isArray(ids)&&ids.length&&ids.length<=100?[...new Set(ids)]:fail(400)
  const originals=unique(b.messageIds).map(mid=>{
   const source=chats.find(c=>c.messages.some(m=>m.id===mid&&!m.hiddenFor?.includes(me)))||fail(404)
   const m=source.messages.find(m=>m.id===mid)
   if(source.noCopy||source.shield||source.privacy?.[me]||m.service||m.expiresAt)fail(403)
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
   if(m.poll)copy.poll=structuredClone(m.poll)
   if(m.notesCard)copy.notesCard=m.notesCard
  }
  return {ok:true,sent:targets.length*originals.length}
 }
 if(area==='messages'){
 for(const c of chats){
 const m=c.messages.find(x=>x.id===id&&x.senderId===me)
 if(m&&method==='PATCH'){m.text=b.text;m.editedAt=now();return msg(m)}
 if(del||id==='delete')c.messages=c.messages.filter(x=>x.senderId!==me||!(b.messageIds||[id]).includes(x.id))
 }
 return ok
 }
 if(area==='chats'||area==='groups'){
 if(!id)return chats.map(chat).sort((a,b)=>b.lastMessageAt.localeCompare(a.lastMessageAt))
 if(id==='direct')return chat(direct(b.userId))
 if(id==='pins'){for(const c of chats){const i=b.conversationIds.indexOf(c.id);c.pins[me]=i<0?null:i}return ok}
 if(id==='search')return {chats:chats.map(chat).filter(c=>matches(c.peer?.name||c.group?.title||'')),messages:chats.flatMap(c=>c.messages.filter(m=>matches(m.text)).map(m=>({chat:chat(c),message:msg(m)})))}
 const c=chats.find(x=>x.id===id)||fail()
 if(op==='manage'&&add&&b.action==='addMany'){
  if(c.kind!=='group'||c.members[0]!==me)fail(403)
  if(!Array.isArray(b.ids)||!b.ids.length||b.ids.length>49)fail(400)
  const ids=[...new Set(b.ids)].filter(i=>!c.members.includes(i))
  if(c.members.length+ids.length>50)fail(409)
  for(const i of ids)if(!can(find(i),'messages'))fail(403)
  c.members.push(...ids)
  return chat(c)
 }
 if(op==='appearance'&&add){
 const event=(text,data={})=>c.messages.unshift({id:uid(),conversationId:c.id,senderId:me,text,kind:'text',files:[],createdAt:now(),service:true,...data})
 c.themes??={};c.privacy??={}
 if(typeof b.privacy==='boolean')c.privacy[me]=b.privacy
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
  if(c.kind!=='group')fail(403)
  return vote(c.messages.find(m=>m.id===more)?.poll)
 }
 if(op==='messages')return add?send(c,b):page(c.messages.map(msg))
 if(op==='media'||op==='search')return page(c.messages.filter(m=>op==='media'?m.files.length:matches(m.text)).map(msg))
 if(op==='read')c.read[me]=now()
 if(op==='clear')c.messages=[]
 if(op==='delete'||op==='leave'){remember(c);c.members=c.members.filter(i=>i!==me);return ok}
 if(op==='pins'){if(del)c.starred=c.starred.filter(x=>x.id!==more);else {const m=c.messages.find(x=>x.id===b.messageId);if(m)c.starred.unshift({...m,pinnedAt:now()})}}
 if(b.muted!==undefined)c.muted[me]=b.muted
 if(c.members[0]===me&&b.title)c.title=b.title
 return chat(c)
 }
 if(area==='stories'){
 const story=x=>({...x,owner:person(find(x.owner)),seen:x.views.includes(me),mine:x.owner===me,views:x.views.length,archived:x.expiresAt<now(),myReaction:x.reactions[me],reactions:Object.keys(x.reactions).length})
 if(id==='archive')return s.stories.filter(x=>x.owner===me&&x.expiresAt<now()).map(story)
 if(!id&&get)return s.users.map(a=>{const stories=s.stories.filter(x=>x.owner===a.id&&x.expiresAt>now()).map(story);return {stories,person:person(a),mine:a.id===me,seen:stories.every(x=>x.seen)}}).filter(g=>g.stories.length)
 if(!id){const file=s.files[b.fileId]||fail(),x={id:uid(),owner:me,file,kind:file.kind==='video'?'video':'photo',createdAt:now(),expiresAt:new Date(Date.now()+86400000).toISOString(),views:[],reactions:{}};s.stories.unshift(x);return story(x)}
 const x=s.stories.find(x=>x.id===id)||fail()
 if(del&&x.owner===me)s.stories=s.stories.filter(i=>i!==x)
 if(op==='view')toggle(x.views,me,true)
 if(op==='viewers')return x.views.map(i=>({person:person(find(i)),viewedAt:x.createdAt,reaction:x.reactions[i]}))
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
 const store=env.BUCKET, path=url.pathname.slice(11), q=Object.fromEntries(url.searchParams)
 const browser=h.get('cookie')?.match(/(?:^|; *)match_demo=([a-f0-9-]{36})/)?.[1]||uid()
 const ct=h.get('content-type')||''
 let b={}
 if(ct.includes('json'))b=await req.json()
 if(ct.includes('octet-stream')){
 const bytes=await req.arrayBuffer()
 if(bytes.byteLength>50000000)fail(413)
 const filename=decodeURIComponent(h.get('x-file-name')||'image.jpeg'),ext=filename.split('.').pop().toLowerCase()
 const mimeType=({jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',png:'image/png',gif:'image/gif',mp4:'video/mp4',mov:'video/quicktime',webm:q.purpose==='voice'?'audio/webm':'video/webm',mp3:'audio/mpeg',m4a:'audio/mp4',ogg:'audio/ogg'})[ext]||'application/octet-stream'
 b={id:uid(),filename,size:bytes.byteLength,mimeType,kind:mimeType.startsWith('application')?'file':mimeType.split('/')[0]}
 await store.put('files/'+b.id,bytes,{httpMetadata:{contentType:mimeType}})
 }
 for(let n=0;n<6;n++){
 const obj=await store.get('demo.json'),old=obj?await obj.json():null
 const s=old?.schema===2?old:seed()
 const dirty=prune(s)||s!==old
 const queued=s.queue?.length
 const result=api(s,path,method,h,q,b,browser,req.cf?.country)
 if(result.download){
 const f=await store.get('files/'+result.download);if(!f)fail()
 return new Response(f.body,{headers:{'content-type':f.httpMetadata.contentType,'X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox"}})
 }
 if((queued!==s.queue?.length||dirty||method!=='GET')&&!(await store.put('demo.json',JSON.stringify(s),{onlyIf:obj?{etagMatches:obj.etag}:{etagDoesNotMatch:'*'}})))continue
 const headers={'cache-control':'no-store'}
 if(path==='auth/demo')headers['set-cookie']='match_demo='+browser+'; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=2592000'
 return Response.json(result,{headers})
 }
 fail(409)
}catch(e){if(e instanceof Response)return e;console.error(e);return Response.json({error:{message:'Match error'}},{status:500})}
}}
